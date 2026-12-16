import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { appRoot, sourceRoot } from './foundation-manifest.mjs'

const sheetCSS = `
  * { box-sizing: border-box }
  body, figure, h1, h2, p { margin: 0 }
  body { background: #ece7dc; color: #262823; font: 24px/1.34 Spectral, Georgia, serif }
  main { padding: 42px 58px 40px }
  header { display: flex; align-items: baseline; justify-content: space-between; gap: 16px }
  strong, small { font: 600 19px/1.32 'Segoe UI', sans-serif; letter-spacing: .025em }
  small { font-size: 18px; font-weight: 400; color: #51534a }
  main > header { border-top: 2px solid #696550; padding-top: 18px; white-space: pre }
  main > header strong, aside strong { color: #805131; letter-spacing: .08em }
  h1 { font-size: 51px; font-weight: 600; margin-top: 12px; line-height: 1.14 }
  .issue { margin: 6px 0 26px; max-width: 1560px }
  section { display: grid; gap: 24px 32px; grid-template-columns: repeat(2, minmax(0,1fr)) }
  figure { display: flex; flex-direction: column; gap: 10px; min-width: 0 }
  img { width: 100%; display: block; object-fit: contain; background: #1e211f }
  .landscape img { height: auto }
  .landscape .original, .landscape .wide { align-self: center }
  .pair img { aspect-ratio: 16/9 }
  .landscape aside { align-self: center; margin: 0 16px 0 24px; display: grid; gap: 26px }
  aside p { margin-top: 5px }
  aside .quiet { font-size: 22px; color: #4f524a }
  .portrait .original { grid-row: 1/3 }
  .portrait .original img { height: 0; flex: 1; min-height: 0 }
  .portrait .side img, .portrait .wide img { aspect-ratio: 16/9 }
  .portrait aside { grid-column: 1/-1; display: grid; grid-template-columns: repeat(2,1fr); gap: 32px }
  .detail { border-top: 1px solid #938e7d; margin-top: 26px; padding-top: 16px; margin-bottom: 18px }
  h2 { font-size: 33px; line-height: 1.25; font-weight: 600 }
  footer { margin-top: 30px; padding-top: 16px; border-top: 1px solid #938e7d }
  footer strong, footer small { font-size: 16px }
  .overview { grid-template-columns: repeat(3,minmax(0,1fr)); row-gap: 32px }
  .overview img { aspect-ratio: 16/9; background: #dcd6c9 }
  .overview strong { margin-top: auto }
`

function drawSheet({dossier, original, metadata, order}) {
  document.body.replaceChildren()
  const el = (parent, tag, className, text) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text) node.textContent = text
    parent.append(node)
    return node
  }
  const heading = (target, label, detail) => {
    const row = el(target, 'header')
    el(row, 'strong', null, label)
    el(row, 'small', null, detail)
  }
  const figure = (section, key, label) => {
    const frame = el(section, 'figure', key)
    const data = key === 'original' ? original : metadata.images[key]
    heading(frame, label, `${data.width} × ${data.height}`)
    const img = el(frame, 'img')
    img.alt = label
    img.src = data.path
  }
  const main = el(document.body, 'main')
  heading(main, `SỔ ĐỐI CHIẾU   /   ${dossier.sceneId}`, `ĐỀ XUẤT CHƯA DUYỆT    ·    ${String(order + 1).padStart(2, '0')} / 09`)
  el(main, 'h1', null, dossier.views.find(view => view.kind === 'overall').label)
  el(main, 'p', 'issue', dossier.reviewIssues[0].comment)
  const portrait = original.width < original.height
  const section = el(main, 'section', portrait ? 'portrait' : 'landscape')
  const aspect = original.width / original.height
  const { wide, side } = metadata.images
  // Balance the actual shapes instead of letterboxing a 4:1 source into a 16:9 slot.
  const weight = portrait
    ? aspect * (wide.height / wide.width + side.height / side.width + .06)
    : Math.min(1.65, Math.max(.85, aspect * wide.height / wide.width))
  section.style.gridTemplateColumns = `${weight}fr 1fr`
  figure(section, 'original', 'Ảnh gốc')
  figure(section, 'wide', 'Đề xuất khung ngang')
  figure(section, 'side', 'Đề xuất mặt khuất')
  const notes = el(section, 'aside')
  for (const kind of ['wide', 'side']) {
    const item = dossier.extensionProposals.find(p => p.kind === kind)
    const note = el(notes, 'div')
    el(note, 'strong', null, kind === 'wide' ? 'MỞ RỘNG' : 'ĐỔI GÓC')
    el(note, 'p', null, item.description)
    el(note, 'p', 'quiet', item.visibility)
  }
  const detail = dossier.extensionProposals.find(p => p.kind === 'feature')
  const block = el(main, 'div', 'detail')
  el(block, 'h2', null, dossier.views.find(view => view.kind === 'addition').label)
  el(block, 'p', null, `${detail.description} ${detail.visibility}`)
  const pair = el(main, 'section', 'pair')
  figure(pair, 'addition-off', 'Không có chi tiết')
  figure(pair, 'addition-on', 'Có chi tiết')
  const footer = el(main, 'footer')
  heading(footer, `${metadata.tool}   /   Ảnh đề xuất tĩnh · Video tương tác chờ giai đoạn 2`, `${original.filename}   /   SHA-256 ${original.sha256.slice(0, 16)}…`)
}

function drawOverview(items) {
  document.body.replaceChildren()
  const main = document.createElement('main')
  document.body.append(main)
  const heading = document.createElement('h1')
  heading.textContent = 'Chín cảnh, một hành trình'
  const intro = document.createElement('p')
  intro.className = 'issue'
  intro.textContent = 'Đề xuất khung ngang theo thứ tự tham quan. A01 là chuẩn đối chiếu màu, ánh sáng và chất liệu. Chưa duyệt.'
  const grid = document.createElement('section')
  grid.className = 'overview'
  main.append(heading, intro, grid)
  for (const item of items) {
    const figure = document.createElement('figure')
    const label = document.createElement('strong')
    label.textContent = `${item.sceneId}   /   ${item.label}`
    const image = document.createElement('img')
    image.alt = item.label
    image.src = item.path
    figure.append(label, image)
    grid.append(figure)
  }
}

async function settleSheet() {
  await Promise.all([...document.images].map(image => image.decode()))
  await document.fonts.ready
  if (!document.fonts.check('600 24px Spectral', 'Đề xuất')) throw new Error('Spectral not ready')
  if ([...document.images].some(image => image.width < 320 || image.height < 120)) throw new Error('Empty comparison pane')
  if (document.documentElement.scrollWidth > innerWidth) throw new Error('Sheet width overflow')
  return Array.from(document.images, image => ({ width: image.naturalWidth, height: image.naturalHeight }))
}

export async function createSheetPage(page, url) {
  const sheet = await page.context().browser().newPage()
  await sheet.setViewportSize({ width: 1856, height: 1200 })
  const fonts = await fs.readFile(path.join(appRoot, 'src/foundation/styles/spectral.css'), 'utf8')
  // Isolate the proof page: no app JS or Vite client. Read originals from verified bytes, never a planning URL.
  const endpoint = new URL('/__proof__/sheet', url).href
  await sheet.route(endpoint, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><html lang="vi"><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: 'self'; font-src 'self'; style-src 'unsafe-inline'">
      <style>${fonts}\n${sheetCSS}</style><title>Đối chiếu đề xuất</title><body></body></html>`,
  }))
  await sheet.goto(endpoint)
  return sheet
}

export async function saveSheet(sheet, evidence, dossier, original, metadata, order) {
  const bytes = await fs.readFile(path.join(sourceRoot, original.filename))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), original.sha256)
  await sheet.evaluate(drawSheet, {
    dossier, original: { ...original, path: 'data:image/jpeg;base64,' + bytes.toString('base64') }, metadata, order,
  })
  const dimensions = await sheet.evaluate(settleSheet)
  assert.equal(dimensions.length, 5)
  assert.deepEqual(dimensions[0], { width: original.width, height: original.height })
  const file = `${dossier.sceneId}-comparison.jpg`
  await sheet.screenshot({ path: path.join(evidence, file), fullPage: true, quality: 94 })
  return file
}

export async function saveOverview(sheet, evidence, records) {
  await sheet.evaluate(drawOverview, records.map(item => ({
    sceneId: item.sceneId, label: item.views.find(view => view.kind === 'overall').label, path: item.images.wide.path,
  })))
  assert.equal((await sheet.evaluate(settleSheet)).length, 9)
  const file = 'landscape-comparison.jpg'
  await sheet.screenshot({ path: path.join(evidence, file), fullPage: true, quality: 94 })
  return file
}
