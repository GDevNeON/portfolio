import assert from 'node:assert/strict'
import { full } from './foundation-progress-wire.mjs'
import { settleLayout } from './foundation-settings-proof.mjs'
import { action, inventory, resting, verifyOwner, world } from './foundation-motion-observe.mjs'

const current = page => page.evaluate(() => window.__motionAudit.mark())

async function inspectTransfer(page, proof, stream, bytes, label) {
  if (bytes > 0) stream.send(bytes)
  await page.waitForFunction(amount => {
    const d = window.__foundation.diagnostics().loading
    const bar = document.getElementById('loading-progress')
    return d && d.loaded === amount && bar && bar.value === d.percent
  }, bytes)
  const frame = await current(page)
  proof.transfers.push({ label, frame })
  assert.equal(frame.basis, 'bytes')
  assert.equal(frame.loaded, bytes)
  assert.equal(frame.total, stream.length)
  assert.equal(frame.generation, proof.generation)
  assert.equal(frame.percent, Math.floor(100 * bytes / stream.length))
  assert.equal(frame.ratio, frame.percent)
  assert.equal(frame.label, frame.percent + '%')
  return frame
}

async function measureCycle(page, proof) {
  const frames = proof.frames = await page.evaluate(async () => {
    const a = window.__motionAudit, start = performance.now()
    const frames = []
    do {
      frames.push(a.mark())
      await a.tick()
    } while (performance.now() - start < 5200 && frames.length < 1500)
    return frames
  })
  const first = frames[0]
  const drawing = frames.filter(f => f.offset > .01 && f.offset < .99)
  const resting = frames.filter(f => f.offset === 0)
  assert.ok(drawing.length >= 3 && resting.length >= 2, 'Draw then rest visible in live frames')
  const boundaries = []
  for (const [i, f] of frames.entries()) {
    const prev = frames[i - 1]
    assert.ok(f.count === 1 && f.roots === 1 && f.owner === first.owner && !f.stopped)
    assert.equal(f.pathLength, '1')
    assert.equal(f.hidden, 'true')
    assert.ok(f.rotation.every(r => r === 'none') && f.transform.every(t => t === 'none'))
    assert.ok(f.offset >= 0 && f.offset <= 1 && f.dash !== 'none')
    for (const key of ['loaded','total','percent','ratio','label','generation']) assert.equal(f[key], first[key], 'Timer-independent ' + key)
    const elapsed = f.elapsed - (f.cycle - 1) * 2.4
    if (elapsed > 1.451) assert.equal(f.offset, 0)
    if (!prev) continue
    if (prev.cycle === f.cycle) assert.ok(f.offset <= prev.offset + .0001)
    else boundaries.push({ previous: prev.elapsed, next: f.elapsed, index: f.cycle, at: f.wall, reset: f.offset })
  }
  proof.cycles = boundaries
  assert.ok(boundaries.length >= 2 && boundaries.every(b => b.reset > .5), 'Two observed path resets')
  const [a, b] = boundaries
  proof.cycleBoundsSeconds = [b.previous - a.next, b.next - a.previous]
  proof.wallPeriodMs = b.at - a.at
  assert.ok(proof.cycleBoundsSeconds[0] <= 2.4 && proof.cycleBoundsSeconds[1] >= 2.4)
  assert.ok(drawing.length > 0 && new Set(drawing.map(row => row.offset)).size > 2)
}

async function resume(page, proof, key, frozen) {
  const first = await page.evaluate(async () => {
    const a = window.__motionAudit
    const start = a.time(), frames = []
    do {
      const frame = a.mark()
      frames.push(frame)
      if (!frame.stopped && frame.elapsed > frames[0].elapsed) break
      await a.tick()
    } while (performance.now() - start.wall < 2000 && frames.length < 500)
    return frames
  })
  proof[key] = first
  const last = first.at(-1)
  assert.ok(last.owner === frozen.owner && !last.stopped && last.elapsed > frozen.elapsed)
  assert.ok(last.elapsed - frozen.elapsed <= last.clock - frozen.clock + .004)
  // The comparison baseline is sampled immediately before unfreezing.
  assert.ok(first[0].elapsed - frozen.elapsed <= first[0].clock - frozen.clock + .004, 'Loader did not jump ahead')
}

export async function loadWithMotion(c) {
  const { page, shot, proof, stream } = c
  assert.equal(stream.url, full)
  assert.ok(stream.length > 200000)
  const svg = page.getByTestId('loading-path')
  await svg.scrollIntoViewIfNeeded()
  await page.waitForFunction(() => window.__motionAudit.timeline('loader').length === 1)
  proof.pool = await inventory(page)
  verifyOwner(proof.pool, 'loader')
  const mark = proof.initial = await current(page)
  proof.generation = mark.generation
  proof.transfers = []
  await inspectTransfer(page, proof, stream, 0, 'zero')
  await inspectTransfer(page, proof, stream, 129877, 'partial')
  await shot('partial')
  await measureCycle(page, proof)

  await action(page, 'pause').click()
  await page.waitForFunction(() => window.__motionAudit.mark().stopped && window.__foundation.diagnostics().paused)
  proof.paused = await current(page)
  await shot('paused')
  const more = await inspectTransfer(page, proof, stream, Math.floor(stream.length * .43), 'paused')
  assert.equal(more.state, 'paused')
  assert.ok(more.stopped && more.dash === 'none')
  assert.equal(more.elapsed, proof.paused.elapsed)
  assert.equal(more.offset, proof.paused.offset)
  await page.evaluate(ms => new Promise(resolve => setTimeout(resolve, ms)), 440)
  const still = proof.still = await current(page)
  assert.equal(still.elapsed, more.elapsed)
  await action(page, 'pause').click()
  await resume(page, proof, 'resumed', still)

  await page.evaluate(() => window.__motionAudit.visibility(true))
  await page.waitForFunction(() => window.__motionAudit.mark().stopped && window.__foundation.diagnostics().hidden)
  proof.hidden = await current(page)
  await page.evaluate(ms => new Promise(resolve => setTimeout(resolve, ms)), 600)
  const hidden = proof.beforeShow = await current(page)
  assert.equal(hidden.elapsed, proof.hidden.elapsed)
  assert.equal(hidden.offset, proof.hidden.offset)
  await page.evaluate(() => window.__motionAudit.visibility(false))
  await resume(page, proof, 'shown', hidden)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => window.__foundation.diagnostics().reducedMotion && !window.__motionAudit.timeline('loader').length)
  const reduced = await inspectTransfer(page, proof, stream, Math.floor(stream.length * .83), 'reduced')
  assert.equal(reduced.state, 'reduced')
  assert.ok(reduced.count === 0 && reduced.dash === 'none')
  resting(await inventory(page))
  await shot('reduced')
  stream.send(stream.length)
  await page.locator('#study-status[data-phase=ready]').waitFor()
  await svg.waitFor({ state: 'detached' })
  await settleLayout(page)
  resting(await inventory(page))
  proof.ready = await world(page)
  assert.ok(proof.ready.reducedMotion && proof.ready.frameCount > 0)
  assert.equal(proof.ready.activeLoop, 0)
  assert.equal(proof.ready.owners, 1)
  assert.equal(proof.http.length, 1)
  assert.equal(proof.http[0].released, stream.length)
  assert.ok(!proof.http[0].timedOut && proof.http[0].complete)
  await shot('ready')
}
