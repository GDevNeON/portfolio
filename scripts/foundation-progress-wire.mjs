import assert from 'node:assert/strict'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { appRoot } from './foundation-paths.mjs'

const header = 'x-foundation-progress-test'
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
export const full = '/foundation/lab/lab-full.glb'
export const tracer = '/foundation/lab/tracer.geometry.json'
export const compressed = [
  '/foundation/lab/lab-draco.glb',
  '/foundation/decoders/draco/draco_wasm_wrapper.js',
  '/foundation/decoders/draco/draco_decoder.wasm',
]

export const annex = Object.freeze({
  full: '/foundation/lab/study-annex-full.glb',
  low: '/foundation/lab/study-annex-low.glb',
  detail: '/foundation/lab/study-annex-detail.glb',
})
const initialFiles = [full, tracer, ...compressed]

// Keep the transport real: Vite answers ordinary fetch requests on the original
// origin. Only the test page can opt into the controlled stream, and only for
// its fixed allowlist. Never turn user input or an arbitrary URL into a file path.
async function sources(includeAnnex) {
  const manifest = JSON.parse(await readFile(path.join(appRoot, 'src/foundation/config/lab-assets.json'), 'utf8'))
  const expected = [manifest.variants.full, manifest.variants.draco,
    ...manifest.decoders.filter(file => compressed.includes(file.path))]
  assert.deepEqual(expected.map(file => file.path).sort(), [full, ...compressed].sort())
  const files = [...initialFiles]
  if (includeAnnex) {
    const config = JSON.parse(await readFile(path.join(appRoot, 'src/foundation/config/annex-assets.json'), 'utf8'))
    for (const [variant, url] of Object.entries(annex)) {
      const entry = config.variants[variant]
      assert.equal(entry.path, url, 'Only the three local study files')
      assert.ok(Number.isSafeInteger(entry.bytes) && entry.bytes > 0)
      expected.push(entry)
      files.push(url)
    }
  }
  const root = path.join(appRoot, 'public')
  const records = new Map()
  for (const url of files) {
    const file = path.resolve(root, '.' + url)
    assert.ok(file.startsWith(root + path.sep) && (await lstat(file)).isFile())
    assert.equal(path.relative(file, await realpath(file)), '', 'Public test asset must not be redirected')
    const bytes = await readFile(file)
    const type = url.endsWith('.js') ? 'text/javascript' : url.endsWith('.wasm') ? 'application/wasm'
      : url === tracer ? 'application/json' : 'model/gltf-binary'
    const hash = digest(bytes)
    if (url !== tracer) {
      const entry = expected.find(file => file.path === url)
      assert.equal(hash, entry.sha256, url + ': physical file hash')
      assert.equal(bytes.length, entry.bytes, url + ': manifest length')
    }
    records.set(url, { bytes, type, hash })
  }
  return records
}

function openStream(res, url, asset, trace, active) {
  const row = { url, length: asset.bytes.length, sha256: asset.hash, released: 0, chunks: [] }
  trace.push(row)
  const timer = setTimeout(() => {
    row.timedOut = true
    res.destroy()
  }, 75000)
  active.add(res)
  res.once('close', () => {
    clearTimeout(timer)
    row.closed = true
    row.complete = res.writableFinished
    active.delete(res)
  })
  res.once('error', error => { row.error = error.code || error.message })
  res.writeHead(200, {
    'Content-Type': asset.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    ...(url === tracer ? {} : { 'Content-Length': String(asset.bytes.length) }),
  })
  res.flushHeaders()
  return {
    url, length: asset.bytes.length,
    // Local test connection only. The browser must have observed a real
    // partial body first. Keep the original, deliberately unmet Content-Length.
    interrupt() {
      assert.ok(!res.destroyed && !res.writableEnded && row.released > 0 && row.released < row.length)
      row.interruptedAt = new Date().toISOString()
      res.destroy()
    },
    send(until, corrupt = false) {
      assert.ok(!res.destroyed && !res.writableEnded, 'Active transfer: ' + url)
      assert.ok(Number.isInteger(until) && until > row.released && until <= asset.bytes.length)
      const bytes = asset.bytes.subarray(row.released, until)
      let piece = bytes
      if (corrupt) {
        assert.ok(until === asset.bytes.length && !row.released, 'Single-chunk integrity fixture')
        piece = Buffer.from(bytes)
        piece[piece.length - 1] ^= 1
        row.corruptedSha256 = digest(piece)
      }
      row.chunks.push({ bytes: piece.length, total: until, at: new Date().toISOString() })
      row.released = until
      if (until === asset.bytes.length) res.end(piece)
      else res.write(piece)
    },
  }
}

export async function createProgressWire({ includeAnnex = false } = {}) {
  const records = await sources(includeAnnex)
  const clients = new Map(), active = new Set()
  const plugin = {
    name: 'local-progress-evidence',
    configResolved(config) {
      // The verification server has no editors. Do not watch unrelated DCC files.
      config.server.watch = null
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const token = req.headers[header]
        if (!token) return next()
        const client = clients.get(token)
        const asset = records.get(req.url)
        if (!client?.allowed.has(req.url) || !asset || req.method !== 'GET' || req.headers.host !== client.host ||
            req.socket.remoteAddress !== '127.0.0.1') {
          res.writeHead(403).end()
          return
        }
        const stream = openStream(res, req.url, asset, client.trace, active)
        if (!client.paced.has(req.url)) stream.send(stream.length)
        else if (client.notify) client.notify(stream)
        else client.queue.push(stream)
      })
    },
  }
  async function attach(page, origin, proof, { holdAnnex, networkPaths } = {}) {
    const token = randomUUID()
    const allowed = new Set(networkPaths ?? (holdAnnex ? Object.values(annex) : initialFiles))
    const paced = new Set(networkPaths ?? holdAnnex ?? initialFiles)
    for (const url of allowed) assert.ok(records.has(url), 'Wire initialized for this case')
    for (const url of paced) assert.ok(allowed.has(url), 'Pacing is limited to the case allowlist')
    const client = { host: new URL(origin).host, allowed, paced, queue: [], trace: [], notify: null }
    clients.set(token, client)
    proof.http = client.trace
    proof.requests = []
    proof.foreign = []
    page.once('close', () => {
      client.notify?.(null)
      clients.delete(token)
    })
    await page.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) {
        proof.foreign.push(url.origin)
        return route.abort('blockedbyclient')
      }
      if (url.origin === origin && /^\/foundation\/(lab\/|decoders\/)/.test(url.pathname)) {
        proof.requests.push(url.pathname)
      }
      if (url.origin !== origin || !allowed.has(url.pathname)) return route.continue()
      if (url.search || request.method() !== 'GET') return route.abort('blockedbyclient')
      return route.continue({ headers: { ...request.headers(), [header]: token } })
    })
    return async function next() {
      if (client.queue.length) return client.queue.shift()
      assert.equal(client.notify, null, 'One outstanding request wait')
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          client.notify = null
          reject(new Error('Missing controlled request. Received: ' + proof.requests.join(', ')))
        }, 30000)
        client.notify = stream => {
          clearTimeout(timer)
          client.notify = null
          if (stream) resolve(stream)
          else reject(new Error('Page closed while waiting for a controlled request'))
        }
      })
    }
  }
  function close() {
    for (const response of active) response.destroy()
    for (const client of clients.values()) client.notify?.(null)
    clients.clear()
  }
  return { plugin, attach, close, fullSize: records.get(full).bytes.length }
}
