import assert from 'node:assert/strict'
import { annex } from './foundation-progress-wire.mjs'
import { studyFiles } from './foundation-boundary-audit.mjs'
import { runBoundary } from './foundation-boundary-session.mjs'
import { failedNeighbor, keyHold, reducedHold, touchHold } from './foundation-boundary-gestures.mjs'
import { prefetch, qualityRace } from './foundation-boundary-residency.mjs'

const held = [annex.full]
const scenarios = [
  [{ id: 'arrival', hold: held }, keyHold],
  [{ id: 'round-trip', width: 768, height: 960 }, prefetch],
  [{ id: 'quality', hold: held }, qualityRace],
  [{ id: 'retry', hold: held }, failedNeighbor],
  [{ id: 'touch', hold: held, width: 390, height: 844, touch: true, query: '?theme=dark' }, touchHold],
  [{ id: 'reduced', hold: held, width: 320, height: 800, reduced: true, query: '?locale=en&theme=dark' }, reducedHold],
]

function auditInputs(proof) {
  const { inputs, states, digests } = proof.trace
  const trusted = inputs.filter(input => input.trusted)
  const active = trusted.filter(input => input.blocked)
  proof.audit.trustedInputs = trusted.length
  proof.audit.preventedTrustedInputs = active.length
  if (proof.id === 'arrival') {
    assert.ok(active.some(event => event.type === 'wheel' && event.delta > 10000))
    assert.ok(active.some(event => event.key === 'ArrowUp' && event.label === 'retreat'))
    const arrived = states.find(row => row.journey?.status === 'available').at
    const repeats = active.filter(event => event.key === 'ArrowDown' && event.repeat)
    assert.ok(repeats.some(event => event.at < arrived) && repeats.some(event => event.at >= arrived))
    assert.ok(active.some(event => event.label === 'fresh-key' && !event.repeat))
  }
  if (proof.id === 'round-trip') {
    const returned = states.find(row => row.journey?.status === 'available' && row.p === .8).at
    const series = inputs.filter(e => !e.trusted && e.label === 'return-wheel' && e.type === 'wheel')
    const sequence = proof.trace.reverse
    assert.ok(sequence?.defaultRestored, 'Send input only after the offscreen render returns')
    for (const phase of ['before', 'tail', 'end']) {
      const sample = sequence[phase]
      assert.ok(sample?.post?.prevented, 'Wheel event must reach the input gate: ' + phase)
      for (const edge of [sample, sample.post]) {
        assert.equal(edge.status, phase === 'before' ? 'waiting' : 'available')
        assert.equal(edge.blocked, phase === 'before')
        assert.equal(edge.p, .8)
        assert.equal(edge.target, .8)
      }
    }
    assert.ok(series.length === 3 && series.every(e => e.blocked && e.delta < 0))
    assert.deepEqual(series.map(e => e.stamp), [sequence.before.stamp, sequence.tail.stamp, sequence.end.stamp])
    assert.ok(series[0].at < returned && series.at(-1).at >= returned, 'Wheel burst spans availability')
    const maxGapMs = Math.max(...series.slice(1).map((e, i) => e.stamp - series[i].stamp))
    assert.ok(maxGapMs >= 0 && maxGapMs < 180, 'A gap would create a new gesture: ' + maxGapMs)
    assert.ok(sequence.before.post.at <= returned && sequence.tail.at >= returned)
    const fresh = active.find(e => e.type === 'wheel' && e.label === 'fresh-reverse')
    assert.ok(fresh && fresh.stamp - series.at(-1).stamp >= 180)
    proof.audit.reverseBurst = {
      synthetic: { count: series.length, stamps: series.map(e => e.stamp), maxGapMs,
        releaseGapMs: sequence.tail.stamp - sequence.before.stamp, releasedAt: returned },
      trusted: { stamp: fresh.stamp, freshGapMs: fresh.stamp - series.at(-1).stamp, delta: fresh.delta },
    }
    assert.ok(digests.some(row => row.gate === 'return-to-lab' && row.releasedAt))
  }
  if (['touch', 'retry'].includes(proof.id)) {
    const kind = proof.id === 'touch' ? 'touch' : 'pointer'
    const old = trusted.filter(row => row.type === kind + 'move' && row.label === kind + '-held')
    const arrived = states.find(row => row.journey?.status === 'available').at
    assert.ok(old.some(row => row.at < arrived && row.blocked))
    assert.ok(old.some(row => row.at >= arrived), 'Original gesture persisted into ready state')
    assert.ok(active.some(row => row.type === kind + 'move' && row.label === kind + '-new'))
  }
  if (proof.id === 'quality') {
    for (const gate of ['obsolete-full', 'cancel-promotion']) {
      assert.ok(digests.some(row => row.gate === gate && row.releasedAt), 'Stale SHA resolved: ' + gate)
    }
  }
}

export async function verifyBoundaryHold(page, origin, evidence, receipt, observe, wire) {
  const manifest = await studyFiles()
  const report = receipt.boundary = {
    manifest, scenarios: [], unrun: scenarios.map(([s]) => s.id),
    source: 'Isolated /foundation.html, native GLB reads, parses, verified hashes and rendered laboratory sections.',
    sampling: 'Canvas PNG minus 2px rim, plus 96x48 readback per observed default-framebuffer clear batch in the active windows. Count pixels over 12/255 from sRGB #243b3a. Record luma range and camera at each batch.',
  }
  receipt.limitations.push(
    'Synthetic stream pacing, a wrong-hash fixture, and delayed native SHA delivery. CDP changes navigator state only; not a service outage.',
    'Headless browser, emulated touch. Synthetic reverse wheel events flank availability at the end of a real 32x32 warm-up. Fresh wheel inputs are trusted. Event timestamps native; no hardware timing claim.',
    'Pixels sampled before presentation, not physical display or GPU timing.',
    'Cache cap is the sum of current study files only. Residency is checked through actual requests, hashes, owner counts and renderer memory, not a target-device budget.')
  const context = { origin, evidence, wire, manifest, report }
  const browser = page.context().browser()
  const failed = []
  for (const [options, test] of scenarios) {
    const surface = options.id === 'arrival' ? page : await browser.newPage({
      viewport: { width: options.width ?? 1280, height: options.height ?? 800 },
      hasTouch: !!options.touch, locale: 'en-US',
    })
    if (surface !== page) observe(surface)
    try {
      const proof = await runBoundary(context, surface, options, test)
      auditInputs(proof)
    } catch (error) {
      const proof = report.scenarios.at(-1)
      proof.status = 'failed'
      proof.failure ??= error.stack ?? String(error)
      failed.push({ id: options.id, reason: error.message })
    } finally {
      report.unrun.shift()
      // At most one active WebGL surface while the test is running.
      await surface.close()
    }
    if (failed.length >= 2 && failed.at(-1).reason === failed.at(-2).reason) break
  }
  assert.deepEqual(failed, [], 'Boundary scenarios: ' + JSON.stringify(failed))
  assert.equal(report.unrun.length, 0)
}
