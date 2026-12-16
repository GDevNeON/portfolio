import assert from 'node:assert/strict'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { action, focused, settleLayout } from './foundation-settings-proof.mjs'
import { full } from './foundation-progress-wire.mjs'
import { instrumentProgress } from './foundation-progress-observer.mjs'
import { observeBoundary } from './foundation-boundary-observer.mjs'
import { inspectRun, verifyPose } from './foundation-boundary-audit.mjs'

function snapshot() {
  const d = window.__foundation.diagnostics()
  const panel = document.querySelector('[data-testid=journey-status]')
  const bar = panel?.querySelector('#journey-progress')
  const copy = element => element?.textContent.replace(/\s+/g, ' ').trim()
  return {
    at: performance.now(), lifecycle: d.lifecycle, loadPhase: d.loadPhase, mode: d.mode, quality: d.quality,
    pending: d.pendingQuality, qualityError: d.qualityError, journey: d.journey, residency: d.residency,
    p: d.cameraProgress, target: d.cameraTargetProgress, pose: d.cameraPose, matrix: d.cameraMatrix,
    projection: d.projectionMatrix, viewport: d.viewport, ambient: d.ambientSeconds, cameraSeconds: d.cameraSeconds,
    reduced: d.reducedMotion, paused: d.paused, activeLoop: d.activeLoop, frame: d.frameCount,
    calls: d.render?.calls, triangles: d.render?.triangles, memory: d.memory, owners: d.owners, resources: d.resources,
    renderers: d.activeRenderers, canvasCount: document.querySelectorAll('.runtimeHost canvas').length,
    ui: {
      lang: document.querySelector('main').lang, status: panel?.dataset.state, section: panel?.dataset.section,
      text: copy(panel), value: bar?.value, max: bar?.max, label: bar?.getAttribute('aria-label'),
      description: bar?.getAttribute('aria-describedby'), basis: copy(document.getElementById('journey-basis')),
      percent: copy(panel?.querySelector('[data-testid=journey-percent]')),
      focus: document.activeElement.dataset.testid ?? document.activeElement.dataset.action ?? document.activeElement.tagName,
      scroll: scrollY, online: navigator.onLine,
    },
  }
}

function reached(target) {
  const d = window.__foundation.diagnostics(), j = d.journey, r = d.residency
  if (target.off) return j === null
  if (!j || !r) return false
  if (target.p !== undefined && (d.cameraProgress !== target.p || d.cameraTargetProgress !== target.p)) return false
  if (target.above !== undefined && !(d.cameraProgress > target.above)) return false
  if (target.below !== undefined && !(d.cameraProgress < target.below)) return false
  if (target.status && (j.status !== target.status ||
    document.querySelector('[data-testid=journey-status]')?.dataset.state !== target.status)) return false
  if (target.bytes !== undefined && j.loading?.loaded !== target.bytes) return false
  if (target.quality && (d.quality !== target.quality || d.pendingQuality !== null)) return false
  if (target.held && !window.__boundaryAudit.held(target.held)) return false
  if (target.resident && !target.resident.every(id => r.resident.includes(id))) return false
  if (target.absent && target.absent.some(id => r.resident.includes(id))) return false
  if (target.parked && r.parked !== target.parked) return false
  if (target.cache && !(r.cacheBytes >= target.cache && r.activeTransfers === 0)) return false
  return true
}

// Every wait is bounded and tied to an in-browser state transition. No
// filesystem sentinel, shell polling, extra server or new production bridge.
function controls(context, page, proof, read) {
  const { manifest, evidence } = context
  const host = page.getByTestId('interactive-viewport')
  const canvas = host.locator('canvas')
  const wait = async target => {
    try { await page.waitForFunction(reached, target, { timeout: 22000 }) }
    catch (error) { throw new Error('Journey condition ' + JSON.stringify(target) + ': ' + error.message) }
  }
  const take = async (label, image = false, screen = false) => {
    await settleLayout(page)
    const frame = await page.evaluate(snapshot)
    proof.frames[label] = frame
    verifyPose(frame, label)
    if (image) {
      const file = 'boundary-' + proof.id + '-' + label + '.png'
      const png = await canvas.screenshot({ path: path.join(evidence, file), scale: 'css', timeout: 18000 })
      const result = await page.evaluate(data => window.__boundaryAudit.pixels(data), png.toString('base64'))
      frame.picture = { file, sha256: createHash('sha256').update(png).digest('hex'), ...result }
      assert.ok(result.foreground > result.total * .001 && result.contrast >= 16, 'Nonblank canvas: ' + label)
    }
    if (screen) {
      frame.screen = 'boundary-' + proof.id + '-' + label + '-ui.png'
      await page.screenshot({ path: path.join(evidence, frame.screen), timeout: 18000 })
    }
    return frame
  }
  const focus = async () => {
    await host.evaluate(el => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
      el.focus({ preventScroll: true })
    })
    await settleLayout(page)
    assert.ok(await focused(host))
  }
  const next = async url => {
    const stream = await read()
    assert.equal(stream.url, url)
    return stream
  }
  const view = async point => {
    const button = page.locator('[data-viewpoint="' + point + '"]')
    await button.click({ timeout: 12000 })
  }
  return {
    page, proof, host, canvas, take, wait, next, focus, view,
    size: url => manifest.find(f => f.path === url).bytes,
    begin: (label, fixed = false) => page.evaluate(o => window.__boundaryAudit.begin(o.label, o.fixed), { label, fixed }),
    end: () => page.evaluate(() => window.__boundaryAudit.end()),
    arm: (id, url) => page.evaluate(o => window.__boundaryAudit.arm(o.id, o.url), { id, url }),
    release: id => page.evaluate(name => window.__boundaryAudit.release(name), id),
    // Real browser time for idle/tail exclusion and the fresh wheel gap.
    idle: ms => page.evaluate(duration => new Promise(resolve => setTimeout(resolve, duration)), ms),
  }
}

async function enter(control) {
  const { page, proof, take, wait, begin, host } = control
  const initial = await take('initial')
  assert.equal(initial.journey, null)
  assert.deepEqual(proof.requests, [full], 'No optional journey traffic before opting in')
  assert.equal(initial.quality, 'full')
  assert.equal(initial.p, 0)
  assert.equal(initial.reduced, proof.reduced)
  await begin('enter')
  await page.locator('details.labControls > summary').click()
  const toggle = action(page, 'toggle-journey')
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  await toggle.press('Enter')
  await wait({ p: 0 })
  await page.getByTestId('journey-status').waitFor()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  await settleLayout(page)
  assert.ok(await focused(host), 'Entering via keyboard focuses the interactive view')
  assert.deepEqual(await page.locator('[data-viewpoint]').evaluateAll(nodes =>
    nodes.map(node => Number(node.dataset.viewpoint))), [0, .2, .5, .8, 1])
}

export async function runBoundary(context, page, options, test) {
  const { evidence, wire, manifest, origin, report } = context
  const { id, hold = [], reduced = false, query = '' } = options
  const proof = { id, hold, reduced, query, frames: {}, status: 'incomplete' }
  report.scenarios.push(proof)
  const finish = async () => {
    proof.trace ??= await page.evaluate(() => window.__boundaryAudit.finish())
    proof.transport ??= await page.evaluate(() => window.__progressAudit.finish())
  }
  try {
    const next = await wire.attach(page, origin, proof, { holdAnnex: hold })
    await page.addInitScript(instrumentProgress, { holdCompile: false, holdDigest: false, fullSize: wire.fullSize })
    await page.addInitScript(observeBoundary, manifest)
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    const response = await page.goto(origin + '/foundation.html' + query, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200)
    await page.locator('#study-status[data-phase=ready]').waitFor()
    await page.evaluate(() => window.__boundaryAudit.start())
    const control = controls(context, page, proof, next)
    await enter(control)
    await test(control)
    await finish()
    inspectRun(proof, manifest)
    proof.status = 'pass'
    return proof
  } catch (error) {
    proof.status = 'failed'
    proof.failure = error.stack ?? String(error)
    if (!page.isClosed()) {
      try { proof.last = await page.evaluate(snapshot) } catch (e) { proof.snapshotError = String(e) }
      try { await finish() } catch (e) { proof.traceError = String(e) }
      try {
        proof.failureImage = 'boundary-' + id + '-failure.png'
        await page.screenshot({ path: path.join(evidence, proof.failureImage), timeout: 15000 })
      } catch (e) { proof.imageError = String(e) }
    }
    throw error
  }
}
