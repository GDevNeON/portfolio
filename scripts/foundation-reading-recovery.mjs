import assert from 'node:assert/strict'
import { readAnchor } from './foundation-reading-anchor.mjs'
import { closeReader, focusSource, locate, openReader, pinned, settings } from './foundation-reading-panel.mjs'

// Native extension, native loss events. A missing extension is a reported
// unavailable capability, not permission to stand in an emulated DOM event.
function arm() {
  const canvas = document.querySelector('.runtimeHost canvas')
  const gl = canvas.getContext('webgl2')
  const ext = gl?.getExtension('WEBGL_lose_context')
  if (!ext) return false
  const controller = window.__foundation, focus = document.activeElement
  const node = document.querySelector('#reading-description')
  const trace = []
  const stop = controller.subscribe(() => {
    const d = controller.diagnostics()
    trace.push({ lifecycle: d.lifecycle, loadPhase:d.loadPhase, generation:d.generation,
      frameCount:d.frameCount, resources:d.resources, progress:d.cameraProgress, quality:d.quality,
      anchor:d.readingAnchor, focus:focus === document.activeElement,
      article:node === document.querySelector('#reading-description') })
  })
  window.__readingAudit = {
    async transition(lose) {
      const type = lose ? 'webglcontextlost' : 'webglcontextrestored'
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(Error('No native ' + type)), 30000)
        canvas.addEventListener(type, event => {
          clearTimeout(t)
          queueMicrotask(() => resolve({ type:event.type, trusted:event.isTrusted,
            cancelable:event.cancelable, prevented:event.defaultPrevented, lost:gl.isContextLost() }))
        }, { once:true })
        if (lose) ext.loseContext()
        else ext.restoreContext()
      })
    },
    retained: () => ({
      canvas:canvas === document.querySelector('.runtimeHost canvas'),
      controller:controller === window.__foundation, article:node === document.querySelector('#reading-description'),
      focus:focus === document.activeElement, live:focus.isConnected && !focus.closest('[inert],[hidden]'),
    }),
    end() { stop(); return trace },
  }
  return true
}

export async function readingRecovery(c) {
  const { page, shot, proof, record } = c
  await openReader(c)
  await settings(c,{ quality:'low' },'low')
  const before = await focusSource(c,'loss-start')
  assert.ok(before.live.reducedMotion && before.live.quality === 'low')
  assert.ok(before.live.cameraProgress > 0 && before.live.owners === 2)
  assert.equal(before.focus, 'reading-source')
  await shot('before-loss')
  const recovery = proof.recovery = { name:'WEBGL_lose_context', available:await page.evaluate(arm) }
  if (!recovery.available) return 'unavailable'
  async function retained(label) {
    const row = await locate(c,label)
    row.retained = await page.evaluate(() => window.__readingAudit.retained())
    assert.ok(Object.values(row.retained).every(Boolean), 'Same content, focus, context and controller')
    assert.equal(row.focus,'reading-source')
    assert.equal(row.live.quality, 'low')
    assert.equal(row.live.activeRenderers, 1)
    assert.equal(row.live.activeCallbacks, 0)
    assert.equal(row.live.activeListeners, before.live.activeListeners)
    assert.equal(row.live.contextListeners, 2)
    pinned(c,before,row,'source',label)
    record(row.source.top >= 0 && row.source.bottom <= row.viewport[1], label + ': focused link out of sight')
    await c.measure(label, page.getByTestId('reading-source'), { focus:true })
    await shot(label)
    return row
  }
  try {
    const loss = recovery.lost = await page.evaluate(() => window.__readingAudit.transition(true))
    assert.ok(loss.trusted && loss.prevented && loss.lost && loss.cancelable)
    await page.locator('[data-testid=runtime-recovery][data-state=context-lost]').waitFor()
    const lost = await retained('context-lost')
    assert.equal(lost.live.lifecycle,'context-lost')
    assert.equal(lost.live.owners,0)
    assert.equal(lost.live.resources,0)
    assert.equal(lost.live.anchor,null)
    assert.equal(lost.live.worldType,null)
    assert.equal(await page.getByTestId('scene-anchor').isVisible(),false)
    assert.ok(await page.locator('[data-action=open-reading]').isEnabled())
    const restored = recovery.restored = await page.evaluate(() => window.__readingAudit.transition(false))
    assert.ok(restored.trusted && !restored.lost)
    await page.locator('#study-status[data-phase=ready]').waitFor()
    await page.waitForFunction(g => {
      const d = window.__foundation.diagnostics()
      return d.lifecycle === 'ready' && d.anchor && d.generation > g && d.activeLoads === 0
    }, lost.live.generation)
    const ready = await retained('context-restored')
    assert.ok(ready.live.generation > lost.live.generation)
    assert.equal(ready.live.recoveryAttempts, before.live.recoveryAttempts + 1)
    assert.equal(ready.live.lastFailureReason,'context-lost')
    for (const field of ['anchor','worldType','owners','resources','activeListeners','memory']) {
      assert.deepEqual(ready.live[field], before.live[field], 'Restore ' + field)
    }
    assert.ok(Math.abs(ready.scroll-before.scroll) <= 2, 'Return to original document offset')
    await readAnchor(c,'restored')
  } finally {
    recovery.trace = await page.evaluate(() => {
      const trace = window.__readingAudit.end()
      delete window.__readingAudit
      return trace
    })
  }
  const trace = recovery.trace
  const lossIndex = trace.findIndex(t => t.lifecycle === 'context-lost')
  const recovering = trace.findIndex((t,i) => i > lossIndex && t.lifecycle === 'recovering')
  const ready = trace.findIndex((t,i) => i > lossIndex && (t.loadPhase === 'ready' || t.lifecycle === 'ready'))
  assert.ok(lossIndex >= 0 && recovering > lossIndex && ready > recovering)
  assert.ok(trace[ready].generation === trace[recovering].generation &&
    trace[ready].generation > trace[lossIndex].generation && trace[ready].frameCount > trace[lossIndex].frameCount)
  assert.ok(trace.every(t => t.focus && t.article && t.progress === before.live.cameraProgress &&
    t.anchor === 'reading-panel' && t.quality === 'low'), 'Keep the reader in place throughout recovery')
  await closeReader(c)
  await page.getByTestId('interactive-viewport').evaluate(el => el.scrollIntoView({ block:'center' }))
  await shot('restored-study')
  return 'pass'
}
