import assert from 'node:assert/strict'
import {
  action, focused, panel, radio, openSettings, closeSettings, choose, selectQuality,
  motionDescription, sameWorld, settleLayout,
} from './foundation-settings-proof.mjs'
import { openMenu, mapMenu, escapeMenu, showAngle, inspectLabControls } from './foundation-controls-menu.mjs'
import { theme } from './foundation-controls-layout.mjs'
import { finishPaint } from './foundation-controls-visual.mjs'

async function state(c, name) {
  await settleLayout(c.page)
  const data = c.proof.frames[name] = await c.page.evaluate(() => {
    const d = window.__foundation.diagnostics()
    const active = document.activeElement
    return {
      specimen: d.specimen, quality: d.quality, mode: d.mode, hold: d.hold, reducedMotion: d.reducedMotion, motionOverride: d.motionOverride,
      paused: d.paused, sceneId: d.sceneId, lifecycle: d.lifecycle, readingAnchor: d.readingAnchor,
      cameraProgress: d.cameraProgress, cameraTargetProgress: d.cameraTargetProgress, cameraPose: d.cameraPose,
      cameraMatrix: d.cameraMatrix, projectionMatrix: d.projectionMatrix, inputListeners: d.inputListeners,
      exposure: d.exposure, worldLights: d.worldLights, viewport: d.viewport,
      ambientSeconds: d.ambientSeconds, ambientMatrix: d.ambientMatrix,
      globalTheme: getComputedStyle(document.documentElement).getPropertyValue('--paper'),
      theme: document.querySelector('main').dataset.theme, locale: document.querySelector('main').lang,
      focus: active.dataset.action || active.id || active.tagName, scroll: scrollY,
      focusTop: active.getBoundingClientRect().top, frames: d.frameCount,
      anchorTop: d.readingAnchor ? document.getElementById(d.readingAnchor)?.getBoundingClientRect().top : null,
    }
  })
  return data
}

async function keyboardFocus(page, el) {
  await page.keyboard.press('Tab')
  await el.focus()
  await el.scrollIntoViewIfNeeded()
  await finishPaint(page)
}

const paint = item => [item.fill, item.ink, item.stroke, item.decoration, item.transform, item.shadow]

async function buttonStates(c) {
  const { page, proof, measure, shot, targets, record } = c
  const pause = action(page, 'pause'), toggle = action(page, 'toggle-menu')
  await targets('start')
  assert.equal(await page.getByRole('button', { name: 'Tạm dừng chuyển động', exact: true }).count(), 1)
  const primary = await measure('primary', pause, { border: true })
  const idle = await measure('secondary', toggle, { border: true })
  record(primary.variant === 'primary' && primary.fill === '#7a4c1f' && primary.ink === '#f4ead8', 'Filled primary')
  record(idle.variant === 'secondary' && idle.fill !== primary.fill, 'Thin-outline secondary')
  const previous = action(page, 'previous-view')
  const unavailable = await measure('first-view', previous, { border: true })
  assert.ok(unavailable.disabled && unavailable.description.length, 'First view explains previous direction')
  const initial = await state(c, 'initial')
  await previous.press('Enter')
  assert.equal((await state(c, 'after-disabled')).cameraProgress, initial.cameraProgress)
  await toggle.hover()
  await finishPaint(page)
  const hover = await measure('hover', toggle, { border: true })
  assert.ok(hover.hovered)
  assert.notDeepEqual(paint(hover), paint(idle))
  await shot('hover')
  await page.mouse.down()
  try {
    await finishPaint(page)
    const active = await measure('active', toggle, { border: true })
    assert.ok(active.active)
    assert.notDeepEqual(paint(active), paint(hover))
    await shot('pressed')
  } finally {
    await page.mouse.move(2, 2)
    await page.mouse.up()
  }
  await keyboardFocus(page, toggle)
  await measure('focus', toggle, { focus: true, border: true })
  const icons = proof.icons = await page.locator('.studyCommands .uiIcon').evaluateAll(nodes => nodes.map(el => ({
    hidden: el.getAttribute('aria-hidden'), stroke: getComputedStyle(el).stroke, fill: getComputedStyle(el).fill,
    paths: el.querySelectorAll('path').length, caption: el.closest('button')?.innerText.trim(),
  })))
  assert.ok(icons.length >= 2 && icons.every(row => row.hidden === 'true' && row.paths === 1 &&
    row.stroke !== 'none' && row.fill === 'none' && row.caption), 'Decorative line icons with visible labels')
  await shot('focus')
  await openMenu(c)
  const links = page.locator('#study-menu a[href]')
  assert.ok(await links.count() >= 3)
  await targets('contents', '#study-menu')
  const selected = await measure('selected', action(page, 'menu-content'))
  const other = await measure('not-selected', action(page, 'menu-map'))
  assert.notDeepEqual(paint(selected), paint(other))
  await shot('contents')
  await mapMenu(c, 'map')
  await escapeMenu(c)
  await openMenu(c)
  await action(page, 'menu-map').press('Space')
  await showAngle(c, .34)
  await pause.press('Space')
  assert.equal(await pause.getAttribute('aria-pressed'), 'true')
  const frozen = await state(c, 'paused')
  assert.ok(frozen.paused && frozen.cameraProgress === .34)
  await openMenu(c)
  await mapMenu(c, 'paused-map', { current: .34, reason: 'Tiếp tục chuyển động để chọn góc.' })
  await escapeMenu(c)
  sameWorld(frozen, await state(c, 'after-map'))
  return frozen
}

export async function desktop(c) {
  const { page, measure, shot, targets, proof } = c
  await theme(c, 'paper', 'light')
  const frozen = await buttonStates(c)
  await openSettings(page)
  const dialog = panel(page)
  await targets('preferences', '#study-settings')
  const groups = proof.groups = await dialog.locator('fieldset.settingsGroup').evaluateAll(list => list.map(el => ({
    legend: el.querySelector('legend')?.innerText,
    names: [...el.querySelectorAll('input[type=radio]')].map(n => n.name),
    checked: el.querySelectorAll('input:checked').length,
  })))
  assert.deepEqual(groups.map(g => g.names[0]).sort(), ['locale','quality','theme'])
  assert.ok(groups.every(group => group.legend && group.names.length === 2 && group.checked === 1))
  const bright = radio(page, 'theme', 'light')
  await bright.press('ArrowRight')
  const dark = radio(page, 'theme', 'dark')
  await dark.scrollIntoViewIfNeeded()
  assert.ok(await dark.isChecked() && await focused(dark))
  await theme(c, 'dark', 'dark')
  await measure('radio-focus', dark, { border: true, focus: true })
  await measure('radio-idle', bright, { border: true })
  await shot('radio')
  await choose(page, 'locale', 'en')
  await selectQuality(page, 'low')
  await action(page, 'reduce-motion').press('Enter')
  await finishPaint(page)
  const changed = await state(c, 'changes')
  assert.equal(changed.locale, 'en')
  assert.equal(changed.quality, 'low')
  assert.ok(changed.reducedMotion && changed.motionOverride === true && changed.paused)
  await motionDescription(page, changed)
  sameWorld(frozen, changed)
  await shot('settings')
  await closeSettings(page)
  await page.mouse.move(2, 2)
  await finishPaint(page)
  const primary = await measure('dark-primary', action(page, 'pause'), { border: true })
  assert.equal(primary.fill, '#e4bb77')
  assert.equal(primary.ink, '#24211d')
  await keyboardFocus(page, action(page, 'toggle-menu'))
  await measure('dark-focus', action(page, 'toggle-menu'), { border: true, focus: true })
  await shot('dark-focus')
  await action(page, 'pause').press('Space')
  assert.equal(await action(page, 'pause').getAttribute('aria-pressed'), 'false')
  await page.locator('header a[href="#projects"]').press('Enter')
  await page.locator('#projects:focus').waitFor()
  await page.keyboard.press('Tab')
  const project = page.locator('.portfolioContent article a[href]').first()
  assert.ok(await focused(project))
  await finishPaint(page)
  const reading = await state(c, 'reading')
  assert.equal(reading.mode, 'reading')
  assert.equal(reading.readingAnchor, await project.evaluate(a => a.closest('article').id))
  await measure('project-link', project, { focus: true })
  await targets('content', '.portfolioContent')
  await shot('reading')
  await openSettings(page, 'open-reading-settings')
  await choose(page, 'theme', 'light')
  await finishPaint(page)
  await closeSettings(page, 'open-reading-settings')
  const after = await state(c, 'after-reading-settings')
  sameWorld(reading, after, { reading: true })
  assert.equal(after.focus, 'open-reading-settings')
  await action(page, 'return-explore').press('Enter')
  await page.locator('.runtimeHost:focus').waitFor()
  const returned = await state(c, 'returned')
  assert.equal(returned.mode, 'explore')
  assert.equal(returned.cameraProgress, reading.cameraProgress)
}

export async function touch(c) {
  const { page, targets, proof, measure, shot } = c
  await theme(c, 'narrow', 'dark')
  const device = proof.pointer = await page.evaluate(() => ({
    points: navigator.maxTouchPoints, coarse: matchMedia('(pointer:coarse)').matches,
  }))
  assert.ok(device.coarse && device.points > 0)
  await targets('touch')
  const pause = action(page, 'pause')
  const label = await measure('touch-pause', pause, { border: true })
  assert.ok(label.label.includes('Pause'))
  await pause.tap()
  assert.equal(await pause.getAttribute('aria-pressed'), 'true')
  await pause.tap()
  await openMenu(c, true)
  await targets('touch-contents', '#study-menu')
  await mapMenu(c, 'touch-map', { touch: true })
  await showAngle(c, .68, true)
  await action(page, 'open-settings').tap()
  await panel(page).waitFor()
  await targets('touch-settings', '#study-settings')
  await radio(page, 'locale', 'vi').locator('..').tap()
  assert.ok(await radio(page, 'locale', 'vi').isChecked())
  await action(page, 'close-settings').tap()
  await panel(page).waitFor({ state: 'hidden' })
  await settleLayout(page)
  const back = await state(c, 'touch-back')
  assert.equal(back.locale, 'vi')
  assert.equal(back.cameraProgress, .68)
  await shot('touch-selection')
  await inspectLabControls(c, { touch: true })
}

export async function tracer(c) {
  const { page, targets, shot, proof } = c
  const canvas = page.locator('.runtimeHost canvas')
  await canvas.waitFor()
  const title = await page.locator('#study-heading').innerText()
  assert.equal(title, proof.locale === 'vi' ? 'Bản thử hình khối' : 'Geometry study')
  assert.equal(await page.getByRole('img', { name: title, exact: true }).count(), 1)
  const active = await state(c, 'tracer')
  assert.ok(active.lifecycle === 'ready' && active.frames > 0)
  await targets('tracer')
  await inspectLabControls(c)
  await openMenu(c)
  await mapMenu(c, 'tracer-map')
  await showAngle(c, .34)
  await action(page, 'pause').press('Space')
  const paused = await state(c, 'tracer-paused')
  assert.ok(paused.paused && paused.cameraProgress === .34)
  await shot('tracer-paused')
  await action(page, 'pause').press('Space')
}

export async function recovery(c) {
  const { page, targets, measure, shot } = c
  const retry = action(page, 'retry-runtime')
  assert.equal(await page.getByRole('button', { name: 'Thử lại cảnh', exact: true }).count(), 1)
  assert.equal(await page.locator('.portfolioContent article').count(), 3)
  await targets('failure')
  await openMenu(c)
  await mapMenu(c, 'not-ready', { reason: 'Thử lại cảnh để chọn góc.' })
  await escapeMenu(c)
  await openSettings(page)
  const quality = radio(page, 'quality', 'full')
  assert.ok(await quality.isDisabled())
  const locked = await measure('unavailable-detail', quality, { border: true })
  assert.ok(locked.description.some(s => s.includes('Thử lại cảnh trước khi đổi mức chi tiết.')))
  await shot('disabled-detail')
  await closeSettings(page)
  await keyboardFocus(page, retry)
  await measure('retry-focus', retry, { border: true, focus: true })
  await shot('expected-failure')
  // A visible, focused recovery action must not disappear when the reader
  // increases text size, then restores desktop dimensions.
  const original = page.viewportSize()
  for (const [viewport, fontSize] of [[{ width: 320, height: 800 }, '200%'], [original, '']]) {
    await page.setViewportSize(viewport)
    await finishPaint(page)
    await page.evaluate(value => { document.documentElement.style.fontSize = value }, fontSize)
    await finishPaint(page)
    const pose = await state(c, fontSize ? 'enlarged-retry' : 'restored-retry')
    pose.retry = await retry.evaluate(el => ({
      active: el === document.activeElement, top: el.getBoundingClientRect().top,
      bottom: el.getBoundingClientRect().bottom, root: getComputedStyle(document.documentElement).fontSize,
      height: innerHeight, overflowX: document.documentElement.scrollWidth - innerWidth,
    }))
    const box = pose.retry
    c.record(box.active && box.top >= -1 && box.bottom <= box.height + 1 && box.overflowX <= 1 &&
      pose.mode === 'explore' && !pose.readingAnchor && box.root === (fontSize ? '32px' : '16px'),
      'Tracer retry reflow ' + fontSize + ': ' + pose.mode + ' ' + JSON.stringify(box))
    if (fontSize) await shot('retry-double')
  }
  await retry.press('Enter')
  await page.locator('[data-testid=runtime-recovery][data-state=retry-failed]').waitFor()
  assert.ok(await focused(retry))
  await page.evaluate(() => { window.__controlsDenyContext = false })
  await retry.press('Space')
  await page.locator('#study-status[data-phase=ready]').waitFor()
  await settleLayout(page)
  assert.equal(await retry.count(), 0)
  assert.ok(await focused(page.locator('#study-heading')))
  await shot('recovered')
  await tracer(c)
}
