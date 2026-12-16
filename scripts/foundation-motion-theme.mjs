import assert from 'node:assert/strict'
import { choose, closeSettings, openSettings, radio } from './foundation-settings-proof.mjs'
import { finishPaint } from './foundation-controls-visual.mjs'
import { camera, readyToRead, settled, visual, world } from './foundation-motion-observe.mjs'
import { actual } from './foundation-motion-reveal.mjs'

// Measure the used colors of content and controls over their actual paper.
// A paired endpoint is not enough: interpolating two opposing ramps can
// produce an unreadable intermediate even with perfect final swatches.
export function installTheme() {
  const a = window.__motionAudit
  const parser = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const cache = new Map()
  const rgba = color => {
    if (!cache.has(color)) {
      parser.clearRect(0, 0, 1, 1)
      parser.fillStyle = color
      parser.fillRect(0, 0, 1, 1)
      cache.set(color, Array.from(parser.getImageData(0, 0, 1, 1).data))
    }
    return cache.get(color)
  }
  const over = ([r,g,b,alpha], bg) => [r,g,b].map((x, i) => (x * alpha + bg[i] * (255 - alpha)) / 255)
  const lum = c => c.reduce((sum, x, i) => {
    const v = x / 255
    return sum + [.2126,.7152,.0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  }, .05)
  const ratio = (c, b) => Math.max(lum(c), lum(b)) / Math.min(lum(c), lum(b))
  const hex = c => c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('')
  const root = document.querySelector('main')
  const elements = {
    paper: root, heading: document.getElementById('settings-heading'),
    note: document.getElementById('motion-status'), keyword: a.get('motion-keyword'), phrase: a.get('motion-text'),
    replay: a.button('replay-motion'), skip: a.button('skip-motion'), pause: a.button('pause'),
    themeLight: document.querySelector('input[name=theme][value=light]').closest('label'),
    themeDark: document.querySelector('input[name=theme][value=dark]').closest('label'),
  }
  for (const [name, node] of Object.entries(elements)) {
    for (const [i, child] of [...node.querySelectorAll(':scope > span:not([aria-hidden])')].entries()) {
      if (child.getClientRects().length && child.textContent.trim()) elements[name + '-span-' + i] = child
    }
  }
  function sample() {
    const surfaces = new Map()
    const behind = el => {
      if (!el) return [255,255,255]
      if (!surfaces.has(el)) {
        const s = getComputedStyle(el)
        const fill = rgba(s.backgroundColor)
        if (s.backgroundImage !== 'none') throw Error('Cannot infer paper contrast behind an image: ' + el.className)
        surfaces.set(el, fill[3] === 255 ? fill.slice(0,3) : over(fill, behind(el.parentElement)))
      }
      return surfaces.get(el)
    }
    const tones = {}
    for (const [id, el] of Object.entries(elements)) {
      const cs = getComputedStyle(el)
      const text = cs
      const bg = behind(el), ink = over(rgba(text.webkitTextFillColor || text.color), bg)
      const border = over(rgba(cs.borderTopColor), bg), adjacent = behind(el.parentElement)
      const focus = el.matches(':focus-visible') || (el.matches('label') && !!el.querySelector(':focus-visible'))
      tones[id] = {
        ink: hex(ink), paper: hex(bg), contrast: ratio(ink, bg),
        edge: cs.borderTopStyle === 'none' ? null : Math.max(ratio(border, adjacent), ratio(bg, adjacent)),
        focused: focus,
        outline: focus && cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0
          ? ratio(over(rgba(cs.outlineColor), adjacent), adjacent) : null,
      }
    }
    return {
      ...a.time(), theme: root.dataset.theme, tones,
      owner: a.glyph().owner, run: a.glyph().run, state: a.glyph().state,
      active: root.getAnimations().map(item => {
        const t = item.effect.getComputedTiming()
        return { name: item.transitionProperty, duration: t.duration, progress: t.progress,
          elapsed: item.currentTime, easing: item.effect.getKeyframes()[0]?.easing }
      }),
    }
  }
  a.armTheme = () => {
    const before = sample()
    a.theme = new Promise(resolve => {
      const trace = { before, frames: [] }
      let id, timeout
      const finish = error => {
        observer.disconnect()
        cancelAnimationFrame(id)
        clearTimeout(timeout)
        if (error) trace.error = String(error)
        resolve(trace)
      }
      const capture = () => {
        try {
          const frame = sample()
          trace.frames.push(frame)
          if (frame.wall - trace.frames[0].wall > 320) finish()
          else id = requestAnimationFrame(capture)
        } catch (error) { finish(error) }
      }
      const observer = new MutationObserver(() => {
        observer.disconnect()
        capture()
      })
      observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
      timeout = setTimeout(() => finish('No changed theme recorded'), 5000)
    })
  }
}

function analyze(trace, next, keyboard) {
  assert.ok(!trace.error, trace.error)
  const frames = [trace.before, ...trace.frames]
  const rows = frames.flatMap(frame => Object.entries(frame.tones).map(([key, t]) => ({
    time: frame.wall, key, ...t,
  })))
  const summary = trace.summary = {
    frames: frames.length,
    minimumText: rows.reduce((a, b) => a.contrast < b.contrast ? a : b),
    minimumEdge: rows.filter(t => t.edge !== null && ['replay','skip','themeLight','themeDark'].includes(t.key))
      .reduce((a, b) => a.edge < b.edge ? a : b),
    focus: rows.filter(t => t.focused && t.key.startsWith('theme')).map(t => t.outline),
    themes: [...new Set(frames.map(f => f.tones.paper.paper))],
  }
  const last = frames.at(-1)
  assert.notEqual(trace.before.theme, next)
  assert.equal(last.theme, next)
  assert.ok(frames.some(f => f.active.some(item => item.duration === 160 && item.name === 'background-color' &&
    item.elapsed > 0 && item.elapsed < 160)), 'Observe the actual mid-transition, not just endpoint colors')
  assert.ok(frames.every(f => f.run === trace.before.run), 'Theme must not restart the reveal')
  if (!keyboard) assert.ok(trace.before.owner && trace.frames[0].owner === trace.before.owner)
  assert.ok(summary.minimumText.contrast >= 4.5, 'Text contrast: ' + JSON.stringify(summary.minimumText))
  assert.ok(summary.minimumEdge.edge >= 3, 'Control edge contrast: ' + JSON.stringify(summary.minimumEdge))
  assert.ok(summary.focus.length > 1 && summary.focus.every(value => value >= 3), 'Focus contrast: ' + summary.focus.join(','))
  if (keyboard) assert.ok(frames.every(f => !f.owner && f.state === 'complete'), 'Choice at rest never restarts motion')
  assert.deepEqual(summary.themes, next === 'dark' ? ['f4ead8','24211d'] : ['24211d','f4ead8'])
  for (const f of frames) {
    const { paper, heading, phrase, keyword, note } = f.tones
    assert.equal(paper.paper, heading.paper, 'Dialog and page switch in sync')
    assert.equal(paper.paper, phrase.paper, 'Preview and page switch in sync')
    assert.equal(phrase.paper, keyword.paper, 'No flash under keyword')
    assert.equal(note.paper, heading.paper)
    assert.equal(paper.ink, heading.ink)
  }
}

export async function themeMotion(c) {
  const { page, proof, shot, measure } = c
  proof.runs = []
  await readyToRead(page, proof)
  await page.evaluate(installTheme)
  const run = await actual(c, 480, 'theme')
  const first = proof.lightToDark = await page.evaluate(() => window.__motionAudit.theme)
  assert.equal(run.end.theme, 'dark')
  await shot('dark')
  await openSettings(page, 'motion-settings')
  await finishPaint(page)
  const input = radio(page, 'theme', 'light')
  await input.focus()
  await page.evaluate(() => window.__motionAudit.armTheme())
  await choose(page, 'theme', 'light')
  const second = proof.darkToLight = await page.evaluate(() => window.__motionAudit.theme)
  await measure('switch', input, { focus: true, border: true })
  await shot('light')
  const firstRest = proof.firstRest = await visual(page)
  settled(firstRest)
  assert.equal(firstRest.run, run.end.run)
  await radio(page, 'theme', 'dark').focus()
  await page.evaluate(() => window.__motionAudit.armTheme())
  await choose(page, 'theme', 'dark')
  const third = proof.lightToDarkRest = await page.evaluate(() => window.__motionAudit.theme)
  await measure('switch-dark', radio(page, 'theme', 'dark'), { focus: true, border: true })
  await closeSettings(page, 'motion-settings')
  const reverse = await actual(c, 480, 'theme')
  const fourth = proof.darkToLightMoving = await page.evaluate(() => window.__motionAudit.theme)
  assert.equal(reverse.before.run, run.end.run)
  assert.equal(reverse.before.theme, 'dark')
  assert.equal(reverse.end.theme, 'light')
  const end = proof.after = await visual(page)
  settled(end)
  assert.equal(end.run, reverse.end.run)
  camera(proof.origin, await world(page))
  // Preserve per-direction diagnostics even if the first contrast check fails.
  const failures = []
  for (const [trace, next, keyboard] of [
    [first, 'dark', false], [second, 'light', true], [third, 'dark', true], [fourth, 'light', false],
  ]) {
    try { analyze(trace, next, keyboard) }
    catch (error) {
      trace.failure = error.message
      failures.push(next + (keyboard ? ' at rest: ' : ' during reveal: ') + error.message)
    }
  }
  assert.equal(failures.length, 0, failures.join('; '))
}
