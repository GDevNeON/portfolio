import assert from 'node:assert/strict'
import { settleLayout } from './foundation-settings-proof.mjs'

// This inspector only lives in the Playwright document, never in the product.
// Read the very module loaded by Vite, not a second copy of GSAP. Do not
// touch the ticker, seek, slow, or install callbacks on application timelines.
async function observeMotion() {
  const original = performance.getEntriesByType('resource').map(e => new URL(e.name))
    .find(u => u.origin === location.origin && /\/gsap(?:\.js|\/index\.js)$/.test(u.pathname))
  const gsap = window.gsap ?? (original && (await import(original.href)).gsap)
  if (gsap?.version !== '3.15.0') throw Error('Expected live GSAP 3.15.0: ' + gsap?.version)
  const numbers = new WeakMap()
  let next = 0
  const serial = value => {
    if (!value) return null
    if (!numbers.has(value)) numbers.set(value, ++next)
    return numbers.get(value)
  }
  const get = id => document.querySelector('[data-testid="' + id + '"]')
  const button = name => document.querySelector('[data-action="' + name + '"]')
  const tick = () => new Promise(resolve => requestAnimationFrame(resolve))
  const time = () => ({ wall: performance.now(), clock: gsap.ticker.time, frame: gsap.ticker.frame })
  const timeline = id => gsap.globalTimeline.getChildren(true, false, true).filter(t => t.vars.id === 'foundation-' + id)
  const roots = () => gsap.globalTimeline.getChildren(false, true, true)
  const properties = el => {
    if (!el) return null
    return Object.fromEntries(['opacity', 'visibility', 'transform', 'scale', 'rotate', 'strokeDashoffset',
      'strokeDasharray', 'strokeOpacity', 'color'].map(k => [k, getComputedStyle(el)[k]]))
  }
  const rectangle = node => {
    const box = node.getBoundingClientRect()
    return { x: box.x, y: box.y, width: box.width, height: box.height }
  }
  function owners(id) {
    return timeline(id).map(t => {
      const children = t.getChildren(true, true, false)
      return {
        number: serial(t), context: serial(t._ctx), length: t.duration(), speed: t.timeScale(),
        repeat: t.repeat(), repeatDelay: t.repeatDelay(), paused: t.paused(), scroll: !!t.scrollTrigger,
        tweens: children.map(tween => ({
          start: tween.startTime(), duration: tween.duration(), scroll: !!tween.scrollTrigger,
          targets: tween.targets().map(node => ({
            node: serial(node), tag: node.tagName, linked: node.isConnected,
            name: node.matches?.('[data-motion-word]') ? 'word' : node.matches?.('[data-motion-stroke]') ? 'stroke'
              : node.matches?.('[data-motion-trail]') ? 'trail' : node.dataset?.testid,
          })),
        })),
      }
    })
  }
  function pool() {
    return {
      root: roots().map(t => ({ serial: serial(t), id: t.vars.id, paused: t.paused() })),
      reveal: owners('reveal'), loader: owners('loader'),
      canvas: document.querySelectorAll('.runtimeHost canvas').length,
    }
  }
  const transport = id => {
    const list = timeline(id)
    const t = list[0]
    return {
      owner: serial(t), count: list.length, roots: roots().length, stopped: t?.paused() ?? null,
      elapsed: t?.totalTime() ?? null, local: t?.time() ?? null, cycle: t?.iteration() ?? null,
    }
  }
  function scene() {
    const d = window.__foundation.diagnostics()
    const keys = ['mode', 'readingAnchor', 'paused', 'reducedMotion', 'hidden', 'cameraSeconds', 'cameraMatrix',
      'cameraProgress', 'cameraTargetProgress', 'cameraPose', 'worldLights', 'exposure', 'ambientSeconds',
      'frameCount', 'activeLoop', 'activeListeners', 'owners', 'resources', 'lifecycle']
    return Object.fromEntries(keys.map(key => [key, d[key]]))
  }
  const glyph = () => {
    const box = get('motion-specimen'), text = get('motion-text')
    const word = get('motion-keyword'), path = get('motion-path'), panel = get('motion-composition')
    if (!box || !text || !word || !path || !panel) throw Error('Missing motion composition')
    const style = getComputedStyle(word)
    const matrix = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform)
    const translation = style.translate === 'none' ? [] : style.translate.split(/\s+/).map(Number.parseFloat)
    const pos = rectangle(word), region = rectangle(panel), stroke = getComputedStyle(path)
    let visible = true, alpha = 1
    for (let node = word; node; node = node.parentElement) {
      const cs = getComputedStyle(node)
      if (cs.display === 'none' || cs.visibility !== 'visible') visible = false
      alpha *= Number(cs.opacity)
    }
    return {
      ...time(), ...transport('reveal'), run: Number(box.dataset.run), duration: Number(box.dataset.duration),
      state: box.dataset.state, lang: document.querySelector('main').lang, theme: document.querySelector('main').dataset.theme,
      text: text.textContent.trim(), word: word.textContent.trim(), alpha, visible,
      offset: parseFloat(stroke.strokeDashoffset), pathLength: path.getAttribute('pathLength'), pathData: path.getAttribute('d'),
      translate: style.translate, x: matrix.e + (translation[0] ?? 0), y: matrix.f + (translation[1] ?? 0), linear: [matrix.a, matrix.b, matrix.c, matrix.d],
      rotate: style.rotate, scale: style.scale, font: style.fontFamily, weight: style.fontWeight,
      region, box: { ...pos, x: pos.x - region.x, y: pos.y - region.y }, node: serial(word),
      fill: style.webkitTextFillColor, stroke: stroke.stroke, opacity: Number(stroke.strokeOpacity) * Number(stroke.opacity),
    }
  }
  const mark = () => {
    const svg = get('loading-path'), path = svg.querySelector('[data-motion-trail]')
    const s = properties(path), p = properties(svg)
    const d = window.__foundation.diagnostics()
    const bar = document.getElementById('loading-progress')
    return { ...time(), ...transport('loader'), state: svg.dataset.state, pathLength: path.getAttribute('pathLength'),
      hidden: svg.getAttribute('aria-hidden'), rotation: [p.rotate, s.rotate], transform: [p.transform, s.transform],
      offset: parseFloat(s.strokeDashoffset), dash: s.strokeDasharray, opacity: [p.opacity, s.opacity, s.strokeOpacity], ratio: bar?.value, label: get('loading-percent')?.innerText,
      phase: d.loading?.phase, basis: d.loading?.basis, loaded: d.loading?.loaded, total: d.loading?.total,
      percent: d.loading?.percent, generation: d.loading?.generation }
  }
  const visibility = hidden => {
    if (hidden) Object.defineProperties(document, {
      hidden: { configurable: true, value: true }, visibilityState: { configurable: true, value: 'hidden' },
    })
    else { delete document.hidden; delete document.visibilityState }
    document.dispatchEvent(new Event('visibilitychange'))
  }
  window.__motionAudit = { get, button, tick, time, pool, timeline, scene, glyph, mark, visibility }
  return { version: gsap.version, source: original?.pathname ?? 'window.gsap', clock: time() }
}

export async function observe(page, proof) {
  proof.live = await page.evaluate(observeMotion)
}

export const world = page => page.evaluate(() => window.__motionAudit.scene())
export const inventory = page => page.evaluate(() => window.__motionAudit.pool())
export const visual = page => page.evaluate(() => window.__motionAudit.glyph())
export const idle = async page => {
  await page.locator('[data-testid=motion-specimen][data-state=complete]').waitFor()
  await settleLayout(page)
}

export function camera(before, after) {
  assert.equal(before.cameraMatrix.length, 16)
  assert.ok(before.cameraProgress > 0, 'Nonzero scene angle')
  for (const field of ['cameraSeconds', 'cameraMatrix', 'cameraProgress', 'cameraTargetProgress',
    'cameraPose', 'worldLights', 'exposure']) assert.deepEqual(after[field], before[field], 'Motion may not own ' + field)
}

export function resting(pool) {
  assert.deepEqual(pool.root, [], 'No running, idle, or paused timeline left on the GSAP root')
  assert.deepEqual(pool.reveal, [])
  assert.deepEqual(pool.loader, [])
}

export function verifyOwner(pool, id, length) {
  const owners = pool[id]
  assert.equal(owners.length, 1, id + ': single timeline')
  const owner = owners[0]
  assert.ok(owner.context && !owner.scroll && owner.speed === 1)
  assert.deepEqual(pool.root.map(t => t.id), ['foundation-' + id])
  const names = id === 'loader' ? ['trail'] : ['stroke', 'word']
  const targets = owner.tweens.flatMap(t => t.targets)
  assert.deepEqual([...new Set(targets.map(t => t.name))].sort(), names, id + ': actual DOM targets only')
  assert.ok(targets.every(t => t.linked) && owner.tweens.every(t => !t.scroll))
  if (id === 'loader') {
    assert.equal(owner.repeat, -1)
    assert.ok(Math.abs(owner.length + owner.repeatDelay - 2.4) < .0001)
    assert.ok(owner.tweens.some(t => t.start === 0 && t.duration === 1.45))
  } else {
    assert.equal(owner.repeat, 0)
    assert.ok(Math.abs(owner.length * 1000 - (length + 80)) < .001)
    for (const name of names) {
      const tween = owner.tweens.filter(t => t.duration > 0 && t.targets.some(v => v.name === name))
      assert.equal(tween.length, 1, name)
      assert.ok(Math.abs(tween[0].start * 1000 - 80) < .001 && Math.abs(tween[0].duration * 1000 - length) < .001)
    }
  }
}

export function legible(sample, expected) {
  assert.ok(sample.visible && sample.alpha === 1 && sample.box.width > 0 && sample.box.height > 0)
  assert.equal(sample.text, expected.text)
  assert.equal(sample.word, expected.word)
  assert.ok(sample.text.includes(sample.word))
  assert.deepEqual(sample.linear, [1, 0, 0, 1])
  assert.ok(sample.rotate === 'none' && sample.scale === 'none' && sample.x === 0)
  assert.ok(sample.y >= -.001 && sample.y <= 3.001 && sample.offset >= -.001 && sample.offset <= 1.001,
    'No overshoot, missing or invalid SVG draw position')
  assert.equal(sample.pathLength, '1')
  assert.equal(sample.opacity, 1, 'Path uses a real draw, no opacity blink')
  assert.doesNotMatch(sample.fill, /^(transparent|rgba\(.*?, 0\))$/)
  assert.equal(sample.pathData, expected.pathData)
}

export function settled(sample) {
  assert.equal(sample.state, 'complete')
  assert.equal(sample.count, 0)
  assert.equal(sample.roots, 0)
  assert.ok(Math.abs(sample.y) < .001 && Math.abs(sample.offset) < .001)
  assert.equal(sample.alpha, 1)
}

export const summary = page => page.locator('#motion-specimen > summary')
export const action = (page, name) => page.locator('[data-action="' + name + '"]')

export async function readyToRead(page, proof) {
  await page.getByTestId('interactive-viewport').focus()
  await page.waitForFunction(() => window.__foundation.diagnostics().mode === 'explore')
  const angle = page.getByRole('slider', { name: /^(Góc nhìn|View)$/ })
  await angle.fill('0.34')
  await page.waitForFunction(() => Math.abs(window.__foundation.diagnostics().cameraProgress - .34) < .001)
  proof.origin = await world(page)
  await summary(page).press('Enter')
  await idle(page)
  await page.getByTestId('motion-composition').evaluate(n => n.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await settleLayout(page)
  proof.initial = await visual(page)
  settled(proof.initial)
  camera(proof.origin, await world(page))
}
