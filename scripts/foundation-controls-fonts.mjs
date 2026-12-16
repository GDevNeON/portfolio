import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { appRoot } from './foundation-paths.mjs'
import { settleLayout } from './foundation-settings-proof.mjs'

const families = { spectral: 'Spectral', crimson: 'Crimson Text' }
const roles = { label: [14, 1.45, 400], body: [18, 1.6, 400], heading: [28, 1.25, 600], display: [56, 1.2, 600] }
const sha = buffer => createHash('sha256').update(buffer).digest('hex')
const sample = '[data-testid="type-comparison"]'
const addresses = '/foundation/fonts/'

async function inventory() {
  const result = []
  for (const [name, folder] of [['spectral', 'spectral'], ['crimson', 'crimson-text']]) {
    const dir = path.join(appRoot, 'public', addresses, folder)
    const metadata = JSON.parse(await readFile(path.join(dir, 'sources.json'), 'utf8'))
    assert.equal(metadata.family, families[name])
    assert.equal(metadata.license, 'OFL-1.1')
    assert.equal(new URL(metadata.stylesheet).origin, 'https://fonts.googleapis.com')
    const disk = await readdir(dir, { withFileTypes: true })
    assert.ok(disk.every(entry => entry.isFile()))
    assert.deepEqual(disk.map(item => item.name).sort(), [...metadata.files.map(item => item.name), 'sources.json'].sort())
    assert.equal(metadata.files.length, 5)
    const expected = new Set(['400-latin','400-vietnamese','600-latin','600-vietnamese'])
    for (const item of metadata.files) {
      assert.equal(path.basename(item.name), item.name)
      const bytes = await readFile(path.join(dir, item.name))
      assert.equal(item.sha256, sha(bytes), item.name + ' manifest digest')
      assert.equal(item.bytes, bytes.length)
      if (item.name === 'OFL.txt') {
        assert.match(bytes.toString('utf8'), /SIL OPEN FONT LICENSE Version 1\.1/i)
        assert.ok(new URL(item.url).pathname.includes('/google/fonts/'))
      } else {
        assert.equal(new URL(item.url).origin, 'https://fonts.gstatic.com')
        assert.equal(bytes.toString('ascii', 0, 4), 'wOF2')
        const face = item.name.match(/-(400|600)-(latin|vietnamese)\.woff2$/)
        assert.ok(face && expected.delete(face.slice(1).join('-')), item.name)
      }
      result.push({ ...item, local: addresses + folder + '/' + item.name })
    }
    assert.equal(expected.size, 0)
  }
  return result
}

// Observe while text is present. A final snapshot alone cannot certify a
// weight no longer in use. Never invoke FontFace.load or FontFaceSet.load.
function faceSet() {
  return [...document.fonts].map(face => ({
    family: face.family.replace(/['"]/g, ''), weight: face.weight, style: face.style,
    display: face.display, range: face.unicodeRange, status: face.status,
  }))
}

function subset(face) {
  const covers = code => face.range.split(',').some(part => {
    const interval = /^U\+([a-f0-9]+)(?:-([a-f0-9]+))?$/i.exec(part.trim())
    if (!interval) return false
    const [, start, end = start] = interval
    return parseInt(start, 16) <= code && code <= parseInt(end, 16)
  })
  // Two code points in the actual name: B, ả. Require disjoint subsets.
  const latin = covers(0x42), vietnamese = covers(0x1ea3)
  return latin === vietnamese ? 'ambiguous' : latin ? 'latin' : 'vietnamese'
}

function activeFaces(proof) {
  const seen = new Map()
  for (const sample of proof.typography) {
    const { family, role, weight, source, faceSnapshot } = sample
    const faces = faceSnapshot.filter(face => face.family === family && face.weight === String(weight))
    const label = [family, role, weight, source].join(' ')
    assert.deepEqual(faces.map(subset).sort(), ['latin', 'vietnamese'], label + ': both live subsets')
    for (const face of faces) {
      assert.equal(face.status, 'loaded', label + ': ' + subset(face) + ' face while drawn')
      assert.equal(face.style, 'normal')
      assert.equal(face.display, 'swap')
      const key = [face.family, face.weight, face.range].join(':')
      if (!seen.has(key)) seen.set(key, { ...face, subset: subset(face), actual: [], probe: [] })
      seen.get(key)[source === 'actual' ? 'actual' : 'probe'].push(role)
    }
  }
  const observed = proof.activeFontFaces = [...seen.values()]
  assert.equal(observed.length, 8)
  for (const face of observed) {
    const actual = Number(face.weight) === 400 ? ['label', 'body'] : ['heading', 'display']
    const probe = Object.keys(roles).filter(role => !actual.includes(role))
    assert.deepEqual(face.actual, actual)
    assert.deepEqual(face.probe, probe)
  }
  const simultaneous = proof.allFacesLoadedAt = proof.typography.filter(({ faceSnapshot }) =>
    observed.every(target => faceSnapshot.some(face => face.status === 'loaded' && face.family === target.family &&
      face.weight === target.weight && face.range === target.range)),
  ).map(({ family, role, weight, source }) => ({ family, role, weight, source }))
  assert.ok(simultaneous.length > 0, 'At least one live snapshot must have all eight faces loaded together')
  return observed
}

// Begin before the first document request. Observe the application's actual
// responses without fetching a second copy or rewriting the font stylesheet.
export function watchFonts(page, origin, proof) {
  const pending = []
  page.on('response', response => {
    if (response.request().resourceType() !== 'font') return
    const { origin: host, pathname } = new URL(response.url())
    pending.push(response.body().then(data => ({
      path: pathname, local: host === origin, status: response.status(), bytes: data.length, sha256: sha(data),
    })).catch(error => ({ path: pathname, error: String(error) })))
  })
  return async () => {
    const files = proof.fontInventory = await inventory()
    const received = proof.fontResponses = await Promise.all(pending)
    const expected = files.filter(item => item.local.endsWith('.woff2'))
    for (const item of received) {
      const source = expected.find(x => x.local === item.path)
      assert.ok(item.local && source && source.sha256 === item.sha256 && item.status === 200,
        'Only genuine local font responses: ' + item.path)
    }
    assert.deepEqual([...new Set(received.map(f => f.path))].sort(), expected.map(f => f.local).sort())
    // Keep the final snapshot even when it differs from the live samples.
    const faces = proof.fontFaces = await page.evaluate(faceSet)
    const observed = activeFaces(proof)
    const shown = proof.finalSpecimens = await page.locator(sample + ' [data-font]').evaluateAll(nodes => nodes.map(el => ({
      role: el.dataset.role, weight: getComputedStyle(el.querySelector('p')).fontWeight,
      family: getComputedStyle(el.querySelector('p')).fontFamily.split(',')[0].replace(/['"]/g, '').trim(),
    })))
    assert.equal(shown.length, 2)
    for (const family of Object.values(families)) {
      const group = faces.filter(f => f.family === family)
      assert.equal(group.length, 4, family + ' regular/semibold × Latin/VI')
      for (const f of group) {
        assert.equal(f.style, 'normal')
        assert.equal(f.display, 'swap')
        assert.ok(observed.some(face => face.family === f.family && face.weight === f.weight && face.range === f.range))
        const inUse = shown.some(item => item.family === family && item.weight === f.weight)
        // The primary family also remains in use in the shell outside the sheet.
        if (inUse || family === families.spectral) assert.equal(f.status, 'loaded')
        else assert.ok(['loaded', 'unloaded'].includes(f.status), 'Inactive face: ' + f.status)
      }
      assert.deepEqual(group.map(f => f.weight).sort(), ['400','400','600','600'])
    }
  }
}

async function platform(cdp, selector) {
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
  return Promise.all(nodeIds.map(async nodeId => {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    return fonts.filter(f => f.glyphCount > 0)
  }))
}

async function inspectText(cdp, control, selector, family, role, weight, source) {
  const { page, proof, record } = control
  const [px, leading] = roles[role]
  const lines = await page.locator(selector).evaluateAll(rows => rows.map(node => {
    const css = getComputedStyle(node)
    return {
      lang: node.lang, value: node.innerText.trim(), percent: node.hasAttribute('data-percent'),
      family: css.fontFamily, weight: css.fontWeight, px: parseFloat(css.fontSize),
      lineHeight: parseFloat(css.lineHeight), synthesis: css.fontSynthesis,
      width: node.clientWidth, overflow: node.scrollWidth - node.clientWidth,
    }
  }))
  const actual = await platform(cdp, selector)
  const faceSnapshot = await page.evaluate(faceSet)
  assert.equal(actual.length, lines.length)
  assert.ok(lines.some(row => row.lang === 'vi' && /[\u1EA0-\u1EF9]/.test(row.value)))
  assert.ok(lines.some(row => row.lang === 'en' && /[A-Za-z]/.test(row.value)))
  assert.ok(lines.some(row => row.percent && /0%.*50%.*100%/.test(row.value)))
  assert.ok(lines.some(row => row.value.includes('Bùi Bảo Long') && row.value.includes('NeON')))
  for (const [index, row] of lines.entries()) {
    const key = [source, family, role, weight, index].join(' ')
    row.platform = actual[index]
    record(row.width > 0 && row.overflow <= 1, key + ': text clips')
    record(row.family.replace(/['"]/g, '').startsWith(family) && /Georgia,\s*serif/i.test(row.family), key + ': font stack')
    record(row.weight === String(weight) && row.synthesis === 'none', key + ': synthesis or incorrect weight')
    record(Math.abs(row.px - px) < .02 && Math.abs(row.lineHeight - px * leading) < .05, key + ': type metrics')
    record(row.platform.length > 0 && row.platform.every(f => f.isCustomFont && f.familyName.startsWith(family)),
      key + ': system glyph fallback ' + JSON.stringify(row.platform))
  }
  proof.typography.push({ family, role, weight, source, lines, faceSnapshot })
}

// Additional weight is isolated from the visible specimen. Keep each real
// paragraph, the original CSS and browser shaping; change only font weight.
// Remove each temporary comparison before interacting with the app again.
async function alternate(page, selector, weight) {
  await page.locator(selector).evaluate(async (node, weight) => {
    const box = node.getBoundingClientRect()
    const copy = node.cloneNode(true)
    copy.removeAttribute('id')
    copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'))
    copy.setAttribute('data-font-verification', '')
    copy.setAttribute('aria-hidden', 'true')
    copy.style.cssText += ';position:fixed;top:0;left:0;pointer-events:none;z-index:-1;width:' + box.width + 'px;'
    for (const line of copy.querySelectorAll('p')) line.style.fontWeight = String(weight)
    node.parentElement.append(copy)
    copy.getBoundingClientRect()
    await document.fonts.ready
  }, weight)
  await settleLayout(page)
}

export async function checkFonts(control, finish) {
  const { page, proof, shot, record } = control
  proof.typography = []
  proof.fontMethod = 'Real CDP platform glyphs paired with FontFaceSet snapshots at each displayed role and temporary opposite weight, before removal. The final idle snapshot is separate. No forced loading.'
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    const mainFonts = proof.headingFonts = (await platform(cdp, '#study-heading'))[0]
    assert.ok(mainFonts?.length && mainFonts.every(f => f.isCustomFont && f.familyName.startsWith('Spectral')))
    for (const [role, [, , weight]] of Object.entries(roles)) {
      const radio = page.locator('input[type=radio][name=type-role][value="' + role + '"]')
      await radio.check()
      await page.locator(sample + ' [data-role="' + role + '"]').first().waitFor()
      await settleLayout(page)
      for (const [key, family] of Object.entries(families)) {
        const selector = sample + ' [data-font="' + key + '"][data-role="' + role + '"]'
        assert.equal(await page.locator(selector).count(), 1)
        assert.equal(await page.locator(selector).getAttribute('data-weight'), String(weight))
        await inspectText(cdp, control, selector + ' p', family, role, weight, 'actual')
        const other = weight === 400 ? 600 : 400
        try {
          await alternate(page, selector, other)
          await inspectText(cdp, control, '[data-font-verification] p', family, role, other, 'weight-probe')
        } finally {
          await page.evaluate(() => document.querySelectorAll('[data-font-verification]').forEach(n => n.remove()))
        }
      }
      const pair = proof.typography.filter(item => item.source === 'actual' && item.role === role)
      assert.deepEqual(pair[0].lines.map(row => row.value), pair[1].lines.map(row => row.value))
      await shot('type-' + role, page.locator(sample))
    }
    for (const family of Object.values(families)) {
      const names = [400, 600].map(weight => new Set(proof.typography
        .filter(row => row.family === family && row.weight === weight)
        .flatMap(row => row.lines.flatMap(line => line.platform.map(face => face.postScriptName)))))
      record([...names[0]].every(name => name && !names[1].has(name)), family + ': indistinguishable PostScript faces')
    }
    await finish()
  } finally { await cdp.detach() }
}
