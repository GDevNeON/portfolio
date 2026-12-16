import assert from 'node:assert/strict'
import {
  action, capture, choose, closeSettings, defaults, enterLab, openSettings, panel, radio, sameWorld,
  motionDescription, saved, settleLayout, waitForQuality,
} from './foundation-settings-proof.mjs'
import { verifyQuality } from './foundation-quality-proof.mjs'
import { verifyStorage } from './foundation-storage-proof.mjs'

async function labels(page, language) {
  const names = language === 'vi'
    ? ['Tiếng Việt', 'English', 'Giao diện sáng', 'Giao diện tối', 'Đầy đủ', 'Nhẹ']
    : ['Tiếng Việt', 'English', 'Light theme', 'Dark theme', 'Full detail', 'Low detail']
  for (const name of names) {
    assert.equal(await panel(page).getByRole('radio', { name, exact: true }).count(), 1, 'Label: ' + name)
  }
}

function themeDuration(frame) {
  return Math.max(...frame.transition.split(',').map(text => parseFloat(text) * (text.endsWith('ms') ? 1 : 1000)))
}

async function verifyDefaults(p, url) {
  const { page, take, image } = p
  // Force an English browser and a dark OS setting. Neither may replace the first-visit defaults.
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' })
  await enterLab(page, url)
  const first = await take('first-visit')
  assert.deepEqual([first.locale, first.theme, first.quality, first.motionOverride, first.paused, first.reducedMotion],
    ['vi', 'light', 'full', null, false, false])
  assert.equal(first.cameraProgress, 0)
  assert.equal(await saved(page), null)
  await action(page, 'next-view').click()
  const pose = await take('nonzero-view')
  assert.ok(pose.cameraProgress > 0 && pose.cameraProgress < 1)
  await openSettings(page)
  await labels(page, 'vi')
  for (const field of ['locale', 'theme', 'quality']) assert.ok(await radio(page, field, defaults[field]).isChecked())
  assert.equal(await panel(page).getByTestId('session-warning').isVisible(), false)
  await image('settings-default')
  await choose(page, 'theme', 'dark')
  await settleLayout(page)
  await page.locator('main.foundationRoot').evaluate(node => Promise.all(node.getAnimations().map(a => a.finished)))
  const dark = await take('theme-dark')
  sameWorld(pose, dark)
  assert.equal(dark.theme, 'dark')
  assert.equal(dark.quality, 'full')
  assert.notEqual(dark.background, pose.background, 'The UI theme really changed')
  assert.equal(themeDuration(dark), 160)
  assert.deepEqual(await saved(page), { ...defaults, theme: 'dark' })
  await image('settings-dark')
}

async function verifyMotion({ page, take }) {
  const original = await take('motion-baseline')
  const reduce = action(page, 'reduce-motion')
  const follow = action(page, 'follow-motion')
  const check = async (id, os, override) => {
    const active = override ?? os
    await page.waitForFunction(({ os, active, override }) => {
      const d = window.__foundation.diagnostics()
      return matchMedia('(prefers-reduced-motion: reduce)').matches === os &&
        d.motionOverride === override && d.reducedMotion === active
    }, { os, active, override })
    await settleLayout(page)
    const f = await take(id)
    sameWorld(original, f)
    assert.equal(f.quality, 'full')
    assert.equal(f.paused, false)
    assert.equal(f.activeLoop, active ? 0 : 1)
    await motionDescription(page, f)
    assert.equal(await follow.getAttribute('aria-pressed'), String(override === null))
    assert.match(await reduce.innerText(), active ? /Tắt\s+Giảm chuyển động/i : /Bật\s+Giảm chuyển động/i)
    assert.equal((await saved(page)).reducedMotion, override)
    return f
  }
  const system = reducedMotion => page.emulateMedia({ reducedMotion })
  await check('os-normal', false, null)
  await system('reduce')
  const reduced = await check('os-reduced', true, null)
  await choose(page, 'theme', 'light')
  const still = await check('reduced-theme', true, null)
  sameWorld(reduced, still)
  assert.equal(themeDuration(still), 0)
  assert.equal(still.theme, 'light')
  assert.notEqual(reduced.background, still.background)
  await reduce.click()
  await check('override-normal', true, false)
  await system('no-preference')
  await check('override-os-off', false, false)
  await system('reduce')
  await check('override-os-on', true, false)
  await follow.click()
  await check('os-restored', true, null)
  await system('no-preference')
  await check('os-changed-again', false, null)
  await closeSettings(page)
  assert.deepEqual(await saved(page), defaults)
}

async function verifyReload({ page, proof, take, image }, url) {
  // Leaving a fragment via goto alone can be a same-document navigation.
  await page.goto('about:blank')
  const assets = []
  const observe = r => {
    const file = new URL(r.url()).pathname
    if (file.endsWith('.glb')) assets.push(file)
  }
  page.on('request', observe)
  try {
    await page.goto(new URL('/foundation.html', url).href, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-phase=ready]').waitFor()
    await waitForQuality(page, 'low')
    await settleLayout(page)
  } finally {
    page.off('request', observe)
  }
  proof.reloadAssets = assets
  assert.ok(assets.length && assets.every(file => file.endsWith('/lab-low.glb')), 'Saved low detail loaded directly')
  const restored = await take('healthy-new-visit')
  assert.deepEqual([restored.locale, restored.theme, restored.quality, restored.reducedMotion, restored.motionOverride, restored.paused],
    ['en', 'dark', 'low', true, true, false])
  await openSettings(page)
  await labels(page, 'en')
  await motionDescription(page, restored)
  assert.equal(await radio(page, 'quality', 'low').isChecked(), true)
  assert.equal(await panel(page).getByTestId('session-warning').isVisible(), false)
  await image('settings-restored')
  await closeSettings(page)

  // Temporary preview parameters must not leak into persisted settings.
  await page.goto(new URL('/foundation.html?theme=light&locale=vi', url).href, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-phase=ready]').waitFor()
  await waitForQuality(page, 'low')
  const preview = await take('query-override')
  assert.deepEqual([preview.locale, preview.theme], ['vi', 'light'])
  await openSettings(page)
  await action(page, 'follow-motion').click()
  await page.waitForFunction(() => window.__foundation.diagnostics().motionOverride === null)
  assert.deepEqual(await saved(page), { ...defaults, locale: 'en', theme: 'dark', quality: 'low' })
}

export async function verifyPreferenceMatrix(page, url, evidence, receipt, observe) {
  const proof = receipt.preferences = { stages: [], frames: {}, screens: [] }
  receipt.limitations.push('Real GLB and renderer; OS preferences, storage failures, corrupt response and held request are simulated in isolated browser contexts. Orientation uses viewport resizing, not a phone.')
  await page.setViewportSize({ width: 1280, height: 900 })
  const p = capture(page, evidence, proof)
  for (const [id, check] of [
    ['defaults-theme', verifyDefaults], ['motion-override', verifyMotion],
    ['quality-reading', verifyQuality], ['persisted-reload', verifyReload],
  ]) {
    proof.current = id
    try {
      await check(p, url)
    } catch (error) {
      await p.image(id + '-failed').catch(e => { proof.captureError = String(e) })
      throw error
    }
    proof.stages.push(id)
  }
  await page.goto('about:blank')
  proof.current = 'session-storage'
  await verifyStorage(page.context().browser(), observe, url, evidence, proof)
  proof.stages.push(proof.current)
  delete proof.current
}
