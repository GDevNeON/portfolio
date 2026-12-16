import assert from 'node:assert/strict'
import { action, focused, settleLayout } from './foundation-settings-proof.mjs'
import { heldTransfer } from './foundation-life-observer.mjs'
import { finishPaint } from './foundation-controls-visual.mjs'

const expected = {
  vi: ['Mở menu', 'Đóng menu', 'Nội dung', 'Bản đồ', 'Mục này chưa mở được. Xem các liên kết chính để tiếp tục.'],
  en: ['Open menu', 'Close menu', 'Contents', 'Map', 'This destination is unavailable. Use the main links to continue.'],
}

const activate = (button, touch) => touch ? button.tap() : button.press('Enter')
const menu = page => page.getByTestId('study-menu')
const list = page => menu(page).locator('.menuDestinations')
const toggle = page => action(page, 'toggle-menu')

export async function openMenu(c, touch = false) {
  const { page, proof } = c
  const [open, close, contents, map] = expected[proof.locale]
  assert.equal(await toggle(page).getAttribute('aria-controls'), 'study-menu')
  assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false')
  assert.equal(await page.getByRole('button', { name: open, exact: true }).count(), 1)
  await activate(toggle(page), touch)
  await menu(page).waitFor()
  await finishPaint(page)
  assert.equal(await toggle(page).getAttribute('aria-expanded'), 'true')
  assert.equal(await page.getByRole('button', { name: close, exact: true }).count(), 1)
  for (const name of [contents, map]) assert.equal(await menu(page).getByRole('button', { name, exact: true }).count(), 1)
  assert.equal(await list(page).count(), 1)
  assert.equal(await list(page).getAttribute('role'), 'navigation')
  assert.equal(await list(page).getAttribute('aria-label'), contents)
  assert.equal(await menu(page).locator('[data-map-view]').count(), 0)
  assert.equal(await action(page, 'menu-content').getAttribute('aria-pressed'), 'true')
  assert.equal(await action(page, 'menu-map').getAttribute('aria-pressed'), 'false')
}

export async function mapMenu(c, id, options = {}) {
  const { page, proof, targets, shot, measure } = c
  const current = options.current ?? 0
  const view = options.journey ? [0,.2,.5,.8,1] : [0,.34,.68,1]
  await activate(action(page, 'menu-map'), options.touch)
  await finishPaint(page)
  const pane = list(page)
  assert.equal(await pane.count(), 1)
  assert.equal(await pane.getAttribute('role'), 'group')
  assert.equal(await pane.getAttribute('aria-label'), expected[proof.locale][3])
  assert.equal(await menu(page).locator('a[href]').count(), 0)
  assert.equal(await action(page, 'menu-content').getAttribute('aria-pressed'), 'false')
  assert.equal(await action(page, 'menu-map').getAttribute('aria-pressed'), 'true')
  const rows = proof.frames[id] = await pane.locator('[data-map-view]').evaluateAll(buttons => buttons.map(el => ({
    tag: el.tagName, value: Number(el.dataset.mapView), selected: el.getAttribute('aria-pressed'),
    current: el.getAttribute('aria-current'), marker: el.querySelector('.menuCurrent')?.innerText,
    reason: document.getElementById('menu-guide')?.innerText, disabled: el.disabled, guarded: el.getAttribute('aria-disabled'),
  })))
  assert.deepEqual(rows.map(item => item.value), view)
  assert.ok(rows.every(item => item.tag === 'BUTTON' && item.selected === String(item.value === current)))
  assert.deepEqual(rows.filter(item => item.current === 'location').map(item => item.value), [current])
  assert.ok(rows.find(item => item.value === current).marker)
  if (options.reason) {
    assert.ok(rows.every(item => item.disabled && item.reason.includes(options.reason)), 'Readable locked map reason')
    const sample = await measure(id + '-disabled', pane.locator('[data-map-view]').first(), { border: true })
    assert.ok(sample.disabled && sample.description.some(reason => reason.includes(options.reason)))
  }
  await targets(id, '#study-menu')
  await shot(id)
}

export async function escapeMenu({ page }) {
  await page.keyboard.press('Escape')
  await menu(page).waitFor({ state: 'hidden' })
  assert.ok(await focused(toggle(page)), 'Escape returns to the disclosure')
  assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false')
  assert.equal(await list(page).count(), 0)
}

export async function showAngle(c, position, touch = false) {
  const { page } = c
  await activate(menu(page).locator('[data-map-view="' + position + '"]'), touch)
  await menu(page).waitFor({ state: 'hidden' })
  await page.waitForFunction(value => {
    const d = window.__foundation.diagnostics()
    return d.mode === 'explore' && d.cameraProgress === value && d.cameraTargetProgress === value
  }, position)
  await page.getByTestId('interactive-viewport').locator('canvas').waitFor()
  assert.ok(await focused(page.getByTestId('interactive-viewport')))
}

async function resizeAtLastItem(c, links) {
  const { page, measure, proof, record, shot, targets } = c
  const last = await links.nth(23).elementHandle()
  // Deliberately never refocus or scroll the last item between measurements.
  // Reacquiring a Locator would hide replacement of the original DOM node.
  try {
    for (const [width, font] of [[390, 16], [320, 32]]) {
      if (width === 320) {
        await page.setViewportSize({ width, height: 844 })
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
      }
      await finishPaint(page)
      const id = 'last-link-' + width
      const data = proof.frames[id] = await last.evaluate(link => {
        const parent = link.closest('.menuDestinations')
        const area = parent.getBoundingClientRect()
        const box = link.getBoundingClientRect()
        const css = getComputedStyle(link)
        const outline = parseFloat(css.outlineWidth) + parseFloat(css.outlineOffset)
        const before = getComputedStyle(link, '::before'), after = getComputedStyle(link, '::after')
        const left = area.left + parent.clientLeft, top = area.top + parent.clientTop
        const marks = [before, after].map(s => ({ top: parseFloat(s.top), height: parseFloat(s.height) }))
        const outer = {
          left: box.left - Math.max(outline, -parseFloat(before.left)),
          right: box.right + Math.max(outline, -parseFloat(after.right)),
          top: box.top - Math.max(outline, ...marks.map(mark => -mark.top)),
          bottom: box.bottom + Math.max(outline, ...marks.map(mark => mark.top + mark.height - box.height)),
        }
        const insets = [outer.left - left, left + parent.clientWidth - outer.right,
          outer.top - top, top + parent.clientHeight - outer.bottom]
        return {
          width: innerWidth, height: innerHeight, root: parseFloat(getComputedStyle(document.documentElement).fontSize),
          current: link.isConnected && document.activeElement === link && parent.querySelectorAll('a[href]')[23] === link,
          scroll: parent.scrollTop, pageScroll: scrollY, href: link.getAttribute('href'), label: link.innerText,
          independent: parent.scrollHeight > parent.clientHeight && parent.scrollWidth <= parent.clientWidth + 1,
          outline, marks, insets, viewport: [outer.left, document.documentElement.clientWidth - outer.right,
            outer.top, innerHeight - outer.bottom],
        }
      })
      record(data.width === width && data.root === font && data.current && data.independent &&
        data.scroll > 0 && data.insets.every(edge => edge >= -1) && data.viewport.every(edge => edge >= -1),
        id + ': focus or its marks escaped menu: ' + JSON.stringify(data))
      await measure(id, last, { focus: true })
      await targets(id, '#study-menu')
      await shot(id)
    }
  } finally { await last.dispose() }
}

export async function checkFixture(c, fixture) {
  const { page, proof, record, targets, shot } = c
  await openMenu(c)
  const pane = list(page)
  const links = pane.getByRole('link')
  const count = await links.count()
  const warning = (await pane.locator('.menuUnavailable').allInnerTexts()).join(' ')
  const info = proof.frames[fixture] = await pane.evaluate(el => ({
    destinations: [...el.querySelectorAll('a[href]')].map(link => ({
      href: link.getAttribute('href'), resolves: !!link.hash && !!document.getElementById(link.hash.slice(1)),
    })),
    height: el.clientHeight, total: el.scrollHeight, overflow: getComputedStyle(el).overflowY,
    horizontal: el.scrollWidth - el.clientWidth, index: el.tabIndex, before: el.scrollTop,
    hint: el.getAttribute('aria-describedby'), primary: document.querySelectorAll('header nav a[href]').length,
  }))
  info.warning = warning
  assert.ok(info.primary >= 2 && info.destinations.every(item => item.resolves))
  if (fixture === 'empty' || fixture === 'partial') assert.ok(warning.includes(expected[proof.locale][4]))
  if (fixture === 'empty') assert.equal(count, 0)
  if (fixture === 'single') assert.equal(count, 1)
  if (fixture === 'partial') assert.ok(count === 5 && warning.includes('Car Booking Website'))
  if (fixture === 'overflow') {
    assert.ok(count === 24 && info.height < info.total && info.index === 0 && /auto|scroll/.test(info.overflow))
    assert.equal(info.hint, 'menu-scroll')
    await links.nth(count - 2).focus()
    await page.keyboard.press('Tab')
    await settleLayout(page)
    assert.ok(await focused(links.last()))
    info.after = await pane.evaluate(el => el.scrollTop)
    record(info.after > info.before && info.horizontal <= 1, 'List does not scroll vertically to its last link')
  } else await action(page, 'menu-content').focus()
  await targets('disclosure', '#study-menu')
  await shot('disclosure')
  if (fixture === 'overflow') await resizeAtLastItem(c, links)
  await escapeMenu(c)
  await shot('returned')
}

export async function inspectLabControls(c, { touch = false, leaveOpen = false } = {}) {
  const { page, targets, shot } = c
  const summary = page.locator('.labControls > summary')
  const toggleLab = () => touch ? summary.tap() : summary.press('Space')
  const showing = () => summary.evaluate(el => el.parentElement.open)
  assert.equal(await showing(), false)
  const closed = await targets('lab-closed', '.labControls')
  assert.deepEqual(closed.targets.map(row => row.tag), ['SUMMARY'])
  await toggleLab()
  await finishPaint(page)
  assert.equal(await showing(), true)
  const open = await targets('lab-open', '.labControls')
  assert.ok(open.targets.some(t => t.action === 'open-detail-settings' && t.label && t.aria))
  assert.ok(open.targets.some(t => t.tag === 'SELECT' && t.aria))
  if (!c.proof.id.startsWith('tracer')) {
    assert.ok(open.targets.some(t => t.action === 'toggle-journey' && t.label))
    assert.ok(open.targets.some(t => t.tag === 'BUTTON' && !t.action && t.label))
  }
  await shot('lab-open', page.locator('.labControls'))
  if (!leaveOpen) {
    await toggleLab()
    await finishPaint(page)
    assert.equal(await showing(), false)
  }
}

export async function checkGuard(c) {
  const { page, proof, targets, shot } = c
  await inspectLabControls(c, { leaveOpen: true })
  await action(page, 'toggle-journey').waitFor()
  const half = page.locator('[data-viewpoint="0.5"]')
  await heldTransfer(page, '**/foundation/lab/study-annex-full.glb', async wait => {
    await action(page, 'toggle-journey').press('Enter')
    proof.held = await wait()
    await page.locator('.runtimeHost:focus').waitFor()
    await half.press('Enter')
    await page.locator('[data-testid=journey-status][data-state=waiting]').waitFor()
    await settleLayout(page)
    assert.equal(await half.getAttribute('aria-disabled'), 'true')
    await half.press('Enter')
    assert.ok(await focused(half), 'Unavailable stop retains keyboard focus')
    await targets('journey')
    await shot('waiting')
    await openMenu(c)
    await mapMenu(c, 'waiting-map', { journey: true, current: .2 })
    const next = menu(page).locator('[data-map-view="0.5"]')
    assert.equal(await next.getAttribute('aria-disabled'), 'true')
    await next.press('Enter')
    assert.ok(await menu(page).isVisible())
    const frozen = proof.frames.guarded = await page.evaluate(() => {
      const d = window.__foundation.diagnostics()
      return [d.cameraProgress, d.cameraTargetProgress, d.journey.status, d.mode]
    })
    assert.deepEqual(frozen, [.2,.2,'waiting','menu'])
    await escapeMenu(c)
  })
  await page.locator('[data-testid=journey-status][data-state=available]').waitFor()
  assert.equal(await page.evaluate(() => window.__foundation.diagnostics().cameraProgress), .2)
  await openMenu(c)
  await mapMenu(c, 'ready-map', { journey: true, current: .2 })
  await showAngle(c, .5)
  await page.locator('[data-testid=journey-status][data-section=annex]').waitFor()
  await shot('annex')
}
