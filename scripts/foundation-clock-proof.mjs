import assert from 'node:assert/strict'
import path from 'node:path'
import { verifyGestures, checkReading, checkReduced } from './foundation-input-proof.mjs'

// Real renderer throughout. Only the second page controls passage of time and
// visibility, so the free-running observation is not proof by fake timers.
const viewport = { width: 1280, height: 900 }
const near = (a, b, tolerance = 1e-7) => Math.abs(a - b) <= tolerance

function readFrame() {
  const fields = [
    'cameraMatrix', 'projectionMatrix', 'cameraPose', 'cameraFov', 'ambientMatrix', 'ambientObject',
    'cameraProgress', 'cameraTargetProgress', 'cameraSeconds', 'ambientSeconds',
    'cameraDeltaSeconds', 'ambientDeltaSeconds', 'ambientIntensity', 'frameCount', 'activeLoop',
    'inputListeners', 'mode', 'hold', 'hidden', 'paused', 'reducedMotion', 'quality', 'viewport',
  ]
  const d = window.__foundation.diagnostics()
  return {
    ...Object.fromEntries(fields.map(key => [key, d[key]])), now: performance.now(), bounds: d.labStats?.bounds,
    uiMode: document.querySelector('main').dataset.mode, focus: document.activeElement?.dataset.testid ??
      document.activeElement?.dataset.action ?? document.activeElement?.tagName,
  }
}

// Project all corners of the GLB's bind-space bounds, independently of the
// runtime's FOV helper. A stable camera alone is not proof of narrow framing.
function visibleBounds({ cameraMatrix: camera, projectionMatrix: projection, bounds }) {
  const { min, max } = bounds
  let horizontal = 0, vertical = 0
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) {
    const eye = [x - camera[12], y - camera[13], z - camera[14]]
    const local = [0, 4, 8].map(i => eye.reduce((sum, n, axis) => sum + n * camera[i + axis], 0))
    const clip = row => local.reduce((sum, n, axis) => sum + n * projection[4 * axis + row], projection[12 + row])
    const w = clip(3)
    assert.ok(w > 0 && Math.abs(clip(2)) <= w, 'GLB bounds within the depth range')
    horizontal = Math.max(horizontal, Math.abs(clip(0) / w))
    vertical = Math.max(vertical, Math.abs(clip(1) / w))
  }
  return { horizontal, vertical }
}

function checkFrame(d, id) {
  for (const matrix of [d.cameraMatrix, d.ambientMatrix, d.projectionMatrix]) {
    assert.ok(matrix?.length === 16 && matrix.every(Number.isFinite), id + ': finite 4×4 matrix')
  }
  assert.equal(d.ambientObject, 'organic_skin')
  d.boundsInFrame = visibleBounds(d)
  assert.ok(d.boundsInFrame.horizontal <= 1 && d.boundsInFrame.vertical <= 1, id + ': all specimens framed')
  const { position, target } = d.cameraPose
  const length = Math.hypot(...position.map((n, i) => n - target[i]))
  for (let axis = 0; axis < 3; axis++) {
    assert.ok(near(d.cameraMatrix[12 + axis], position[axis]), id + ': camera origin')
    assert.ok(near(d.cameraMatrix[8 + axis], (position[axis] - target[axis]) / length), id + ': camera orientation')
  }
  assert.ok(d.frameCount > 0 && [0, 1].includes(d.activeLoop), id + ': one renderer loop at most')
  assert.equal(d.quality, 'full', id + ': no automatic downgrade')
  assert.equal(d.uiMode, d.mode, id + ': user-visible mode')
  for (const value of [d.cameraProgress, d.cameraTargetProgress]) {
    assert.ok(value >= 0 && value <= 1, id + ': bounded camera')
  }
  assert.ok(Math.abs(d.cameraTargetProgress - d.cameraProgress) <= .0450001, id + ': bounded lead')
  for (const delta of [d.cameraDeltaSeconds, d.ambientDeltaSeconds]) {
    assert.ok(delta >= 0 && delta <= .050001, id + ': bounded frame')
  }
}

function stationary(from, to) {
  assert.equal(to.cameraProgress, from.cameraProgress, 'No camera progress')
  assert.deepEqual(to.cameraMatrix, from.cameraMatrix, 'No camera movement')
  if (from.viewport.width === to.viewport.width && from.viewport.height === to.viewport.height) {
    assert.deepEqual(to.projectionMatrix, from.projectionMatrix, 'No lens drift')
  }
}

function frozen(from, to) {
  stationary(from, to)
  assert.equal(to.ambientSeconds, from.ambientSeconds)
  assert.equal(to.cameraSeconds, from.cameraSeconds)
  assert.deepEqual(to.ambientMatrix, from.ambientMatrix)
}

async function bounded(task, label, ms = 20000) {
  let timeout
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('No browser event: ' + label)), ms)
    })])
  } finally { clearTimeout(timeout) }
}

function probe(page, proof, evidence) {
  const host = page.getByTestId('interactive-viewport')
  const action = name => page.locator(`[data-action="${name}"]`)
  const take = async id => {
    const d = await page.evaluate(readFrame)
    proof.frames[id] = d
    checkFrame(d, id)
    return d
  }
  const ticks = async (count, duration = 50) => {
    for (let i = 0; i < count; i++) await page.clock.fastForward(duration)
  }
  const image = async name => {
    const file = name + '.png'
    const buffer = await host.locator('canvas').screenshot({ path: path.join(evidence, file) })
    proof.screens.push(file)
    return buffer.toString('base64')
  }
  return { page, proof, host, action, take, ticks, image, bounded, stationary, frozen, near }
}

async function enter(page, url) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(new URL('/foundation.html', url).href, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-phase=ready]').waitFor()
  assert.equal(await page.locator('canvas').count(), 1)
  const host = page.getByTestId('interactive-viewport')
  await host.focus()
  await host.scrollIntoViewIfNeeded()
  assert.ok(await host.evaluate(node => node === document.activeElement))
}

async function freeRunning({ page, proof, take }) {
  const first = await take('live-start')
  const published = await bounded(page.evaluate(async () => {
    let changes = 0
    const unsubscribe = window.__foundation.subscribe(() => { changes++ })
    try {
      for (let i = 0; i < 8; i++) await new Promise(resolve => requestAnimationFrame(resolve))
      return changes
    } finally { unsubscribe() }
  }), 'eight native animation frames')
  const last = await take('live-idle')
  proof.live = { published, rendered: last.frameCount - first.frameCount }
  assert.ok(proof.live.rendered >= 6 && published < proof.live.rendered, 'Draw without publishing every frame')
  assert.equal(last.activeLoop, 1)
  assert.ok(Number.isInteger(first.inputListeners) && first.inputListeners > 0)
  assert.equal(last.inputListeners, first.inputListeners)
  stationary(first, last)
  assert.equal(first.cameraSeconds, last.cameraSeconds)
  assert.ok(last.ambientSeconds > first.ambientSeconds)
  assert.notDeepEqual(last.ambientMatrix, first.ambientMatrix)
}

// Compare visible canvas pixels, not labels or serialised snapshots. The same
// camera must show local motion where the animated specimen is actually drawn.
async function pixelDelta(buffers) {
  const decoded = await Promise.all(buffers.map(async value => {
    const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const { width, height } = bitmap
    const surface = new OffscreenCanvas(width, height)
    const context = surface.getContext('2d')
    context.drawImage(bitmap, 0, 0)
    bitmap.close()
    return { width, height, pixels: context.getImageData(0, 0, width, height).data }
  }))
  const [{ width, height, pixels: a }, b] = decoded
  if (width !== b.width || height !== b.height) throw new Error('Canvas resized during pixel comparison')
  let changed = 0, left = width, top = height, right = 0, bottom = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.max(Math.abs(a[i] - b.pixels[i]), Math.abs(a[i + 1] - b.pixels[i + 1]),
      Math.abs(a[i + 2] - b.pixels[i + 2])) <= 8) continue
    const x = i / 4 % width, y = Math.floor(i / 4 / width)
    left = Math.min(x, left); top = Math.min(y, top)
    right = Math.max(x, right); bottom = Math.max(y, bottom)
    changed++
  }
  return { width, height, changed, fraction: changed / (width * height),
    bounds: changed ? { left, top, right, bottom } : null, threshold: 'max(abs(RGB)) > 8/255' }
}

async function verifyIdle({ take, ticks, image, page, proof }) {
  await ticks(2)
  const first = await take('idle-start')
  const start = await image('idle-start')
  await ticks(20)
  const last = await take('idle-one-second')
  const end = await image('idle-one-second')
  stationary(first, last)
  assert.equal(last.cameraSeconds, first.cameraSeconds)
  assert.ok(near(last.ambientSeconds - first.ambientSeconds, 1))
  assert.notDeepEqual(last.ambientMatrix, first.ambientMatrix)
  assert.equal(last.ambientIntensity, 1)
  proof.pixels = await page.evaluate(pixelDelta, [start, end])
  assert.ok(proof.pixels.changed > 60 && proof.pixels.fraction < .35, 'Local, visible ambient motion')
  const { left, right } = proof.pixels.bounds
  assert.ok(left + right > proof.pixels.width, 'At the front view the organic specimen is on the right')
}

export async function setHidden(page, hidden) {
  await page.evaluate(value => {
    for (const [key, state] of [['hidden', true], ['visibilityState', 'hidden']]) {
      if (value) Object.defineProperty(document, key, { configurable: true, value: state })
      else delete document[key]
    }
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

async function hiddenInterval({ page, take, ticks }, name, paused) {
  const from = await take(name + '-leaving')
  await setHidden(page, true)
  const hidden = await take(name + '-hidden')
  assert.equal(hidden.hidden, true)
  assert.equal(hidden.activeLoop, 0)
  assert.equal(hidden.cameraTargetProgress, hidden.cameraProgress)
  frozen(from, hidden)
  await ticks(1, 30000)
  const away = await take(name + '-thirty-seconds')
  assert.equal(away.now - hidden.now, 30000)
  assert.equal(away.frameCount, hidden.frameCount)
  frozen(hidden, away)
  await setHidden(page, false)
  await ticks(1, 16)
  const back = await take(name + '-visible')
  assert.equal(back.hidden, false)
  assert.equal(back.paused, paused)
  assert.equal(back.activeLoop, paused ? 0 : 1)
  stationary(hidden, back)
  assert.ok(back.ambientSeconds - hidden.ambientSeconds >= 0 && back.ambientSeconds - hidden.ambientSeconds <= .016001)
  await ticks(2, 32)
  const next = await take(name + '-next')
  stationary(back, next)
  if (paused) frozen(from, next)
  else assert.ok(next.ambientSeconds > back.ambientSeconds && next.ambientSeconds - back.ambientSeconds <= .064001)
}

async function verifyStops(p) {
  const { page, host, action, take, ticks, image, proof } = p
  await host.focus()
  await page.keyboard.press('ArrowDown')
  const pending = await take('before-hidden-input')
  assert.ok(pending.cameraTargetProgress > pending.cameraProgress)
  await hiddenInterval(p, 'tab', false)
  const pause = action('pause')
  await pause.click()
  assert.equal(await pause.getAttribute('aria-pressed'), 'true')
  const stopped = await take('paused')
  assert.ok(stopped.paused && !stopped.activeLoop)
  await host.focus()
  const a = await image('paused')
  await page.keyboard.press('ArrowDown')
  await ticks(1, 1000)
  frozen(stopped, await take('paused-blocked-input'))
  await hiddenInterval(p, 'paused-tab', true)
  const b = await image('paused-return')
  proof.pausedPixels = await page.evaluate(pixelDelta, [a, b])
  assert.equal(proof.pausedPixels.changed, 0, 'Pause keeps rendered pixels still across hidden time')
  await pause.click()
  assert.equal(await pause.getAttribute('aria-pressed'), 'false')
  await ticks(3)
  const resumed = await take('unpaused')
  stationary(stopped, resumed)
  assert.ok(resumed.ambientSeconds > stopped.ambientSeconds && !resumed.paused && resumed.activeLoop === 1)
}

export async function verifyIndependentClocks(page, url, evidence, receipt, observe) {
  const proof = { frames: {}, screens: [], input: {}, stages: [] }
  proof.method = {
    native: 'Direct entry, eight browser rAF events; count publications and WebGL draws',
    controlled: 'Separate page with Playwright Clock; fastForward fires at most one due rAF',
    visibility: 'Synthetic document.hidden and visibilityState followed by visibilitychange, not a physical tab switch',
    input: 'Trusted mouse wheel, pointer drag, keyboard, Chromium touch emulation. Synthetic nonfinite and edge inputs.',
  }
  receipt.clocks = proof
  receipt.limitations.push('Real Edge/Chromium WebGL. Scripted timings and tab visibility after the native idle sample; emulated touch. Not hardware FPS.')
  await page.setViewportSize(viewport)
  await enter(page, url)
  await freeRunning(probe(page, proof, evidence))
  proof.stages.push('native-idle')
  await page.goto('about:blank')
  const controlled = await page.context().browser().newPage({ viewport, hasTouch: true })
  observe(controlled)
  try {
    await controlled.clock.install()
    await enter(controlled, url)
    await controlled.clock.pauseAt((await controlled.evaluate(() => Date.now())) + 5000)
    const p = probe(controlled, proof, evidence)
    for (const [name, test] of [
      ['ambient-pixels', verifyIdle], ['gestures', verifyGestures], ['visibility-pause', verifyStops],
      ['reading-menu', checkReading], ['reduced-resize', checkReduced],
    ]) {
      proof.current = name
      await test(p)
      proof.stages.push(name)
    }
    delete proof.current
  } finally {
    await controlled.close()
  }
}
