import assert from 'node:assert/strict'
import { finishPaint } from './foundation-controls-visual.mjs'
import { safeText, textGeometry } from './foundation-controls-layout.mjs'
import { camera, readyToRead, settled, visual, world } from './foundation-motion-observe.mjs'

const vi = 'Bên vách núi, ánh sáng đổi nhẹ khi người lữ hành bước tới.'
const en = 'By the cliff, the light shifts as the traveler approaches.'

async function platform(page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', {
      nodeId: root.nodeId, selector: '[data-testid=motion-text],[data-testid=motion-keyword]',
    })
    const report = []
    for (const nodeId of nodeIds) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
      report.push(fonts.filter(f => f.glyphCount > 0))
    }
    return report
  } finally { await cdp.detach() }
}

function textRun(el) {
  const word = el.querySelector('[data-motion-word]')
  const path = word.querySelector('svg')
  const split = new Intl.Segmenter(el.closest('[lang]').lang, { granularity: 'grapheme' })
  const pieces = [...el.childNodes].map(n => n.textContent)
  const clusters = text => [...split.segment(text)].map(piece => piece.segment)
  const paragraph = el.getBoundingClientRect(), viewport = el.parentElement.getBoundingClientRect()
  const link = path.getBoundingClientRect(), shape = word.getBoundingClientRect()
  const range = document.createRange()
  range.selectNodeContents(word.firstChild)
  const textBounds = Array.from(range.getClientRects(), r => ({
    bottom: r.bottom - paragraph.top, left: r.left - paragraph.left, width: r.width, height: r.height,
  })).filter(rect => rect.width)
  return {
    pieces, full: clusters(el.textContent), individual: pieces.flatMap(clusters),
    oneTextNode: word.firstChild?.nodeType === Node.TEXT_NODE && word.childNodes.length === 2 &&
      word.lastChild === path, lang: el.closest('[lang]').lang,
    ariaHidden: !!el.closest('[aria-hidden=true]') || !!word.closest('[aria-hidden=true]'),
    decorative: path.getAttribute('aria-hidden') === 'true' && path.tabIndex < 0 && !path.querySelector('title'),
    width: paragraph.width, height: paragraph.height, frame: el.parentElement.dataset.variant,
    frameWidth: viewport.width, screen: [innerWidth, innerHeight], left: viewport.left, right: viewport.right,
    rootPx: parseFloat(getComputedStyle(document.documentElement).fontSize), px: parseFloat(getComputedStyle(el).fontSize),
    family: getComputedStyle(word).fontFamily, weight: getComputedStyle(word).fontWeight,
    overflow: Math.max(el.scrollWidth - el.clientWidth, document.documentElement.scrollWidth - innerWidth),
    textBounds, pathWidth: link.width, wordWidth: shape.width,
    pathBottom: link.bottom - paragraph.top, pathTop: link.top - paragraph.top,
  }
}

async function read(c, name) {
  const { page, proof, record } = c
  const text = page.getByTestId('motion-text')
  await text.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await finishPaint(page)
  const item = { name, text: await text.evaluate(textRun), visual: await visual(page),
    tree: await text.ariaSnapshot(), geometry: await text.evaluateAll(textGeometry), platform: await platform(page) }
  proof.readings.push(item)
  const t = item.text, line = t.lang === 'vi' ? vi : en
  assert.equal(item.visual.text, line)
  assert.deepEqual(t.full, t.individual, 'No grapheme split by markup')
  assert.ok(t.oneTextNode && !t.ariaHidden && t.decorative)
  assert.equal(t.pieces.join(''), line)
  assert.equal(t.pieces[1], t.lang === 'vi' ? 'ánh sáng' : 'light')
  assert.equal(t.textBounds.length, 1, 'The accented keyword stays on one line')
  assert.ok(t.pathWidth > 0 && Math.abs(t.wordWidth - t.pathWidth) <= 1)
  assert.ok(t.overflow <= 1 && t.left >= -1 && t.right <= t.screen[0] + 1)
  // Static accessible text may have different run boundaries than visual
  // inline boxes. Require all words once, ordered, without any SVG names.
  const tree = item.tree.split('\n').map(s => s.replace(/^\s*-\s*(paragraph|text|generic):?\s*/, '')
    .replace(/^['"]|['"]$/g, '')).join(' ').replace(/\s+/g, ' ').trim()
  assert.equal(tree, line, 'Single accessible sentence')
  assert.equal(item.platform.length, 2)
  const family = name.startsWith('crimson') ? 'CrimsonText-SemiBold' : 'Spectral-SemiBold'
  for (const fonts of item.platform) assert.ok(fonts.length && fonts.every(f => f.isCustomFont && f.postScriptName === family),
    'Local font on actual keyword and surrounding words: ' + JSON.stringify(item.platform))
  safeText(item.geometry, record, name)
  settled(item.visual)
  assert.equal(item.visual.run, proof.initial.run, 'No reveal on text resize or specimen choice')
}

export async function glyphs(c) {
  const { page, proof, shot, targets } = c
  proof.readings = []
  await readyToRead(page, proof)
  for (const [font, frame] of [['spectral','plain'], ['crimson','book'], ['spectral','panel']]) {
    await page.locator('input[name=motion-font][value=' + font + ']').check()
    await page.locator('input[name=motion-frame][value=' + frame + ']').check()
    await read(c, font + '-' + frame)
    assert.equal(proof.readings.at(-1).text.frame, frame)
    await shot(font + '-' + frame)
  }
  await page.setViewportSize({ width: 320, height: 800 })
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await read(c, 'spectral-double')
  assert.equal(proof.readings.at(-1).text.rootPx, 32)
  assert.equal(proof.readings.at(-1).text.px, 36)
  await targets('double', '#motion-specimen')
  await shot('double')
  camera(proof.origin, await world(page))
}
