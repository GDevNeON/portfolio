import assert from 'node:assert/strict'
import path from 'node:path'

export const preferenceKey = 'neon.foundation.preferences.v1'
export const defaults = { version: 1, locale: 'vi', theme: 'light', quality: 'full', reducedMotion: null }
export const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), preferenceKey)
export const action = (page, name) => page.locator('[data-action="' + name + '"]')
export const panel = page => page.getByTestId('settings-panel')
export const radio = (page, name, value) => panel(page).locator('input[type=radio][name="' + name + '"][value="' + value + '"]')
export const focused = el => el.evaluate(node => node === document.activeElement)

export async function openSettings(page, trigger = 'open-settings') {
  await action(page, trigger).click()
  await panel(page).waitFor()
  assert.ok(await panel(page).evaluate(node => node.matches('dialog:modal') && node.contains(document.activeElement)),
    'A modal dialog receives focus')
}

export async function closeSettings(page, trigger = 'open-settings') {
  await page.keyboard.press('Escape')
  await panel(page).waitFor({ state: 'hidden' })
  assert.ok(await focused(action(page, trigger)), 'Escape restores the settings trigger')
}

export async function motionDescription(page, frame) {
  const button = action(page, 'reduce-motion')
  // A command whose label changes ("Turn on"/"Turn off") is not an aria-pressed toggle.
  assert.equal(await button.getAttribute('aria-pressed'), null)
  assert.equal(await button.getAttribute('data-reduced'), String(frame.reducedMotion))
  const description = await button.evaluate(el => (el.getAttribute('aria-describedby') || '')
    .split(/\s+/).map(id => document.getElementById(id)?.innerText ?? '').join(' ').replace(/\s+/g, ' ').trim())
  const en = frame.locale === 'en'
  const state = en ? ['Reduced motion is off.', 'Reduced motion is on.'] : ['Đang tắt.', 'Đang bật.']
  const source = en ? ['Using your device setting.', 'Using your choice.'] : ['Theo thiết bị.', 'Theo lựa chọn của bạn.']
  assert.ok(description.includes(state[Number(frame.reducedMotion)]), 'Describe effective motion: ' + description)
  assert.ok(description.includes(source[Number(frame.motionOverride !== null)]), 'Describe motion source: ' + description)
  if (frame.paused && !en) assert.match(description, /Cảnh vẫn tạm dừng\./)
  frame.motionDescription = description
}

export async function choose(page, key, value) {
  const input = radio(page, key, value)
  assert.ok(await input.isEnabled(), key + ' enabled')
  await input.press('Space')
  assert.ok(await focused(input), key + ' choice retains focus')
}

export async function waitForQuality(page, quality, error = false) {
  await page.waitForFunction(({ quality, error }) => {
    const d = window.__foundation.diagnostics()
    return d.quality === quality && d.loadPhase === 'ready' && d.pendingQuality === null &&
      d.qualityInFlight === 0 && Boolean(d.qualityError) === error
  }, { quality, error })
}

export async function selectQuality(page, quality) {
  await choose(page, 'quality', quality)
  await waitForQuality(page, quality)
  const chosen = radio(page, 'quality', quality)
  assert.ok(await chosen.isChecked() && await focused(chosen), 'Successful quality selection retains focus')
  assert.equal(await panel(page).getByTestId('quality-status').getAttribute('data-state'), 'ready')
}

export async function changeLabQuality(page, quality) {
  await openSettings(page)
  await selectQuality(page, quality)
  await closeSettings(page)
}

export async function settleLayout(page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
}

export async function enterLab(page, url) {
  await page.goto(new URL('/foundation.html', url).href, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-phase=ready]').waitFor()
  await settleLayout(page)
  assert.equal(await page.locator('canvas').count(), 1)
}

// Record actual renderer values, not inferred theme defaults or the last published React snapshot.
function inspect() {
  const d = window.__foundation.diagnostics()
  const fields = [
    'sceneId', 'quality', 'pendingQuality', 'qualityError', 'qualityInFlight', 'loadPhase', 'mode', 'readingAnchor',
    'cameraProgress', 'cameraTargetProgress', 'cameraPose', 'cameraMatrix', 'projectionMatrix', 'ambientSeconds',
    'ambientMatrix', 'paused', 'reducedMotion', 'worldLights', 'exposure', 'inputListeners', 'resources',
    'owners', 'memory', 'activeLoop', 'viewport', 'motionOverride', 'motionListeners', 'frameCount',
  ]
  const main = document.querySelector('main.foundationRoot')
  const anchor = d.readingAnchor && document.getElementById(d.readingAnchor)
  const focus = document.activeElement
  const css = getComputedStyle(main)
  const globalTheme = [document.documentElement, document.body].map(node => ({
    class: node.className, theme: node.dataset.theme ?? null,
  }))
  return {
    ...Object.fromEntries(fields.map(key => [key, d[key]])),
    triangles: d.labStats?.triangles, meshes: d.labStats?.meshes, bytes: d.asset?.bytes,
    theme: main.dataset.theme, locale: main.lang, globalTheme,
    color: css.color, background: css.backgroundColor, transition: css.transitionDuration,
    viewportSize: [innerWidth, innerHeight], scrollY, anchorTop: anchor ? anchor.getBoundingClientRect().top : null,
    uiAnchor: main.dataset.readingAnchor || null,
    focus: focus.dataset.action || focus.dataset.testid || (focus.name ? focus.name + ':' + focus.value : focus.id || focus.tagName),
    canvasCount: document.querySelectorAll('canvas').length,
  }
}

export function capture(page, evidence, proof) {
  const take = async id => {
    const d = await page.evaluate(inspect)
    proof.frames[id] = d
    assert.equal(d.loadPhase, 'ready', id + ': keep the last complete scene')
    assert.equal(d.canvasCount, 1)
    assert.equal(d.motionListeners, d.motionOverride === null ? 1 : 0)
    assert.ok(d.inputListeners > 0)
    assert.ok(d.resources > 0 && d.owners === 1 && d.triangles > 0 && d.meshes > 0, id + ': live GLB')
    assert.equal(d.uiAnchor, d.readingAnchor, id + ': runtime and DOM anchor agree')
    assert.ok(d.worldLights?.length >= 2 && d.worldLights.every(light =>
      light.type && light.color != null && Number.isFinite(light.intensity) && light.position?.every(Number.isFinite)))
    assert.ok(d.exposure > 0 && Number.isFinite(d.exposure))
    for (const matrix of [d.cameraMatrix, d.projectionMatrix, d.ambientMatrix]) {
      assert.ok(matrix?.length === 16 && matrix.every(Number.isFinite), id + ': live matrices')
    }
    return d
  }
  const image = async id => {
    const file = id + '.png'
    await page.screenshot({ path: path.join(evidence, file), timeout: 15000 })
    proof.screens.push(file)
  }
  return { page, proof, take, image }
}

export function sameWorld(a, b, { reading = false, frozen = a.paused || a.reducedMotion } = {}) {
  const keys = ['sceneId', 'worldLights', 'exposure', 'cameraProgress', 'cameraPose', 'cameraMatrix',
    'cameraTargetProgress', 'globalTheme', 'inputListeners']
  if (a.viewport.width === b.viewport.width && a.viewport.height === b.viewport.height) keys.push('projectionMatrix')
  if (frozen) keys.push('ambientSeconds', 'ambientMatrix')
  if (reading) {
    keys.push('mode', 'readingAnchor')
    assert.ok(a.readingAnchor && Number.isFinite(b.anchorTop) && Math.abs(a.anchorTop - b.anchorTop) <= 2,
      'Reading block drift: ' + a.anchorTop + ' to ' + b.anchorTop)
  }
  for (const key of keys) assert.deepEqual(b[key], a[key], 'Stable ' + key)
}

export function samePool(a, b) {
  for (const key of ['resources', 'owners', 'memory', 'meshes', 'inputListeners']) {
    assert.deepEqual(b[key], a[key], 'Return to resource baseline: ' + key)
  }
}
