import assert from 'node:assert/strict'
import { closeSettings, focused, openSettings, settleLayout } from './foundation-settings-proof.mjs'
import { finishPaint, sampleControl } from './foundation-controls-visual.mjs'
import { action, camera, idle, inventory, resting, settled, summary, visual, world } from './foundation-motion-observe.mjs'

function armPanel({ id, reduced }) {
  const a = window.__motionAudit
  const registry = id === 'registry'
  const detail = registry ? document.querySelector('.artRegistry details[data-scene-id="A01"]') : null
  const edge = registry ? detail.querySelector('.sceneTitle svg') : a.get(id + '-panel-edge')
  const trigger = detail ?? (id === 'menu' ? a.button('toggle-menu') : document.getElementById('motion-specimen'))
  function transition(element, property) {
    const style = getComputedStyle(element)
    const props = style.transitionProperty.split(',').map(s => s.trim())
    const index = Math.max(props.lastIndexOf(property), props.lastIndexOf('all'))
    const select = css => {
      const list = css.match(/[^,(]+(?:\([^)]*\))?/g)
      return list[index % list.length].trim()
    }
    const millis = value => parseFloat(value) * (value.endsWith('ms') ? 1 : 1000)
    return { property, properties: props, duration: index < 0 ? 0 : millis(select(style.transitionDuration)),
      delay: index < 0 ? 0 : millis(select(style.transitionDelay)),
      timing: index < 0 ? null : select(style.transitionTimingFunction), value: style.getPropertyValue(property) }
  }
  const open = () => id === 'menu' ? trigger.getAttribute('aria-expanded') === 'true' : trigger.open
  const watch = () => {
    const style = getComputedStyle(edge)
    return {
      ...a.time(), open: open(), duration: style.transitionDuration, property: style.transitionProperty,
      ...(registry ? { arrow: transition(edge, 'transform'), host: transition(a.get('interactive-viewport'), 'opacity') } : {}),
      matrix: style.transform, translate: style.translate, scale: style.scale, visibility: style.visibility,
      effects: edge.getAnimations().map(effect => {
        const data = effect.effect.getComputedTiming()
        return { property: effect.transitionProperty, duration: data.duration, progress: data.progress, current: effect.currentTime }
      }),
    }
  }
  const start = watch()
  const row = { start, frames: [], events: [] }
  const events = ['transitionrun', 'transitionstart', 'transitioncancel', 'transitionend']
  const listen = e => {
    if (e.target === edge) row.events.push({ ...a.time(), name: e.type, property: e.propertyName, elapsed: e.elapsedTime })
  }
  for (const name of events) edge.addEventListener(name, listen)
  a.panel = new Promise(resolve => {
    let next, timer
    const end = error => {
      cancelAnimationFrame(next)
      clearTimeout(timer)
      changed.disconnect()
      for (const name of events) edge.removeEventListener(name, listen)
      if (error) row.error = error
      row.finish = watch()
      resolve(row)
    }
    const capture = () => {
      row.frames.push(watch())
      if (performance.now() - row.frames[0].wall > (reduced ? 100 : 310)) end()
      else next = requestAnimationFrame(capture)
    }
    const changed = new MutationObserver(() => {
      if (open() === start.open) return
      changed.disconnect()
      capture()
    })
    changed.observe(trigger, { attributes: true, attributeFilter: ['open','aria-expanded'] })
    timer = setTimeout(() => end('Disclosure did not toggle'), 10000)
  })
}

async function panel(c, id, open, reduced = false) {
  const { page, proof } = c
  const trigger = id === 'menu' ? action(page, 'toggle-menu') : summary(page)
  await finishPaint(page)
  await page.evaluate(armPanel, { id, reduced })
  if (id === 'menu' && !open) await page.keyboard.press('Escape')
  else if (c.options.touch) await trigger.tap()
  else await trigger.press('Enter')
  const run = await page.evaluate(() => window.__motionAudit.panel)
  proof.panels.push({ id, open, reduced, ...run })
  assert.ok(!run.error, run.error)
  assert.equal(run.start.open, !open)
  assert.equal(run.finish.open, open)
  const motion = run.events.filter(e => e.property === 'transform')
  const transforms = new Set(run.frames.map(frame => frame.matrix))
  if (reduced) {
    assert.ok(run.frames.every(f => !parseFloat(f.duration) && !f.effects.length))
    assert.equal(motion.length, 0)
    assert.equal(transforms.size, 1)
  } else {
    assert.ok(run.frames.some(f => f.effects.some(t => t.property === 'transform' && t.duration === 160)))
    const complete = motion.filter(e => e.name === 'transitionend')
    assert.equal(complete.length, 1)
    assert.equal(complete[0].elapsed, .16)
    assert.ok(!motion.some(e => e.name === 'transitioncancel'))
    assert.notEqual(run.start.matrix, run.finish.matrix)
    assert.ok(transforms.size > 1, 'Panel has a visible transform transition')
  }
  if (!open && !c.options.touch) assert.ok(await focused(trigger))
}

// Exercise the real disclosure. Inspect the live viewport's opacity policy
// without synthesizing context loss or applying styles to the host.
async function registryTurns(c, mode) {
  const { page, proof } = c
  const still = mode !== 'normal'
  const scene = await world(page)
  assert.equal(scene.paused, mode === 'paused')
  assert.equal(scene.reducedMotion, mode === 'reduced')
  const title = page.locator('.artRegistry details[data-scene-id="A01"] > .sceneTitle')
  await title.focus()
  await title.scrollIntoViewIfNeeded()
  await finishPaint(page)
  for (const open of [true, false]) {
    await page.evaluate(armPanel, { id: 'registry', reduced: still })
    await title.press(open ? 'Enter' : 'Escape')
    const run = await page.evaluate(() => window.__motionAudit.panel)
    proof.registryTurns.push({ mode, open, ...run })
    assert.ok(!run.error, run.error)
    assert.equal(run.start.open, !open)
    assert.equal(run.finish.open, open)
    assert.ok(await focused(title))
    assert.notEqual(run.start.matrix, run.finish.matrix)
    const samples = [run.start, ...run.frames, run.finish]
    for (const sample of samples) {
      for (const style of [sample.arrow, sample.host]) {
        assert.equal(style.duration, still ? 0 : 160, style.property + ' duration: ' + mode)
        assert.equal(style.delay, 0)
        if (!still) assert.doesNotMatch(style.timing, /step/i, 'Geometry and opacity use continuous timing')
      }
      assert.equal(sample.host.value, '1', 'Viewport stays opaque')
    }
    const motion = run.events.filter(e => e.property === 'transform')
    if (still) {
      assert.equal(motion.length, 0)
      assert.ok(run.frames.every(f => f.matrix === run.finish.matrix && !f.effects.some(e => e.property === 'transform')))
    } else {
      assert.deepEqual(motion.filter(e => e.name === 'transitionend').map(e => e.elapsed), [.16])
      assert.ok(!motion.some(e => e.name === 'transitioncancel'))
      assert.ok(run.frames.some(f => f.matrix !== run.start.matrix && f.matrix !== run.finish.matrix &&
        f.effects.some(e => e.property === 'transform' && e.duration === 160 && e.current > 0 && e.current < 160)),
        'Intermediate rotation sampled on the real disclosure')
    }
    camera(proof.origin, await world(page))
  }
}

async function primary(c) {
  const { page, proof } = c
  const button = action(page, 'pause')
  await button.hover()
  await finishPaint(page)
  proof.pressCycles = []
  for (const expected of [true, false]) {
    await button.evaluate(el => {
      const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      const read = value => {
        canvas.clearRect(0,0,1,1)
        canvas.fillStyle = value; canvas.fillRect(0,0,1,1)
        return Array.from(canvas.getImageData(0,0,1,1).data)
      }
      const lum = rgb => rgb.slice(0,3).reduce((sum, x, i) => {
        const v = x / 255
        return sum + [.2126,.7152,.0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
      }, .05)
      const sample = label => {
        const text = Array.from(el.querySelectorAll('span')).find(child => child.getClientRects().length && child.textContent.trim())
        const style = getComputedStyle(el), child = getComputedStyle(text)
        const bg = read(style.backgroundColor), ink = read(child.webkitTextFillColor)
        return { label, wall: performance.now(), text: text.innerText, pressed: el.getAttribute('aria-pressed'),
          active: el.matches(':active'), childDuration: child.transitionDuration, duration: style.transitionDuration,
          background: bg, parent: read(style.webkitTextFillColor), ink,
          contrast: Math.max(lum(bg), lum(ink)) / Math.min(lum(bg), lum(ink)) }
      }
      const frames = [sample('before')]
      window.__motionAudit.press = new Promise(resolve => {
        let id, timer, released = null
        const start = performance.now()
        const tick = () => {
          const row = sample('animation-frame')
          frames.push(row)
          if (row.wall - start > 5000 || released !== null && row.wall - released >= 280) {
            clearTimeout(timer)
            resolve(frames)
          } else id = requestAnimationFrame(tick)
        }
        el.addEventListener('mousedown', () => {
          frames.push(sample('down'))
          id = requestAnimationFrame(tick)
        }, { once: true })
        el.addEventListener('mouseup', () => {
          frames.push(sample('up'))
          released = performance.now()
        }, { once: true })
        timer = setTimeout(() => { cancelAnimationFrame(id); resolve(frames) }, 6000)
      })
    })
    await page.mouse.down()
    try { await page.evaluate(ms => new Promise(resolve => setTimeout(resolve, ms)), 210) }
    finally { await page.mouse.up() }
    const samples = await page.evaluate(() => window.__motionAudit.press)
    proof.pressCycles.push(samples)
    const down = samples.find(s => s.label === 'down')
    assert.ok(down?.active && samples.some(s => s.label === 'up'))
    assert.ok(!parseFloat(down.duration) && !parseFloat(down.childDuration))
    assert.notDeepEqual(down.background, samples[0].background)
    assert.equal(samples.at(-1).pressed, String(expected))
    for (const s of samples) {
      assert.deepEqual(s.parent, s.ink, 'Primary text follows its button on press and release')
      assert.ok(s.contrast >= 4.5 && s.background[3] === 255 && s.ink[3] === 255, 'Nested label contrast')
    }
  }
}

async function feedback(c) {
  const { page, proof, measure, shot } = c
  const replay = action(page, 'replay-motion')
  await replay.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await replay.hover()
  await finishPaint(page)
  const hovered = proof.hover = await replay.evaluate(sampleControl)
  await replay.evaluate(el => {
    el.addEventListener('mousedown', event => {
      const style = getComputedStyle(el)
      window.__motionAudit.down = { at: performance.now(), active: el.matches(':active'),
        duration: style.transitionDuration, ink: style.color, paper: style.backgroundColor, trusted: event.isTrusted }
    }, { once: true })
  })
  await page.mouse.down()
  try {
    const down = proof.down = await page.evaluate(() => window.__motionAudit.down)
    const pressed = proof.press = await replay.evaluate(sampleControl)
    assert.ok(down.trusted && down.active && pressed.active)
    assert.equal(parseFloat(down.duration), 0, 'Press answered in the mousedown event')
    assert.ok(hovered.fill !== pressed.fill && pressed.contrast >= 4.5)
    await shot('down')
  } finally { await page.mouse.up() }
  await idle(page)
  await page.mouse.move(1, 1)
  await replay.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await measure('replay-focus', replay, { focus: true })
  await shot('focus')
}

export async function panels(c) {
  const { page, proof, shot, targets, measure } = c
  proof.panels = []
  await page.getByRole('slider', { name: 'Góc nhìn', exact: true }).fill('0.34')
  proof.origin = await world(page)
  await primary(c)
  await panel(c, 'menu', true)
  await panel(c, 'menu', false)
  await measure('menu-focus', action(page, 'toggle-menu'), { focus: true })
  await panel(c, 'motion', true)
  await idle(page)
  const initial = proof.opening = await visual(page)
  settled(initial)
  assert.equal(initial.duration, 320)
  await targets('panel', '#motion-specimen')
  await panel(c, 'motion', false)
  resting(await inventory(page))
  await panel(c, 'motion', true)
  await idle(page)
  proof.revisit = await visual(page)
  assert.equal(proof.revisit.run, initial.run + 1, 'Deliberate reopen')
  await feedback(c)
  await action(page, 'close-motion').press('Enter')
  await settleLayout(page)
  assert.ok(await focused(summary(page)))
  assert.equal(await summary(page).evaluate(el => el.parentElement.open), false)
  resting(await inventory(page))
  await shot('closed')
  camera(proof.origin, await world(page))
  proof.registryTurns = []
  await registryTurns(c, 'normal')
  await action(page, 'pause').press('Enter')
  await page.waitForFunction(() => window.__foundation.diagnostics().paused)
  await registryTurns(c, 'paused')
  await action(page, 'pause').press('Enter')
  await page.waitForFunction(() => !window.__foundation.diagnostics().paused)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => window.__foundation.diagnostics().reducedMotion)
  await registryTurns(c, 'reduced')
}

export async function still(c) {
  const { page, proof, targets, shot } = c
  proof.panels = []
  await action(page, 'next-view').tap()
  proof.origin = await world(page)
  assert.ok(proof.origin.reducedMotion && proof.origin.activeLoop === 0)
  await panel(c, 'motion', true, true)
  await settleLayout(page)
  proof.initial = await visual(page)
  settled(proof.initial)
  resting(await inventory(page))
  await targets('touch', '#motion-specimen')
  await shot('touch')
  const replay = action(page, 'replay-motion')
  proof.reducedControl = await replay.evaluate(sampleControl)
  assert.ok(proof.reducedControl.disabled && proof.reducedControl.description.length)
  await replay.press('Enter')
  await settleLayout(page)
  const end = proof.reduced = await visual(page)
  settled(end)
  assert.equal(end.run, proof.initial.run)
  assert.deepEqual(end.box, proof.initial.box)
  await openSettings(page, 'motion-settings')
  await action(page, 'reduce-motion').tap()
  await page.waitForFunction(() => !window.__foundation.diagnostics().reducedMotion)
  await closeSettings(page, 'motion-settings')
  const enabled = proof.enabled = await visual(page)
  settled(enabled)
  assert.equal(enabled.run, end.run)
  await action(page, 'motion-pause').tap()
  await page.waitForFunction(() => window.__foundation.diagnostics().paused)
  const paused = proof.paused = await replay.evaluate(sampleControl)
  assert.ok(paused.disabled && paused.description.length)
  await replay.press('Enter')
  await settleLayout(page)
  const held = proof.held = await visual(page)
  settled(held)
  await action(page, 'motion-pause').tap()
  await page.waitForFunction(() => !window.__foundation.diagnostics().paused)
  const resumed = proof.resumed = await visual(page)
  settled(resumed)
  assert.equal(resumed.run, held.run)
  camera(proof.origin, await world(page))
}
