import assert from 'node:assert/strict'

async function center(locator) {
  return locator.evaluate(node => {
    node.scrollIntoView({ block: 'center', behavior: 'instant' })
    const box = node.getBoundingClientRect()
    const x = Math.round(box.left + box.width / 2)
    const y = Math.round(box.top + box.height / 2)
    if (!node.contains(document.elementFromPoint(x, y))) throw new Error('Interactive surface obscured')
    return { x, y, distance: Math.min(108, Math.round(box.height / 3)) }
  })
}

async function wheel({ page, bounded }, target, deltaY, inside) {
  const { x, y } = await center(target)
  await page.mouse.move(x, y)
  await page.evaluate(() => {
    window.__proofWheel = new Promise(resolve => {
      window.addEventListener('wheel', event => resolve(event), { capture: true, once: true, passive: true })
    })
  })
  await page.mouse.wheel(0, deltaY)
  const result = await bounded(page.evaluate(async () => {
    const e = await window.__proofWheel
    delete window.__proofWheel
    return {
      deltaY: e.deltaY, trusted: e.isTrusted, consumed: e.defaultPrevented,
      viewport: Boolean(e.target.closest('[data-testid="interactive-viewport"]')),
    }
  }), 'native wheel')
  assert.ok(result.trusted && Math.sign(result.deltaY) === Math.sign(deltaY))
  assert.equal(result.viewport, inside)
  assert.equal(result.consumed, inside)
  return result
}

async function swipe({ page, host }) {
  const { x, y, distance } = await center(host)
  const cdp = await page.context().newCDPSession(page)
  await host.evaluate(node => {
    const moves = []
    const record = e => moves.push(e)
    node.addEventListener('touchmove', record, { passive: true })
    window.__proofTouch = () => {
      node.removeEventListener('touchmove', record)
      return moves.map(e => ({ trusted: e.isTrusted, consumed: e.defaultPrevented }))
    }
  })
  try {
    const dispatch = (type, clientY) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: clientY == null ? [] : [{ id: 1, x, y: clientY, radiusX: 4, radiusY: 4 }],
    })
    await dispatch('touchStart', y + distance / 2)
    for (const portion of [.15, -.2, -.5]) await dispatch('touchMove', y + distance * portion)
    await dispatch('touchEnd')
    const trace = await page.evaluate(() => {
      const moves = window.__proofTouch()
      delete window.__proofTouch
      return moves
    })
    assert.ok(trace.some(e => e.trusted && e.consumed), 'Emulated Chromium swipe reaches the viewport')
    return trace
  } finally { await cdp.detach() }
}

function extraWheel(host, deltaY, options = {}) {
  // Synthetic edge inputs supplement (not replace) the trusted browser wheel.
  return host.evaluate((node, { deltaY, options }) => {
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...options })
    Object.defineProperty(event, 'deltaY', { value: deltaY })
    return !node.dispatchEvent(event)
  }, { deltaY, options })
}

async function checkLimits({ host, take, ticks, near, stationary }) {
  const start = await take('before-burst')
  assert.equal(await extraWheel(host, 1e8), true)
  const first = await take('giant-wheel')
  assert.ok(near(first.cameraTargetProgress - start.cameraProgress, .0288))
  for (let i = 0; i < 5; i++) await extraWheel(host, 1e8)
  const burst = await take('burst-limit')
  stationary(start, burst)
  assert.ok(near(burst.cameraTargetProgress - burst.cameraProgress, .045))
  for (const bad of [NaN, Infinity, -Infinity]) assert.equal(await extraWheel(host, bad), false)
  const invalid = await take('nonfinite-ignored')
  assert.equal(invalid.cameraTargetProgress, burst.cameraTargetProgress)
  await ticks(1, 310)
  const late = await take('slow-frame')
  assert.ok(late.cameraProgress > burst.cameraProgress && late.cameraProgress - burst.cameraProgress <= .006001)
  assert.ok(near(late.cameraDeltaSeconds, .05) && near(late.ambientDeltaSeconds, .05))
  await ticks(1, 590)
  const expired = await take('tail-at-900ms')
  assert.equal(expired.now - burst.now, 900)
  stationary(late, expired)
  assert.equal(expired.cameraTargetProgress, expired.cameraProgress)
  await ticks(2)
  stationary(expired, await take('no-tail'))
}

async function focusAndHold({ page, host, action, take, ticks, stationary }) {
  // Interrupt a fresh impulse before its first frame, not after it has settled.
  await host.focus()
  await page.keyboard.press('ArrowDown')
  const pending = await take('before-control')
  assert.ok(pending.cameraTargetProgress > pending.cameraProgress)
  await action('toggle-menu').focus()
  assert.equal(await extraWheel(host, 80), false)
  await ticks(3)
  const control = await take('control-focused')
  stationary(pending, control)
  assert.equal(control.cameraProgress, control.cameraTargetProgress)
  await host.focus()
  await page.keyboard.press('ArrowDown')
  const before = await take('before-hold')
  assert.ok(before.cameraTargetProgress > before.cameraProgress)
  await page.evaluate(() => window.__foundation.setHold(true))
  await page.keyboard.press('ArrowDown')
  assert.equal(await extraWheel(host, 90), false)
  await ticks(3)
  const held = await take('held')
  assert.ok(held.hold)
  stationary(before, held)
  await page.evaluate(() => window.__foundation.setHold(false))
  await ticks(3)
  const unlocked = await take('hold-released')
  assert.equal(unlocked.hold, false)
  assert.equal(unlocked.cameraProgress, unlocked.cameraTargetProgress)
  stationary(held, unlocked)
}

export async function verifyGestures(p) {
  const { page, host, proof, take, ticks, stationary } = p
  const start = await take('gesture-start')
  assert.equal(start.cameraProgress, 0)
  assert.equal(await extraWheel(host, -100), false, 'At start, release the page')
  for (const modifiers of [{ ctrlKey: true }, { shiftKey: true }, { deltaX: 100 }]) {
    assert.equal(await extraWheel(host, 20, modifiers), false, 'Leave browser zoom and horizontal intent alone')
  }
  proof.input.ignoredKeys = await host.evaluate(node => [' ', 'End', 'Home', 'PageDown', 'ArrowDown'].map(key => {
    const event = new KeyboardEvent('keydown', { key, ctrlKey: key === 'ArrowDown', bubbles: true, cancelable: true })
    return { key, consumed: !node.dispatchEvent(event) }
  }))
  assert.ok(proof.input.ignoredKeys.every(e => !e.consumed))
  await ticks(2)
  stationary(start, await take('native-controls-ignored'))
  proof.input.wheel = await wheel(p, host, 140, true)
  await ticks(4)
  const forward = await take('wheel-forward')
  assert.ok(forward.cameraProgress > start.cameraProgress && forward.cameraSeconds > start.cameraSeconds)
  assert.notDeepEqual(forward.cameraMatrix, start.cameraMatrix)
  await page.keyboard.press('ArrowUp')
  const reverse = await take('reverse-target')
  assert.ok(reverse.cameraTargetProgress < forward.cameraProgress)
  await ticks(2)
  const back = await take('keyboard-reverse')
  assert.ok(back.cameraProgress < forward.cameraProgress && back.ambientSeconds > forward.ambientSeconds)
  assert.notDeepEqual(back.cameraMatrix, forward.cameraMatrix)
  assert.notDeepEqual(back.ambientMatrix, forward.ambientMatrix)
  await ticks(1, 1000)
  await checkLimits(p)
  const old = await take('before-touch')
  proof.input.touch = await swipe(p)
  await ticks(3)
  const touch = await take('touch-forward')
  assert.ok(touch.cameraProgress > old.cameraProgress)
  await ticks(1, 1000)
  await host.focus()
  const { x, y, distance } = await center(host)
  await page.mouse.move(x, y)
  await page.mouse.down()
  try { await page.mouse.move(x, y - distance / 2, { steps: 3 }) } finally { await page.mouse.up() }
  await ticks(3)
  assert.ok((await take('pointer-drag')).cameraProgress > touch.cameraProgress)
  await focusAndHold(p)
}

async function gentle({ take, ticks, stationary, near }, mode, rate) {
  await ticks(2)
  const first = await take(mode + '-start')
  assert.equal(first.mode, mode)
  assert.equal(first.ambientIntensity, rate)
  assert.equal(first.activeLoop, 1)
  await ticks(5, 40)
  const last = await take(mode + '-end')
  stationary(first, last)
  assert.ok(near(last.ambientSeconds - first.ambientSeconds, .2 * rate))
  assert.notDeepEqual(last.ambientMatrix, first.ambientMatrix)
}

export async function checkReading(p) {
  const { page, host, action, proof, take, ticks, stationary } = p
  await host.focus()
  await page.keyboard.press('ArrowRight')
  const before = await take('before-reading')
  const projects = page.locator('header a[href="#projects"]')
  await projects.focus()
  await page.keyboard.press('Enter')
  await page.locator('main[data-mode=reading]').waitFor()
  await gentle(p, 'reading', .25)
  assert.equal(await extraWheel(host, 90), false)
  proof.input.outsideWheel = await wheel(p, page.locator('article').first(), 125, false)
  await ticks(2)
  stationary(before, await take('reading-scroll'))
  await action('return-explore').click()
  assert.ok(await host.evaluate(el => el === document.activeElement))
  await ticks(3)
  const returned = await take('reading-return')
  assert.equal(returned.mode, 'explore')
  stationary(before, returned)
  const toggle = action('toggle-menu')
  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
  await page.getByTestId('study-menu').waitFor()
  await gentle(p, 'menu', .35)
  await page.keyboard.press('Escape')
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
  assert.ok(await toggle.evaluate(el => el === document.activeElement), 'Escape returns menu focus')
  await ticks(3)
  const closed = await take('menu-closed')
  assert.equal(closed.mode, 'explore')
  stationary(returned, closed)
  // Both old review anchors remain accessible without imparting movement.
  // The independent art suite exercises the board and proposal contracts.
  for (const [origin, target] of [['nav', 'art-review'], ['#study-menu', 'art-registry']]) {
    if (origin === '#study-menu') await toggle.click()
    const link = page.locator(origin + ' a[href="#' + target + '"]')
    await link.waitFor({ state: 'visible' })
    await link.focus()
    await page.keyboard.press('Enter')
    await page.locator('main[data-mode="reading"][data-reading-anchor="' + target + '"]').waitFor()
    assert.equal(new URL(page.url()).hash, '#' + target)
    assert.ok(await page.locator('#' + target).evaluate(el => el.contains(document.activeElement)))
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
    await ticks(3)
    const reading = await take(target + '-reading')
    stationary(closed, reading)
    assert.equal(reading.ambientIntensity, .25)
    await action('return-explore').click()
    await page.locator('main[data-mode="explore"]').waitFor()
    assert.ok(await host.evaluate(el => el === document.activeElement))
    stationary(reading, await take(target + '-return'))
  }
}

async function motion({ page, bounded }, reduced) {
  await page.evaluate(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    window.__proofMotion = new Promise(resolve => query.addEventListener('change', e => resolve(e.matches), { once: true }))
  })
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
  assert.equal(await bounded(page.evaluate(() => window.__proofMotion), 'motion media query'), reduced)
}

async function resize(p, resting) {
  const { page, host, take, image, frozen, proof } = p
  for (const [width, height] of [[320, 820], [768, 960], [1280, 900]]) {
    await host.evaluate(node => {
      const previous = node.clientWidth
      window.__proofResize = new Promise(resolve => {
        const observer = new ResizeObserver(() => {
          if (node.clientWidth === previous) return
          observer.disconnect()
          resolve(node.clientWidth)
        })
        observer.observe(node)
      })
    })
    await page.setViewportSize({ width, height })
    const actualWidth = await p.bounded(page.evaluate(() => window.__proofResize), 'resize observer')
    const state = await take('resize-' + width)
    assert.equal(state.viewport.width, actualWidth)
    assert.equal(state.activeLoop, 0)
    frozen(resting, state)
    if (width === 320) assert.notDeepEqual(state.projectionMatrix, resting.projectionMatrix)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await image('laboratory-' + width)
  }
  proof.resize = [320, 768, 1280]
}

export async function checkReduced(p) {
  const { page, proof, host, action, take, ticks, stationary, frozen } = p
  await host.focus()
  const original = await take('before-reduce')
  await motion(p, true)
  const reduced = await take('reduced')
  assert.ok(reduced.reducedMotion && !reduced.activeLoop && !reduced.paused)
  stationary(original, reduced)
  await ticks(1, 3000)
  frozen(reduced, await take('reduced-rest'))
  await action('next-view').click()
  const step = async (id, expected) => {
    const d = await take(id)
    assert.equal(d.cameraProgress, expected)
    assert.equal(d.cameraTargetProgress, expected)
    assert.deepEqual(d.ambientMatrix, reduced.ambientMatrix)
    assert.equal(d.ambientSeconds, reduced.ambientSeconds)
    assert.equal(d.activeLoop, 0)
    return d
  }
  const stop = await step('reduced-button', .34)
  assert.notDeepEqual(stop.cameraMatrix, original.cameraMatrix)
  await host.focus()
  proof.input.reducedTouch = await swipe(p)
  await step('reduced-touch', .68) // one swipe, not one stop per move event
  await host.focus()
  await page.keyboard.press('ArrowDown')
  await step('reduced-key', 1)
  assert.equal(await extraWheel(host, 60), false, 'At the end, release the page')
  proof.input.reducedWheel = await wheel(p, host, -90, true)
  await step('reduced-wheel', .68)
  await action('pause').click()
  await host.focus()
  await page.keyboard.press('ArrowDown')
  const paused = await step('reduced-paused', .68)
  assert.ok(paused.paused && paused.reducedMotion)
  await action('pause').click()
  await action('previous-view').click()
  await step('reduced-back', .34)
  await action('previous-view').click()
  const resting = await step('reduced-front', 0)
  await resize(p, resting)
  await motion(p, false)
  await ticks(3)
  const active = await take('normal-motion-restored')
  stationary(resting, active)
  assert.ok(active.activeLoop === 1 && !active.reducedMotion && active.ambientSeconds > resting.ambientSeconds)
}
