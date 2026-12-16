import assert from 'node:assert/strict'
import { instrument } from './foundation-life-observer.mjs'
import { annex, full, compressed } from './foundation-progress-wire.mjs'

const controlled = new Set([full, ...compressed, ...Object.values(annex)])
const brokenBody = /^net::ERR_(?:CONTENT_LENGTH_MISMATCH|CONNECTION_(?:CLOSED|RESET)|FAILED|INCOMPLETE_CHUNKED_ENCODING)$/

function notices() {
  // Capture brief network copy even when a local retry finishes in one frame.
  const changes = []
  let last
  const observer = new MutationObserver(() => {
    const status = document.getElementById('study-status')
    if (!status) return
    const row = {
      state: status.dataset.network, phase: status.dataset.phase,
      message: status.querySelector('[data-testid=network-status]')?.textContent.trim(),
      role: status.getAttribute('role'), atomic: status.getAttribute('aria-atomic'),
    }
    const key = JSON.stringify(row)
    if (key === last) return
    last = key
    changes.push({ at: performance.now(), ...row })
  })
  observer.observe(document, { subtree: true, childList: true, characterData: true, attributes: true })
  window.__networkAudit = { changes }
}

// Every deliberately broken response belongs to one request in one isolated
// page. Unexpected response codes, console errors and JS exceptions still fail.
export async function networkWire({ page, origin, wire, proof, options }) {
  const requests = proof.requests = []
  const foreign = proof.foreign = []
  const faults = proof.faults = []
  const errors = proof.errors = []
  const pending = new Map()
  const route = request => {
    const item = new URL(request.url())
    if (['data:', 'blob:'].includes(item.protocol)) return null
    if (item.origin !== origin) { foreign.push(item.origin); return null }
    return item.pathname
  }
  page.on('request', request => {
    const url = route(request)
    if (!url || !/^\/foundation\/(lab|decoders)\//.test(url)) return
    const entry = { serial: requests.length + 1, url, method: request.method(), at: new Date().toISOString() }
    requests.push(entry)
    pending.set(request, entry)
  })
  page.on('pageerror', error => errors.push({ type: 'pageerror', message: error.message }))
  page.on('response', response => {
    const entry = pending.get(response.request())
    if (entry) entry.status = response.status()
    if (response.status() < 400) return
    const expected = faults.find(f => f.serial === entry?.serial && f.kind === '404' && !f.observed)
    if (expected && response.status() === 404) expected.observed = 'HTTP 404'
    else errors.push({ type: 'http', url: new URL(response.url()).pathname, status: response.status() })
  })
  page.on('requestfailed', request => {
    const entry = pending.get(request)
    const detail = request.failure()?.errorText ?? 'Missing failure reason'
    const expected = faults.find(f => f.serial === entry?.serial && !f.observed)
    if (entry) entry.failure = detail
    // Reading a known 404 header can cancel its remaining body. The browser
    // must already have reported the paired fixture on this exact request.
    if (entry?.status === 404 && detail === 'net::ERR_ABORTED' && request.url() === origin + entry.url) {
      const fault = faults.find(f => f.kind === '404' && f.serial === entry.serial && f.url === entry.url
        && f.observed === 'HTTP 404' && !f.bodyCancellation)
      if (fault) { fault.bodyCancellation = detail; return }
    }
    const match = expected?.kind === 'offline' ? detail === 'net::ERR_INTERNET_DISCONNECTED'
      : expected?.kind === 'interrupt' && brokenBody.test(detail)
    if (match) expected.observed = detail
    else errors.push({ type: 'requestfailed', path: new URL(request.url()).pathname, detail })
  })
  page.on('console', message => {
    if (message.type() !== 'error') return
    const text = message.text()
    const source = message.location().url
    const expected = faults.find(item => !item.console && origin + item.url === source)
    const reason = text.replace(/^Failed to load resource: /, '')
    const match = expected?.kind === '404' ? /^the server responded with a status of 404\b/.test(reason)
      : expected?.kind === 'offline' ? reason === 'net::ERR_INTERNET_DISCONNECTED'
        : expected?.kind === 'interrupt' && brokenBody.test(reason)
    if (match && text.startsWith('Failed to load resource: ')) expected.console = text
    else errors.push({ type: 'console', text, source })
  })

  function expectFault(url, kind) {
    const request = requests.findLast(item => item.url === url)
    assert.ok(request && controlled.has(url) && request.method === 'GET')
    assert.ok(!faults.some(f => f.serial === request.serial))
    faults.push({ url, kind, serial: request.serial })
  }
  let session, read
  const hint = async offline => {
    assert.ok(session)
    await session.send('Network.overrideNetworkState', {
      offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
    })
    await page.waitForFunction(v => navigator.onLine === v, !offline, { timeout: 6000 })
    proof.hints.push({ at: new Date().toISOString(), offline })
  }
  proof.hints = []
  if (!options.unmodified) {
    await page.addInitScript(instrument, false)
    await page.addInitScript(notices)
    const stream = proof.wire = {}
    read = await wire.attach(page, origin, stream, { networkPaths: options.paced ?? [] })
    if (options.hints) {
      session = await page.context().newCDPSession(page)
      await session.send('Network.enable')
      if (options.startOffline) await hint(true)
    }
    // Later Playwright routes run first. All other assets still use original
    // requests; only explicitly paced URLs get the loopback stream header.
    if (options.missing) {
      assert.ok(controlled.has(options.missing))
      await page.route(origin + options.missing, async match => {
        expectFault(options.missing, '404')
        await match.fulfill({ status: 404, contentType: 'text/plain', body: 'Missing test asset' })
      }, { times: 1 })
    }
    if (options.disconnected) {
      assert.ok(controlled.has(options.disconnected))
      await page.route(origin + options.disconnected, async match => {
        if (!options.startOffline) await hint(true)
        expectFault(options.disconnected, 'offline')
        await match.abort('internetdisconnected')
      }, { times: 1 })
    }
  }
  return {
    hint,
    count: path => requests.filter(row => row.url === path).length,
    async next(url) {
      const stream = await read()
      assert.equal(stream.url, url)
      return stream
    },
    interrupt(stream) {
      expectFault(stream.url, 'interrupt')
      stream.interrupt()
    },
    async close() { if (session) await session.detach() },
    assertDelivery() {
      assert.deepEqual(errors, [], 'Unexpected browser errors: ' + JSON.stringify(errors))
      assert.deepEqual(foreign, [])
      assert.ok(requests.length > 0)
      for (const request of requests) {
        assert.ok(controlled.has(request.url) && request.method === 'GET')
        if (!faults.find(f => f.serial === request.serial)) {
          assert.equal(request.status, 200, 'Normal HTTP success: ' + request.url)
          assert.equal(request.failure, undefined)
        }
      }
      for (const item of faults) {
        assert.ok(item.observed, 'Browser did not report expected fault: ' + JSON.stringify(item))
        if (item.console && item.kind !== '404') assert.ok(item.console.endsWith(item.observed))
      }
      for (const row of proof.wire?.http ?? []) {
        assert.ok(!row.timedOut && row.closed)
        if (row.interruptedAt) assert.ok(!row.complete && row.released > 0 && row.released < row.length)
        else assert.ok(row.complete && row.released === row.length)
      }
    },
  }
}
