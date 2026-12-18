import assert from 'node:assert/strict'
import path from 'node:path'
import { writeFile } from 'node:fs/promises'
import { finishPaint, sampleControl } from './foundation-controls-visual.mjs'
import { textGeometry, safeText } from './foundation-controls-layout.mjs'
import { base, sha } from './foundation-measure-static.mjs'
import { ready } from './foundation-measure-page.mjs'

const views = [{ width: 1280, height: 960, scale: 1 }, { width: 320, height: 900, scale: 2 }]
const panel = 'section[aria-labelledby="measure-title"]'
const first = '[data-action="measure-snapshot"]'
const second = '[data-action="measure-active"]'

function textBounds(nodes) {
  const range = document.createRange()
  return nodes.map(node => {
    range.selectNodeContents(node)
    const box = node.getBoundingClientRect()
    const rects = [...range.getClientRects()].filter(rect => rect.width && rect.height)
    const overflow = Math.max(0, ...rects.map(rect => Math.max(
      box.left - rect.left, rect.right - box.right, box.top - rect.top, rect.bottom - box.bottom)))
    return { name: node.id || node.dataset.action, text: node.innerText, lines: rects.length, overflow }
  })
}

async function inspect(page, selector) {
  const node = page.locator(selector)
  await finishPaint(page)
  return {
    ...await node.evaluate(sampleControl),
    ...await node.evaluate(control => {
      const r = control.getBoundingClientRect()
      return {
        describedBy: control.getAttribute('aria-describedby')?.split(/\s+/) ?? [],
        activeElement: document.activeElement?.getAttribute('data-action') ?? document.activeElement?.tagName,
        hit: control.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
        insets: [r.left, innerWidth - r.right, r.top, innerHeight - r.bottom],
      }
    }),
  }
}

async function capture(page, row, folder) {
  const shot = async (label, subject = page) => {
    const file = row.id + '-' + label + '.png'
    const bytes = await subject.screenshot({ type: 'png', timeout: 30000 })
    await writeFile(path.join(folder, file), bytes, { flag: 'wx' })
    row.screens.push({ file, bytes: bytes.length, sha256: sha(bytes) })
  }
  await page.goto(base + '/foundation.html?measure=lab-active', { waitUntil: 'load' })
  row.guard = await ready(page, true)
  if (row.scale === 2) await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await finishPaint(page)
  const scope = page.locator(panel)
  await scope.evaluate(section => section.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await finishPaint(page)
  // Use real keyboard order. Enter is sent only to the settings recorder;
  // the timed action receives focus but no click, key activation or API call.
  await page.locator('#motion-specimen > summary').press('Tab')
  row.first = await inspect(page, first)
  await shot('snapshot-focus')
  await page.locator(first).press('Enter')
  await page.locator('#measure-status:not(:empty)').waitFor()
  await page.keyboard.press('Tab')
  row.second = await inspect(page, second)
  await shot('start-focus')
  row.layout = await scope.evaluate(section => ({
    root: parseFloat(getComputedStyle(document.documentElement).fontSize), lang: section.closest('main').lang,
    theme: section.closest('main').dataset.theme,
    width: innerWidth, height: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth,
    studyWidth: section.clientWidth, studyOverflow: section.scrollWidth - section.clientWidth,
    statusRole: section.querySelector('#measure-status').getAttribute('role'),
    statusAtomic: section.querySelector('#measure-status').getAttribute('aria-atomic'),
    snapshot: section.querySelector('[data-testid=measurement-snapshot]').dataset.state,
    timing: section.querySelector('[data-testid=measurement-result]').dataset.state,
  }))
  assert.equal(row.layout.timing, 'idle', 'Guard must not start the timed run')
  const text = scope.locator('#measure-title, #measure-note, button, #measure-status')
  row.bounds = await text.evaluateAll(textBounds)
  row.geometry = await text.evaluateAll(textGeometry)
  row.copy = []
  for (const id of ['measure-title', 'measure-note', 'measure-status']) {
    row.copy.push({ id, ...await page.locator('#' + id).evaluate(sampleControl) })
  }
  await shot('section', scope)
}

// Capture only, no visual judgment or technical score before Assessment A.
// A separate pure read below audits the sealed measurements, never the live UI.
export async function captureGuards(pageFor, folder, receipt) {
  receipt.surfaces = []
  for (const view of views) for (const locale of ['vi', 'en']) for (const theme of ['light', 'dark']) {
    const row = { ...view, locale, theme, id: [view.width, locale, theme].join('-'), screens: [] }
    receipt.surfaces.push(row)
    const page = await pageFor(row)
    try { await capture(page, row, folder) }
    finally { await page.context().close() }
  }
}

export function auditGuards(receipt) {
  assert.equal(receipt.options.mode, 'guard')
  assert.equal(receipt.exitCode, 0)
  assert.equal(receipt.completedBuildIdentity, receipt.buildIdentity)
  assert.equal(receipt.completedSourceIdentity, receipt.sourceIdentity)
  assert.equal(receipt.surfaces.length, 8)
  const failures = [], controls = []
  let checks = 0
  const record = (condition, detail) => { checks++; if (!condition) failures.push(detail) }
  const expected = {
    vi: ['Ghi thông số', 'Đo khung hình', 'Đo hiệu năng', 'Đã ghi thông số của góc hiện tại.'],
    en: ['Record settings', 'Measure frames', 'Measure performance', 'Settings recorded for the current view.'],
  }
  for (const row of receipt.surfaces) {
    const { id, layout, first, second, copy } = row
    const labels = expected[row.locale]
    record(row.screens.length === 3, id + ': screenshot count')
    record(layout.width === row.width && layout.height === row.height && layout.root === 16 * row.scale, id + ': viewport/scale')
    record(layout.theme === row.theme && layout.lang === row.locale, id + ': locale/theme')
    record(layout.overflow <= 1 && layout.studyOverflow <= 1, id + ': horizontal overflow')
    record(layout.timing === 'idle' && layout.snapshot === 'complete', id + ': idle and explicit snapshot')
    record(layout.statusRole === 'status' && layout.statusAtomic === 'true', id + ': status announcement')
    record(copy[0].label === labels[2] && copy[2].label === labels[3], id + ': title and feedback')
    record(copy[1].label.includes('3') && (copy[1].label.match(/20/g) ?? []).length === 2, id + ': timing note')
    // Raw line-box overshoot and actual ink/clipping are independent.
    record(row.bounds.length === 5 && row.bounds.every(data => data.text.trim() && data.lines), id + ': text ranges')
    safeText(row.geometry, record, id)
    for (const block of copy) record(block.contrast >= 4.5, id + ': text contrast ' + block.id)
    for (const [i, button] of [first, second].entries()) {
      const key = id + '/' + button.action
      controls.push({ key, width: button.width, height: button.height, contrast: button.contrast,
        focusContrast: button.focusContrast, insets: button.insets })
      record(button.tag === 'BUTTON' && button.label === labels[i] && !button.disabled, key + ': label')
      record(button.width >= 48 && button.height >= 48, key + ': hit area')
      record(button.focus && button.focusVisible && button.hit, key + ': tab order or hit testing')
      record(button.contrast >= 4.5 && button.edge >= 3, key + ': ink or edge contrast')
      record(button.outline > 0 && button.outlineStyle !== 'none' && button.focusContrast >= 3, key + ': outline')
      record(button.describedBy.includes('measure-status') && (!i || button.describedBy.includes('measure-note')), key + ': description')
      const [left,right,top,bottom] = button.insets
      const outline = button.outline + button.offset
      record(Math.min(left,right,top,bottom) >= outline, key + ': visible outline')
      for (const [index, mark] of button.marks.entries()) {
        const offset = -parseFloat(index ? mark.right : mark.left)
        record(mark.display !== 'none' && mark.visibility === 'visible' && mark.opacity > 0 &&
          !['normal','none'].includes(mark.content) && parseFloat(mark.width) > 0 && parseFloat(mark.height) > 0 &&
          mark.contrast >= 3 && offset > 0 && button.insets[index] >= offset,
        key + ': focus side mark ' + index)
      }
    }
  }
  return {
    checks, failures, controls, sourceIdentity: receipt.sourceIdentity, buildIdentity: receipt.buildIdentity,
    scope: 'Technical checks on captured controls; not independent design scoring, device profiling or a timed sample.',
  }
}
