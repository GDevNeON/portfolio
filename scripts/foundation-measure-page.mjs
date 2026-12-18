import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { sha } from './foundation-measure-static.mjs'

// All browser reads here are outside the timed interval except the one-shot
// state observer and visibility events. No RAF observer, debugger, video,
// tracing, Playwright network routing, clock changes or script injection.
export async function ready(page, measuring) {
  await page.locator('#study-status[data-phase="ready"], [data-testid="runtime-recovery"]').first().waitFor({ state: 'attached' })
  const status = await page.evaluate(async () => {
    await document.fonts.ready
    return {
      phase: document.querySelector('#study-status')?.getAttribute('data-phase'),
      failure: document.querySelector('[data-testid=runtime-recovery]')?.getAttribute('data-reason') || null,
      bridge: ['__foundation','__foundationRemount'].some(key => key in window),
      measured: document.querySelectorAll('[data-action=measure-active]').length,
      snapshot: document.querySelectorAll('[data-action=measure-snapshot]').length,
      diagnostics: document.querySelectorAll('[data-testid=runtime-diagnostics]').length,
      hint: document.querySelectorAll('[data-testid=performance-hint]').length,
      state: document.querySelector('[data-testid=measurement-result]')?.getAttribute('data-state') ?? null,
      visibility: document.visibilityState,
    }
  })
  assert.equal(status.phase, 'ready', 'Lab did not reach ready: ' + (status.failure ?? status.phase))
  assert.equal(status.bridge, false, 'Development control leaked into production')
  assert.equal(status.measured, measuring ? 1 : 0, 'Local measurement button guard')
  assert.equal(status.snapshot, measuring ? 1 : 0, 'Local snapshot button guard')
  assert.equal(status.visibility, 'visible')
  if (measuring) {
    assert.equal(status.diagnostics, 0, 'Diagnostic disclosure must be disabled')
    assert.equal(status.hint, 0, 'Hint must be inactive during capture')
    assert.equal(status.state, 'idle', 'The URL cannot start a measurement')
  } else assert.equal(status.state, null)
  return status
}

export async function snapshot(page) {
  await page.locator('[data-action=measure-snapshot]').click()
  const node = page.locator('[data-testid=measurement-snapshot][data-state=complete]')
  await node.waitFor({ state: 'attached' })
  return JSON.parse(await node.textContent())
}

export async function transferDetails(page, requests, expected, cold) {
  const data = await page.evaluate(() => {
    const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
    return {
      timeOrigin: performance.timeOrigin,
      paint: performance.getEntriesByType('paint').map(row => ({ name: row.name, startMs: row.startTime })),
      local: entries.filter(entry => entry.name.startsWith(location.origin + '/')).map(row => ({
        path: new URL(row.name).pathname, kind: row.initiatorType, startMs: row.startTime,
        responseStartMs: row.responseStart, responseEndMs: row.responseEnd,
        durationMs: row.duration, transferSize: row.transferSize, encodedBodySize: row.encodedBodySize,
        decodedBodySize: row.decodedBodySize, deliveryType: row.deliveryType ?? null,
      })),
    }
  })
  assert.ok(requests.every(row => row.complete), 'A response did not finish')
  const labRequests = requests.filter(row => row.path.endsWith('.glb'))
  const assets = data.local.filter(row => row.path.endsWith('.glb'))
  assert.equal(assets.length, 1, 'Only one baseline asset may be loaded')
  assert.equal(assets[0].path, expected.path)
  assert.equal(assets[0].decodedBodySize, expected.bytes, 'Actual lab payload size')
  assert.equal(assets[0].encodedBodySize, expected.bytes, 'Identity encoding')
  assert.ok(labRequests.length <= 1, 'Duplicate baseline transfer')
  if (labRequests.length) {
    assert.equal(labRequests[0].path, expected.path)
    assert.equal(labRequests[0].sha256, expected.sha256)
  }
  if (cold) assert.equal(labRequests[0]?.status, 200, 'The cold GLB must reach the server')
  const status = labRequests[0]?.status
  const labDelivery = status === 200 ? 'body' : status === 304 ? 'revalidated' : 'local-cache'
  if (!status) assert.equal(assets[0].transferSize, 0, 'Cache classification not corroborated')
  const total = field => data.local.reduce((sum, row) => sum + row[field], 0)
  return {
    ...data, requests, lab: assets[0], labDelivery, labHttpBodyBytes: labRequests[0]?.bytes ?? 0,
    httpBodyBytes: requests.reduce((sum, row) => sum + row.bytes, 0),
    browserTransferSize: total('transferSize'),
    encodedBodyBytes: total('encodedBodySize'), decodedBodyBytes: total('decodedBodySize'),
    note: 'Browser transferSize uses a standard header allowance, not measured wire headers. HTTP body counters come from the serving process.',
  }
}

export async function browserHeap(page) {
  let session
  try {
    session = await page.context().newCDPSession(page)
    const { usedSize, totalSize } = await session.send('Runtime.getHeapUsage')
    if (usedSize > 0 && totalSize >= usedSize) return { source: 'CDP Runtime.getHeapUsage', usedBytes: usedSize, totalBytes: totalSize }
  } catch { /* The runtime may still report a coarsened browser-specific heap. */ }
  finally { await session?.detach().catch(() => {}) }
  return null
}

export async function measureOnce(page) {
  const button = page.locator('[data-action=measure-active]')
  await button.scrollIntoViewIfNeeded()
  const [observed] = await Promise.all([
    page.evaluate(() => new Promise((resolve, reject) => {
      const node = document.querySelector('[data-testid=measurement-result]')
      if (!node) { reject(new Error('Measurement result not mounted')); return }
      const events = []
      let hidden = document.hidden
      const onVisibility = () => { hidden ||= document.hidden }
      const cleanup = () => {
        clearTimeout(timeout)
        observer.disconnect()
        document.removeEventListener('visibilitychange', onVisibility)
      }
      const read = () => {
        const state = node.getAttribute('data-state')
        if (events.at(-1)?.state !== state) events.push({ state, t: performance.now() })
        if (state !== 'complete' && state !== 'error') return
        cleanup()
        resolve({ events, hidden, raw: node.textContent })
      }
      const timeout = setTimeout(() => {
        cleanup(); reject(new Error('Runtime measurement did not complete within 90 s'))
      }, 90000)
      const observer = new MutationObserver(read)
      document.addEventListener('visibilitychange', onVisibility)
      observer.observe(node, { attributes: true, attributeFilter: ['data-state'] })
      read()
    })),
    button.click(),
  ])
  return { events: observed.events, hidden: observed.hidden, result: JSON.parse(observed.raw) }
}

async function sameAngle(page, folder, name) {
  const canvas = page.locator('.runtimeHost canvas')
  await canvas.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const frame = await canvas.screenshot({ type: 'png', timeout: 30000 })
  const file = name + '.png'
  await writeFile(path.join(folder, file), frame, { flag: 'wx' })
  // Inspect the actual captured PNG, not a CSS box, draw-count surrogate or
  // a second rendering of the scene. This is a blank-frame guard, not art QA.
  const image = await page.evaluate(async encoded => {
    const bytes = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const { width, height } = bitmap
    const ctx = new OffscreenCanvas(64, 40).getContext('2d')
    ctx.drawImage(bitmap, 0, 0, 64, 40)
    bitmap.close()
    const rgba = ctx.getImageData(0, 0, 64, 40).data
    const luma = []
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 3]) luma.push(.2126 * rgba[i] + .7152 * rgba[i + 1] + .0722 * rgba[i + 2])
    }
    luma.sort((a,b) => a-b)
    return { width, height, p01: luma[Math.floor(.01 * luma.length)], p99: luma[Math.floor(.99 * luma.length)] }
  }, frame.toString('base64'))
  assert.ok(image.p99 - image.p01 > 2, 'No visible scene in saved PNG')
  return { file, bytes: frame.length, sha256: sha(frame), ...image }
}

export async function comparisonImages(page, folder, candidate) {
  // Only now, after the timed windows and heap samples, change inspection.
  const overview = await sameAngle(page, folder, 'overview-p0-lit')
  await page.locator('details.labControls:not([open]) > summary').click()
  const field = name => page.getByLabel(name, { exact: true })
  assert.equal(await field('Vật liệu').inputValue(), candidate.material)
  assert.equal(await field('Ánh sáng').inputValue(), 'lit')
  assert.equal(await field('Tệp mẫu').inputValue(), 'baseline')
  await field('Quan sát').selectOption('crystal_cluster')
  await field('Khoảng cách').selectOption('near')
  assert.equal(await field('Quan sát').inputValue(), 'crystal_cluster')
  assert.equal(await field('Khoảng cách').inputValue(), 'near')
  const inspected = await snapshot(page)
  assert.equal(inspected.inspectionTarget, 'crystal_cluster')
  assert.equal(inspected.inspectionDistance, 'near')
  assert.equal(inspected.inspectionLight, 'lit')
  assert.equal(inspected.materialVariant, candidate.material)
  assert.equal(inspected.cameraProgress, 0)
  const crystal = await sameAngle(page, folder, 'crystal-p0-near-lit')
  crystal.pose = { cameraPose: inspected.cameraPose, cameraMatrix: inspected.cameraMatrix, cameraFov: inspected.cameraFov,
    projectionMatrix: inspected.projectionMatrix, viewport: inspected.viewport, worldLights: inspected.worldLights }
  assert.notEqual(overview.sha256, crystal.sha256, 'Inspection image did not change')
  return { overview, crystal }
}
