import assert from 'node:assert/strict'
import { settleLayout } from './foundation-settings-proof.mjs'
import { finishPaint } from './foundation-controls-visual.mjs'
import { finishLegacyResources } from './foundation-design-transport.mjs'

const palettes = {
  light: ['#f4ead8', '#e6d8bd', '#7a4c1f', '#25221c', '#5c5142', '#77664f'],
  dark: ['#24211d', '#342d25', '#e4bb77', '#f2e7d4', '#c4b49d', '#9d896c'],
}

function tokenSample() {
  const main = document.querySelector('main.foundationRoot')
  const style = getComputedStyle(main)
  const read = name => style.getPropertyValue('--' + name).trim().toLowerCase()
  const colors = ['paper','quiet','accent','ink','muted','stroke'].map(read)
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const names = ['label','body','heading','display']
  const type = names.map(name => read('type-' + name))
  const leading = names.map(name => Number(read('line-' + name)))
  const probe = document.createElement('div')
  probe.style.cssText = 'position:absolute;visibility:hidden;padding:0;border:none;height:0;inset:0 auto auto 0'
  main.append(probe)
  const width = key => {
    probe.style.width = 'var(--' + key + ')'
    return parseFloat(getComputedStyle(probe).width)
  }
  const distances = ['xs','sm','md','lg','xl','2xl','3xl'].map(key => width('space-' + key))
  const touch = width('touch')
  const readingMax = width('measure')
  probe.remove()
  return {
    theme: main.dataset.theme, lang: main.lang, root, colors, type, leading, distances, touch, readingMax, measure: read('measure'),
    background: style.backgroundColor, color: style.color, font: style.fontFamily,
    weights: [read('weight-regular'), read('weight-strong')].map(Number),
    margin: parseFloat(style.paddingInlineStart), outer: getComputedStyle(document.body).getPropertyValue('--type-display'),
    width: innerWidth, height: innerHeight,
  }
}

export async function theme(control, id, expected) {
  const { proof, page, record } = control
  await finishPaint(page)
  const sample = proof.tokens[id] = await page.evaluate(tokenSample)
  assert.equal(sample.theme, expected)
  assert.deepEqual(sample.colors, palettes[expected])
  assert.deepEqual(sample.distances, [4, 8, 16, 24, 32, 48, 64])
  assert.equal(sample.touch, 48)
  assert.ok(sample.measure === '62ch' && sample.readingMax > 0)
  assert.ok(sample.type.every(value => value.endsWith('rem')))
  assert.deepEqual(sample.type.map(v => parseFloat(v) * 16), [14, 18, 28, 56])
  assert.deepEqual(sample.leading, [1.45, 1.6, 1.25, 1.2])
  assert.deepEqual(sample.weights, [400, 600])
  assert.equal(sample.outer, '')
  const rgb = hex => 'rgb(' + hex.slice(1).match(/../g).map(x => parseInt(x, 16)).join(', ') + ')'
  record(sample.background === rgb(sample.colors[0]), id + ': dominant fill ' + sample.background)
  record(sample.color === rgb(sample.colors[3]), id + ': main ink ' + sample.color)
  record(sample.font.replace(/['"]/g, '').startsWith('Spectral'), id + ': preview font')
  if (sample.width === 1280) record(sample.margin === 32, id + ': wide margin ' + sample.margin)
  if (sample.width === 320) record(sample.margin === 16, id + ': narrow padding ' + sample.margin)
  return sample
}

export async function openSpecimens({ page, targets }) {
  const details = page.locator('details#study-specimens')
  await details.locator(':scope > summary').press('Enter')
  await page.getByTestId('type-comparison').waitFor()
  assert.ok(await details.evaluate(el => el.open))
  await settleLayout(page)
  await targets('specimen', '#study-specimens')
}

// A font line box is not a clip. Keep its raw excess and test each Range
// against actual clipping ancestors. Use TextMetrics to distinguish ink
// from ascent/descent space at a padding or sibling edge.
export function textGeometry(nodes) {
  const canvas = document.createElement('canvas').getContext('2d')
  const graphemes = new Intl.Segmenter('vi', { granularity: 'grapheme' })
  const range = document.createRange()
  const key = el => el.id || el.classList[0] || el.tagName
  const extent = (el, padding) => {
    const r = el.getBoundingClientRect(), css = getComputedStyle(el)
    const left = r.left + el.clientLeft, top = r.top + el.clientTop
    const inset = side => padding ? parseFloat(css['padding' + side]) : 0
    return { left: left + inset('Left'), top: top + inset('Top'),
      right: left + el.clientWidth - inset('Right'), bottom: top + el.clientHeight - inset('Bottom') }
  }
  const xExcess = (a, b) => Math.max(0, b.left - a.left, a.right - b.right)
  const yExcess = (a, b) => Math.max(0, b.top - a.top, a.bottom - b.bottom)
  const overlap = (a, b) => Math.max(0, Math.min(
    Math.min(a.right, b.right) - Math.max(a.left, b.left),
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)))
  return nodes.map(node => {
    const owner = node.parentElement
    const content = extent(owner, true)
    const peers = [...owner.children].filter(el => el !== node && el.checkVisibility())
      .map(el => ({ name: key(el), rect: el.getBoundingClientRect(), overlap: 0 }))
    const clips = []
    for (let el = node; el; el = el.parentElement) {
      const s = getComputedStyle(el)
      const paint = /paint|strict|content/.test(s.contain)
      const clip = axis => paint || (axis !== 'visible' &&
        (el !== document.documentElement || !['auto', 'scroll'].includes(axis)))
      const x = clip(s.overflowX), y = clip(s.overflowY)
      if (x || y || s.clipPath !== 'none') clips.push({
        name: key(el), bounds: extent(el, false), x, y, path: s.clipPath, excess: 0,
      })
    }
    let inkPadding = 0, runs = 0, glyphs = 0
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const text = walker.currentNode
      if (!text.data.trim()) continue
      range.selectNodeContents(text)
      for (const rect of range.getClientRects()) {
        if (!rect.width || !rect.height) continue
        runs++
        for (const edge of clips) edge.excess = Math.max(edge.excess,
          edge.x ? xExcess(rect, edge.bounds) : 0, edge.y ? yExcess(rect, edge.bounds) : 0)
      }
      const style = getComputedStyle(text.parentElement)
      canvas.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ')
      for (const { index, segment } of graphemes.segment(text.data)) {
        if (!segment.trim()) continue
        range.setStart(text, index)
        range.setEnd(text, index + segment.length)
        const rect = range.getBoundingClientRect()
        if (!rect.width || !rect.height) continue
        const metrics = canvas.measureText(segment)
        const baseline = rect.top + (rect.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
        const ink = { left: rect.left - metrics.actualBoundingBoxLeft, right: rect.left + metrics.actualBoundingBoxRight,
          top: baseline - metrics.actualBoundingBoxAscent, bottom: baseline + metrics.actualBoundingBoxDescent }
        inkPadding = Math.max(inkPadding, xExcess(ink, content), yExcess(ink, content))
        for (const peer of peers) peer.overlap = Math.max(peer.overlap, overlap(ink, peer.rect))
        glyphs++
      }
    }
    return {
      role: node.tagName, frame: owner.dataset.variant || key(owner), runs, glyphs, inkPadding, clips,
      collisions: peers.map(({ name, overlap }) => ({ name, overlap })),
      height: node.clientHeight, scrollHeight: node.scrollHeight, overflowY: getComputedStyle(node).overflowY,
      rawX: node.scrollWidth - node.clientWidth, rawY: node.scrollHeight - node.clientHeight,
    }
  })
}

export function safeText(samples, record, id) {
  for (const item of samples) {
    const name = id + '/' + item.frame + '/' + item.role
    record(item.rawX <= 1 && item.runs > 0 && item.glyphs > 0, name + ': empty or wide text')
    record((item.rawY <= 1 || item.overflowY === 'visible') &&
      item.clips.every(clip => clip.excess <= 1 && clip.path === 'none'),
      name + ': a Range may be clipped: ' + JSON.stringify(item.clips))
    record(item.inkPadding <= 1 && item.collisions.every(peer => peer.overlap <= 1),
      name + ': ink at padding or sibling edge ' + JSON.stringify(item))
  }
}

function readFrames() {
  const blocks = [...document.querySelectorAll('[data-testid=reading-frames] .readingFrame')]
  return blocks.map(block => {
    const css = getComputedStyle(block)
    const rect = block.getBoundingClientRect()
    const lines = [...block.querySelectorAll(':scope > p, :scope > h2, :scope > h3')].map(node => {
      const s = getComputedStyle(node)
      const ruler = document.createElement('span')
      ruler.style.cssText = 'position:absolute;visibility:hidden;width:62ch;display:block;padding:0;border:0;inset:0 auto auto 0'
      Object.assign(ruler.style, {
        fontFamily: s.fontFamily, fontSize: s.fontSize, fontWeight: s.fontWeight,
        fontStretch: s.fontStretch, fontVariantNumeric: s.fontVariantNumeric,
      })
      node.append(ruler)
      const width62 = ruler.getBoundingClientRect().width
      ruler.remove()
      const range = document.createRange()
      range.selectNodeContents(node)
      const textWidth = Math.max(0, ...Array.from(range.getClientRects(), r => r.width))
      return {
        role: node.tagName, body: node.matches('p:not(.studyNote)'), textWidth, width62, width: node.clientWidth - parseFloat(s.paddingInlineStart) - parseFloat(s.paddingInlineEnd),
        height: node.clientHeight, overflowX: node.scrollWidth - node.clientWidth, overflowY: node.scrollHeight - node.clientHeight,
        px: parseFloat(s.fontSize), leading: parseFloat(s.lineHeight), length: node.textContent.trim().length,
      }
    })
    return {
      variant: block.dataset.variant, width: rect.width, left: rect.left, right: rect.right, height: rect.height,
      padding: [css.paddingInlineStart, css.paddingInlineEnd, css.paddingBlockStart, css.paddingBlockEnd].map(Number.parseFloat),
      fill: css.backgroundColor, border: [css.borderInlineStartStyle, css.borderBottomStyle],
      maxWidth: parseFloat(css.maxWidth), overflow: block.scrollWidth - block.clientWidth, lines,
    }
  })
}

async function pictures(scope) {
  return scope.evaluate(async area => {
    const shots = []
    for (const frame of area.querySelectorAll('.imageFrame')) {
      const mat = frame.querySelector('.imageMat')
      const img = mat?.querySelector('img')
      const caption = frame.querySelector('figcaption')
      const info = {
        variant: frame.dataset.variant, aspect: mat ? getComputedStyle(mat).aspectRatio : null, present: !!img,
        lang: frame.lang, fallback: frame.querySelector('.imageFallback')?.dataset.state,
        fallbackText: frame.querySelector('.imageFallback')?.textContent.trim(),
        overflow: frame.scrollWidth - frame.clientWidth, caption: caption?.innerText.trim(),
        description: frame.innerText.trim().slice(0, 220),
      }
      if (img) {
        await img.decode()
        const box = mat.getBoundingClientRect(), content = img.getBoundingClientRect()
        const style = getComputedStyle(img)
        const iw = img.naturalWidth, ih = img.naturalHeight
        const factor = Math.min(content.width / iw, content.height / ih)
        const w = iw * factor, h = ih * factor
        Object.assign(info, {
          alt: img.alt, state: mat.dataset.state, busy: mat.getAttribute('aria-busy'),
          reserved: [Number(img.getAttribute('width')), Number(img.getAttribute('height'))],
          source: new URL(img.currentSrc).pathname, local: new URL(img.currentSrc).origin === location.origin,
          fit: style.objectFit, position: style.objectPosition, clip: style.clipPath, natural: [iw, ih],
          width: content.width, height: content.height, matWidth: box.width, matHeight: box.height,
          aspectDeviation: Math.abs(content.width * ih / iw - content.height),
          fits: content.left >= box.left - 1 && content.top >= box.top - 1 &&
            content.right <= box.right + 1 && content.bottom <= box.bottom + 1 && w <= box.width + 1 && h <= box.height + 1,
        })
      }
      shots.push(info)
    }
    return shots
  })
}

export async function frames(control, id, portrait = false) {
  const { page, shot, record, proof } = control
  const reading = page.getByTestId('reading-frames'), photos = page.getByTestId('picture-frames')
  await reading.scrollIntoViewIfNeeded()
  await settleLayout(page)
  const result = proof.frames[id] = { width: await page.evaluate(() => innerWidth), samples: await page.evaluate(readFrames) }
  assert.deepEqual(result.samples.map(r => r.variant).sort(), ['book','panel','plain'])
  result.text = await reading.locator('.readingFrame > :is(p,h2,h3)').evaluateAll(textGeometry)
  assert.equal(result.text.length, result.samples.reduce((n, frame) => n + frame.lines.length, 0))
  safeText(result.text, record, id)
  const measure = (await page.evaluate(tokenSample)).readingMax
  const finishes = result.samples.map(block => JSON.stringify([block.fill, block.border]))
  record(new Set(finishes).size === 3, id + ': reading variants should have three distinct treatments')
  for (const block of result.samples) {
    const key = id + '/' + block.variant
    const padding = block.variant === 'plain' ? 0 : result.width === 320 ? 16 : 24
    record(block.padding.every(v => v === padding), key + ': inset ' + block.padding + ', expected ' + padding)
    record(Math.abs(block.maxWidth - measure) <= 1 && block.width <= measure + 1, key + ': frame exceeds 62ch')
    record(block.lines.length > 0 && block.left >= -1 && block.right <= result.width + 1 && block.overflow <= 1,
      key + ': reading area outside viewport')
    for (const line of block.lines) {
      record(line.width > 0 && (!line.body || line.width <= line.width62 + 1) &&
        line.textWidth > 0 && line.textWidth <= line.width62 + 1 && line.overflowX <= 1,
        key + ': 62ch or text overflow ' + JSON.stringify(line))
      record(line.length > 0 && line.height > 0, key + ': empty reading line')
    }
  }
  // Compare with the existing project records, without opening their external links.
  result.sources = await reading.evaluate(node => {
    return ['vixie-mobile', 'booking-web'].map((key, i) => {
      const original = document.querySelector('.portfolioContent article#' + key)
      const frame = node.querySelector('[data-variant="' + (i ? 'panel' : 'book') + '"]')
      const link = frame.querySelector('a[href]')
      return { id: key, href: link?.getAttribute('href'), expected: original?.querySelector('a')?.getAttribute('href'),
        label: link?.innerText.trim(), heading: frame.querySelector('h3')?.textContent,
        title: original?.querySelector('h3')?.textContent,
        content: !!original && frame.querySelector('p[lang=en]')?.textContent === original.querySelector('p')?.textContent }
    })
  })
  for (const link of result.sources) {
    record(link.href && link.href === link.expected && link.label && link.heading === link.title && link.content,
      id + '/' + link.id + ': source record, text or link changed')
  }
  await shot(id + '-reading', reading)
  await photos.scrollIntoViewIfNeeded()
  await settleLayout(page)
  const images = result.pictures = await pictures(photos)
  assert.deepEqual(images.map(item => item.variant).sort(), ['portrait','project'])
  for (const item of images) {
    const key = id + '/' + item.variant
    record(item.overflow <= 1 && !!item.description, key + ': missing caption or overflow')
    if (item.variant === 'portrait' && !portrait) {
      const expected = item.lang === 'en' ? 'No portrait selected.' : 'Chưa chọn ảnh chân dung.'
      record(!item.present && item.fallback === 'missing' && item.fallbackText === expected, key + ': no portrait was supplied')
      continue
    }
    // These two are existing project images. The tall fixture is not a portrait.
    const vertical = item.variant === 'portrait'
    const file = vertical ? 'proj_mobile_3.jpg' : 'proj_web_3.png'
    const dimensions = vertical ? [1080, 2408] : [1429, 734]
    record(item.alt && item.caption && (!vertical || /not a portrait|không phải ảnh chân dung/.test(item.caption)),
      key + ': missing accessible description or example label')
    record(item.present && item.source.endsWith('/' + file) && item.natural.every((v, i) => v === dimensions[i]),
      key + ': unexpected project image: ' + item.source + ' ' + item.natural)
    record(item.state === 'ready' && item.busy === 'false' &&
      item.reserved.every((value, i) => value === dimensions[i]), key + ': wrong reserved aspect or busy state')
    record(item.present && item.local && item.natural[0] > 0 && item.natural[1] > 0 &&
      item.width > 0 && item.height > 0 && item.fits && item.clip === 'none' &&
      (item.fit === 'contain' || item.aspectDeviation < 1), key + ': artwork clipped or distorted')
  }
  await shot(id + '-pictures', photos)
}

export async function legacyScope(page, server, proof) {
  for (const route of ['/', '/contact']) {
    const response = await page.goto(server.url + route, { waitUntil: 'load', timeout: 240000 })
    assert.equal(response.status(), 200)
    await page.locator(route === '/' ? 'main' : '#email').first().waitFor()
    await settleLayout(page)
    // React can register image requests after DOMContentLoaded. Decode the
    // actual eager images; do not force deferred slides or follow links.
    const loaded = await page.evaluate(async () => {
      const eager = [...document.images].filter(image => image.loading !== 'lazy')
      await Promise.all([document.fonts.ready, ...eager.map(image => image.decode())])
      return {
        state: document.readyState, fonts: document.fonts.status,
        images: eager.map(image => ({ width: image.naturalWidth, height: image.naturalHeight, complete: image.complete })),
      }
    })
    proof.legacyLoads ??= {}
    proof.legacyLoads[route] = loaded
    assert.equal(loaded.state, 'complete')
    assert.equal(loaded.fonts, 'loaded')
    assert.ok(loaded.images.length && loaded.images.every(image => image.complete && image.width > 0 && image.height > 0))
    await finishLegacyResources(page)
    const result = await page.evaluate(() => ({
      marker: !!document.querySelector('.foundationRoot'),
      assets: performance.getEntriesByType('resource').map(r => new URL(r.name).pathname).filter(p =>
        p.includes('/foundation/fonts/') || p.includes('/src/foundation/styles/')),
      tokens: ['--space-3xl', '--type-display', '--line-label'].map(key =>
        getComputedStyle(document.querySelector('main') || document.body).getPropertyValue(key)),
      fonts: [...document.fonts].map(f => f.family).filter(f => /Spectral|Crimson Text/.test(f)),
    }))
    proof.frames[route] = result
    assert.deepEqual(result, { marker: false, assets: [], tokens: ['', '', ''], fonts: [] })
  }
}
