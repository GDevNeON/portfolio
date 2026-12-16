import assert from 'node:assert/strict'
import { setHidden } from './foundation-clock-proof.mjs'
import {
  action, closeSettings, focused, openSettings, samePool, sameWorld, selectQuality, settleLayout,
} from './foundation-settings-proof.mjs'
import { ready, stableBindings, start } from './foundation-life-observer.mjs'

// Native WebGL extension events only. No dispatchEvent fallback or timer-based
// substitute: unavailable support is a distinct, non-passing outcome.
function armContext() {
  const canvas = document.querySelector('.runtimeHost canvas')
  const gl = canvas.getContext('webgl2')
  const ext = gl?.getExtension('WEBGL_lose_context')
  if (!ext) return false
  const focus = document.activeElement
  const controller = window.__foundation
  const trace = []
  const off = controller.subscribe(() => {
    const { lifecycle, loadPhase, frameCount, generation } = controller.diagnostics()
    trace.push({ lifecycle, loadPhase, frameCount, generation, draws: window.__lifeAudit.read().draws })
  })
  function transition(lose) {
    const type = lose ? 'webglcontextlost' : 'webglcontextrestored'
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('No native ' + type)), 30000)
      canvas.addEventListener(type, event => {
        clearTimeout(timeout)
        queueMicrotask(() => resolve({
          type: event.type, trusted: event.isTrusted, cancelable: event.cancelable,
          prevented: event.defaultPrevented, lost: gl.isContextLost(),
        }))
      }, { once: true })
      if (lose) ext.loseContext()
      else ext.restoreContext()
    })
  }
  window.__contextAudit = {
    transition,
    retained: () => ({
      canvas: canvas === document.querySelector('.runtimeHost canvas'),
      focus: focus === document.activeElement, controller: controller === window.__foundation,
    }),
    end() { off(); return trace },
  }
  return true
}

async function prepareReading({ page, take, image }) {
  await action(page, 'next-view').click()
  await openSettings(page)
  await selectQuality(page, 'low')
  await action(page, 'reduce-motion').click()
  await page.waitForFunction(() => window.__foundation.diagnostics().motionOverride === true)
  await closeSettings(page)
  await action(page, 'pause').click()
  const viewport = page.getByTestId('interactive-viewport')
  await viewport.focus()
  await settleLayout(page)
  const pose = await take('nonzero-paused-low')
  ready(pose, 0)
  assert.ok(pose.cameraProgress > 0 && pose.ambientSeconds > 0)
  assert.ok(pose.quality === 'low' && pose.reducedMotion && pose.paused)
  await image('context-original-pose')
  await page.locator('header a[href="#projects"]').focus()
  await page.keyboard.press('Enter')
  await page.locator('main[data-reading-anchor="projects"]').waitFor()
  await page.keyboard.press('Tab')
  await settleLayout(page)
  assert.ok(await focused(page.locator('article a').first()))
  const reading = await take('reading')
  assert.ok(reading.mode === 'reading' && reading.readingAnchor && reading.scrollY > 0)
  assert.equal(reading.uiAnchor, reading.readingAnchor)
  assert.ok(reading.focusTop > 0 && reading.focusTop < await page.evaluate(() => innerHeight))
  sameWorld(pose, reading)
  await image('context-reading')
  return reading
}

async function checkReading(page, initial, d) {
  const retained = await page.evaluate(() => window.__contextAudit.retained())
  assert.deepEqual(retained, { canvas: true, focus: true, controller: true })
  for (const field of ['sceneId', 'mode', 'readingAnchor', 'uiAnchor', 'cameraProgress', 'cameraPose',
    'cameraMatrix', 'quality', 'reducedMotion', 'motionOverride', 'paused', 'ambientSeconds']) {
    assert.deepEqual(d[field], initial[field], 'Recovery preserves ' + field)
  }
  assert.ok(Math.abs(d.anchorTop - initial.anchorTop) <= 2, 'Reading start retained')
  assert.ok(Math.abs(d.focusTop - initial.focusTop) <= 2, 'Focused text retained')
  assert.equal(d.activeCallbacks, 0)
  assert.equal(d.native.pendingDraws, 0)
}

export async function verifyContextLoss(p, url) {
  const { page, take, proof, image } = p
  proof.method = 'Native WEBGL_lose_context; hidden and visible transitions use synthetic document visibility only.'
  await start(p, url)
  const original = await prepareReading(p)
  proof.extension = { name: 'WEBGL_lose_context', available: await page.evaluate(armContext) }
  if (!proof.extension.available) return 'unavailable'

  for (const hidden of [true, false]) {
    await setHidden(page, hidden)
    await settleLayout(page)
    const frame = await take(hidden ? 'hidden-paused' : 'visible-paused')
    assert.equal(frame.hidden, hidden)
    assert.equal(frame.frameCount, original.frameCount)
    await checkReading(page, original, frame)
  }

  const loss = proof.loss = await page.evaluate(() => window.__contextAudit.transition(true))
  assert.ok(loss.trusted && loss.cancelable && loss.prevented && loss.lost)
  await page.locator('[data-testid="runtime-recovery"][data-state="context-lost"]').waitFor()
  await settleLayout(page)
  const lost = await take('context-lost')
  assert.equal(lost.lifecycle, 'context-lost')
  assert.equal(lost.failureReason, 'context-lost')
  assert.equal(lost.native.liveContexts, 0)
  assert.equal(lost.canvasCount, 1)
  assert.equal(lost.contextListeners, 2)
  assert.equal(lost.owners, 0)
  assert.equal(lost.resources, 0)
  await checkReading(page, original, lost)
  assert.equal(await page.locator('article').count(), 3)
  await image('context-lost-reading')

  const restoration = proof.restored = await page.evaluate(() => window.__contextAudit.transition(false))
  assert.ok(restoration.trusted && !restoration.lost)
  await page.locator('#study-status[data-phase=ready]').waitFor()
  await settleLayout(page)
  const restored = await take('context-restored')
  ready(restored, 0)
  await checkReading(page, original, restored)
  assert.ok(Math.abs(restored.scrollY - original.scrollY) <= 2, 'Scroll offset restored at original layout')
  assert.equal(restored.recoveryAttempts, original.recoveryAttempts + 1)
  assert.equal(restored.lastFailureReason, 'context-lost')
  sameWorld(original, restored)
  samePool(original, restored)
  stableBindings(original, restored)
  proof.transitions = await page.evaluate(() => window.__contextAudit.end())
  // Hidden/visible notifications above belong to the old ready generation.
  // Reject an early ready after loss, even if a later retry eventually draws.
  const index = proof.transitions.findIndex(e => e.lifecycle === 'context-lost')
  assert.ok(index >= 0 && proof.transitions[index].generation === lost.generation)
  const afterLoss = proof.transitions.slice(index + 1)
  const recovering = afterLoss.findIndex(e => e.lifecycle === 'recovering')
  const first = afterLoss.findIndex(e => e.lifecycle === 'ready' || e.loadPhase === 'ready')
  assert.ok(recovering >= 0 && first > recovering, 'Loss, recovery, then readiness in order')
  const firstReady = afterLoss[first]
  assert.equal(firstReady.lifecycle, 'ready')
  assert.equal(firstReady.loadPhase, 'ready')
  assert.equal(firstReady.generation, restored.generation)
  assert.equal(firstReady.generation, afterLoss[recovering].generation)
  assert.ok(firstReady.generation > lost.generation && firstReady.draws > lost.native.draws &&
    firstReady.frameCount > lost.frameCount, 'A new draw precedes ready')
  await image('context-restored-reading')

  await action(page, 'return-explore').click()
  await page.locator('main[data-mode=explore]').waitFor()
  await settleLayout(page)
  const returned = await take('restored-view')
  sameWorld(original, returned)
  await image('context-restored-pose')
  await openSettings(page)
  await action(page, 'follow-motion').click()
  await closeSettings(page)
  await action(page, 'pause').click()
  await settleLayout(page)
  const moving = await take('resumed-by-user')
  ready(moving)
  assert.ok(moving.ambientSeconds > returned.ambientSeconds)
  sameWorld(returned, moving, { frozen: false })
  return 'pass'
}
