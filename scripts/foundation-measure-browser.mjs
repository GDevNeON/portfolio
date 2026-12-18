import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { browserPath } from './foundation-paths.mjs'
import { alternate, base, cachePolicy, requestKey, sampleURL, serveMeasurement } from './foundation-measure-static.mjs'
import { browserProfile, describeProfile } from './foundation-measure-profile.mjs'
import { checkSnapshot, checkMeasurement, protocol, sceneKey } from './foundation-measure-statistics.mjs'
import { ready, transferDetails, browserHeap, snapshot, measureOnce, comparisonImages } from './foundation-measure-page.mjs'

const prefs = (quality, { locale = 'vi', theme = 'light' }) =>
  JSON.stringify({ version: 1, locale, theme, quality, reducedMotion: false })

// Use the installed browser and its default graphics configuration, not
// the software-renderer switch used by some deterministic visual checks.
async function openBrowser(headed) {
  const executablePath = browserPath('')
  assert.ok(executablePath, 'Install Chrome or Edge in a standard Windows location first')
  return chromium.launch({
    executablePath, headless: !headed, timeout: 30000, chromiumSandbox: true,
    ignoreDefaultArgs: ['--disable-gpu', '--use-gl=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
}

async function pageFor(browser, server, receipt, view = protocol.viewport) {
  const { quality = 'full' } = receipt.options
  const context = await browser.newContext({
    locale: view.locale === 'en' ? 'en-US' : 'vi-VN', viewport: { width: view.width, height: view.height },
    deviceScaleFactor: protocol.dpr,
    serviceWorkers: 'block', storageState: {
      cookies: [], origins: [{ origin: base, localStorage: [{ name: 'neon.foundation.preferences.v1', value: prefs(quality, view) }] }],
    },
  })
  await server.allow(context)
  const page = await context.newPage()
  page.setDefaultTimeout(45000)
  const error = (type, details) => receipt.errors.push({ type, details })
  // No context.route/page.route: enabling them disables Chromium's HTTP cache.
  // The local response CSP and the exact server allowlist restrict traffic.
  page.on('request', request => {
    const url = new URL(request.url())
    if (['data:', 'blob:'].includes(url.protocol)) return
    if (url.protocol !== 'http:' || !requestKey(request.method(), url.host, url.pathname + url.search)) {
      error('unexpected-request', request.resourceType())
    }
  })
  page.on('pageerror', failure => error('pageerror', failure.name))
  page.on('console', message => {
    if (message.type() === 'error') error('console', 'browser error')
    if (message.type() === 'warning' && /software webgl|swiftshader/i.test(message.text())) {
      receipt.softwareWarning = true
    }
  })
  page.on('response', response => { if (response.status() >= 400) error('http', response.status()) })
  page.on('requestfailed', request => error('transport', request.failure()?.errorText ?? 'failed'))
  return page
}

async function visit(page, server, browser, inventory, receipt, cold) {
  const key = cold ? 'cold' : 'warm', section = receipt[key] = {}
  const options = receipt.options, expected = inventory.variants[options.quality]
  const at = server.http.length
  if (cold) await page.goto(sampleURL(options.material), { waitUntil: 'load' })
  else await page.reload({ waitUntil: 'load' })
  section.guard = await ready(page, true)
  await page.evaluate(() => { history.scrollRestoration = 'manual' })
  const browserInfo = await browserProfile(page, browser, options.headed)
  if (cold) receipt.profile = describeProfile(receipt.device, browserInfo)
  else assert.deepEqual(browserInfo, receipt.profile.browser, 'Warm browser or rendering surface changed')
  section.network = await transferDetails(page, server.http.slice(at), expected, cold)
  section.snapshot = await snapshot(page)
  section.durations = checkSnapshot(section.snapshot, options, expected)
  assert.equal(section.network.timeOrigin, section.snapshot.timeOrigin, 'Mixed documents')
  assert.equal(browserInfo.drawingWidth, section.snapshot.viewport.drawingWidth)
  assert.equal(browserInfo.drawingHeight, section.snapshot.viewport.drawingHeight)
  assert.deepEqual(browserInfo.viewport, protocol.viewport)
  assert.equal(browserInfo.dpr, protocol.dpr)
  if (!cold) {
    assert.notEqual(section.snapshot.timeOrigin, receipt.cold.snapshot.timeOrigin)
    assert.deepEqual(sceneKey(section.snapshot), sceneKey(receipt.cold.snapshot), 'Cold/warm study mismatch')
  }
}

async function runSample(page, server, browser, inventory, receipt, folder) {
  const expected = inventory.variants[receipt.options.quality]
  await visit(page, server, browser, inventory, receipt, true)
  await visit(page, server, browser, inventory, receipt, false)
  receipt.heap = { before: await browserHeap(page) }
  const measured = await measureOnce(page)
  receipt.measurement = measured.result
  receipt.runtimeEvents = measured.events
  receipt.hidden = measured.hidden
  receipt.heap.after = await browserHeap(page)
  assert.equal(receipt.hidden, false, 'Document visibility changed during sampling')
  const result = receipt.measurement
  receipt.summary = checkMeasurement(result)
  assert.deepEqual(measured.events.map(row => row.state), ['idle', 'running', 'complete'])
  for (const sample of [result.before, result.after]) {
    checkSnapshot(sample, receipt.options, expected)
    assert.equal(sample.timeOrigin, receipt.warm.snapshot.timeOrigin, 'Sample requires one uninterrupted warm document')
    assert.deepEqual(sceneKey(sample), sceneKey(receipt.warm.snapshot), 'Camera, viewport or lights changed')
    assert.deepEqual(sample.timing, receipt.warm.snapshot.timing, 'Unexpected reload')
    assert.deepEqual(sample.resources, receipt.warm.snapshot.resources, 'Unexpected asset change')
  }
  receipt.interference = await page.evaluate(({ startMs, endMs }) => {
    const urls = performance.getEntriesByType('resource').filter(r =>
      r.startTime <= endMs && r.responseEnd >= startMs && r.name.startsWith(location.origin + '/'))
    return {
      concurrentResources: urls.length, overlays: document.querySelectorAll(
        '[data-testid=performance-hint],[data-testid=runtime-diagnostics],dialog[open]').length,
      visible: !document.hidden, mode: document.querySelector('main')?.getAttribute('data-mode'),
    }
  }, { startMs: result.active.startMs, endMs: result.ambient.endMs })
  assert.deepEqual(receipt.interference, { concurrentResources: 0, overlays: 0, visible: true, mode: 'explore' })
  receipt.images = await comparisonImages(page, folder, receipt.options)
}

async function runProfile(page, browser, inventory, receipt) {
  const guards = receipt.guards = {}
  await page.goto(base + '/foundation.html', { waitUntil: 'load' })
  guards.noQuery = await ready(page, false)
  receipt.profile = describeProfile(receipt.device, await browserProfile(page, browser, receipt.options.headed))
  await page.goto(alternate + '/foundation.html?measure=lab-active', { waitUntil: 'load' })
  guards.alternateHost = await ready(page, false)
  await page.goto(base + '/foundation.html?measure=lab-active', { waitUntil: 'load' })
  guards.authorised = await ready(page, true)
  receipt.startup = await snapshot(page)
  checkSnapshot(receipt.startup, { quality: 'full', material: 'authored-pbr' }, inventory.variants.full)
  assert.equal(await page.getByTestId('measurement-result').getAttribute('data-state'), 'idle', 'Snapshot began sampling')
}

export async function captureProduction(inventory, receipt, folder) {
  let server, browser, page, timer
  receipt.cachePolicy = cachePolicy
  const work = async () => {
    server = await serveMeasurement(inventory)
    browser = await openBrowser(receipt.options.headed)
    receipt.browserVersion = browser.version()
    if (receipt.options.mode === 'guard') {
      const { captureGuards } = await import('./foundation-measure-guards.mjs')
      await captureGuards(view => pageFor(browser, server, receipt, view), folder, receipt)
      return
    }
    page = await pageFor(browser, server, receipt)
    if (receipt.options.mode === 'profile') await runProfile(page, browser, inventory, receipt)
    else await runSample(page, server, browser, inventory, receipt, folder)
    assert.deepEqual(receipt.errors, [], 'Unexpected browser failure')
  }
  try {
    await Promise.race([work(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Browser measurement deadline exceeded')),
        receipt.options.mode === 'guard' ? 420000 : 240000)
    })])
  } finally {
    clearTimeout(timer)
    try {
      if (page && !page.isClosed()) await page.close()
    } finally {
      try { await browser?.close() }
      finally {
        await server?.close()
        if (server) receipt.http = server.http
      }
    }
  }
  assert.deepEqual(receipt.errors, [], 'Browser teardown failed')
}
