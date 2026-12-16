import assert from 'node:assert/strict'
import { compressed, full, tracer } from './foundation-progress-wire.mjs'

const words = {
  vi: {
    bytes: 'Theo số byte đã nhận.', items: 'Theo số mục đã tải.',
    greeting: 'Khám phá thế giới của NeON.', fetching: 'Đang tải thế giới',
    preparing: 'Sắp sẵn sàng, vui lòng chờ thêm một chút',
    slow: 'Việc tải đang chậm hơn dự kiến.',
  },
  en: {
    bytes: 'Based on bytes received.', items: 'Based on items loaded.',
    greeting: 'Explore NeON’s world.', fetching: 'Loading the world',
    preparing: 'Almost ready. Please wait a little longer.',
    slow: 'Loading is taking longer than expected.',
  },
}

// Compute independently from the observed manifest and received chunks, not
// from app-side percentage helpers. No growing list of Three loader callbacks.
export function recount(loading) {
  const required = loading.assets.filter(asset => asset.required)
  const urls = required.map(a => a.url).sort()
  const known = urls.includes(tracer) ? [tracer] : urls.includes(full) ? [full] : [...compressed].sort()
  assert.deepEqual(urls, known)
  assert.equal(new Set(loading.assets.map(a => a.id)).size, loading.assets.length)
  const items = known[0] === tracer
  let total = 0, loaded = 0
  for (const item of required) {
    assert.equal(item.url, item.id)
    assert.ok(Number.isInteger(item.receivedBytes) && item.receivedBytes >= 0)
    if (!items) {
      assert.ok(item.bytes > 0 && item.receivedBytes <= item.bytes)
      loaded += item.receivedBytes
      total += item.bytes
    } else {
      if (item.status === 'complete') loaded++
      total++
    }
  }
  const percent = Math.floor(100 * loaded / total)
  assert.equal(loading.totalItems, required.length)
  assert.equal(loading.completedItems, required.filter(a => a.status === 'complete').length)
  assert.ok(required.every(a => !a.fromCache), 'Network fixture may not claim application cache credit')
  assert.equal(loading.basis, items ? 'items' : 'bytes')
  assert.equal(loading.loaded, loaded)
  assert.equal(loading.total, total)
  assert.equal(loading.percent, percent)
  return { loaded, total, percent }
}

function definition(l) {
  return l.assets.map(({ id, url, bytes, required, hash, sceneIds, variant }) =>
    ({ id, url, bytes, required, hash, sceneIds, variant }))
}

export function checkTrace(proof, requestOrder) {
  const { events, visible, live, bodies } = proof.trace
  assert.ok(events.length && visible.length && live.length, 'Captured runtime and visible load milestones')
  assert.deepEqual(proof.foreign, [], 'No remote resources')
  assert.deepEqual(proof.requests, requestOrder, 'No duplicate, late, or license requests')
  assert.deepEqual(proof.http.map(row => row.url), requestOrder, 'Every expected response was observed')
  for (const row of proof.http) {
    assert.equal(row.released, row.length)
    assert.ok(!row.timedOut && !row.error && row.complete, row.url + ': stream completed')
  }
  assert.deepEqual(bodies.map(body => body.url), requestOrder, 'Native stream or JSON reader for each transfer')
  for (const [i, body] of bodies.entries()) {
    assert.ok(body.finished > 0, 'Reader finished: ' + body.url)
    if (body.url !== tracer) assert.equal(body.total, proof.http[i].length)
  }
  const byGeneration = new Map()
  let bodyIndex = 0
  for (const event of events) {
    const l = event.loading
    if (!l) continue
    const counters = recount(l)
    const manifest = definition(l)
    for (const item of manifest) {
      const actual = proof.http.find(row => row.url === item.url)
      assert.ok(actual, 'Every manifest entry requested')
      if (item.url !== tracer) {
        assert.equal(item.bytes, actual.length)
        assert.equal(item.hash, actual.sha256)
      }
    }
    if (!byGeneration.has(l.generation)) {
      const transfers = bodies.slice(bodyIndex, bodyIndex + manifest.length)
      bodyIndex += manifest.length
      assert.deepEqual(transfers.map(t => t.url), manifest.map(asset => asset.url))
      byGeneration.set(l.generation, { manifest, transfers, last: 0, samples: [] })
    }
    const group = byGeneration.get(l.generation)
    for (const [index, asset] of l.assets.entries()) {
      const body = group.transfers[index]
      if (asset.url === tracer) {
        if (asset.status === 'complete') assert.ok(body.finished <= event.at)
      } else if (asset.receivedBytes) {
        const read = body.reads.find(r => r.cumulative === asset.receivedBytes)
        assert.ok(read && read.at <= event.at, 'Credited bytes must already have been read')
      }
    }
    assert.deepEqual(manifest, group.manifest, 'Frozen manifest within generation')
    assert.ok(counters.loaded >= group.last, 'No regression before a new generation')
    group.last = counters.loaded
    group.samples.push({ at: event.at, ...counters })
    if (l.phase === 'ready') {
      assert.ok(l.assets.filter(a => a.required).every(a => a.status === 'complete'))
      assert.equal(l.percent, 100)
      assert.ok(event.draws > 0 && event.frameCount > 0, 'No ready without drawing')
    }
  }
  for (const group of byGeneration.values()) {
    let base = 0
    for (const transfer of group.transfers) {
      if (transfer.url === tracer) continue
      for (const chunk of transfer.reads) {
        assert.ok(group.samples.some(s => s.loaded === base + chunk.cumulative && s.at >= chunk.at),
          'Every native reader result is credited')
      }
      base += transfer.total
    }
  }
  const last = new Map()
  for (const row of visible) {
    const group = byGeneration.get(row.generation)
    assert.ok(group, 'Known generation for every visible progress value')
    assert.equal(row.max, 100)
    assert.equal(row.percent, row.value + '%')
    assert.ok(row.value >= (last.get(row.generation) ?? 0))
    last.set(row.generation, row.value)
    const sample = group.samples.findLast(s => s.percent === row.value && s.at <= row.at)
    assert.ok(sample, 'Visible progress corresponds to measured bytes/items: ' + JSON.stringify(row))
    row.recomputed = { loaded: sample.loaded, total: sample.total, percent: sample.percent }
  }
  for (const notice of live) assert.doesNotMatch(notice.text, /[0-9]+\s*%/, 'No percentage spam in live region')
  proof.audit = { generations: byGeneration.size, runtimeSamples: events.length,
    visibleSamples: visible.length, liveAnnouncements: live.length }
}

export function checkScreen(frame, options = {}) {
  const { ui, loading } = frame
  const text = words[ui.locale]
  assert.ok(text && ui.screen && ui.progress, 'Loader and progress rendered')
  assert.equal(ui.progress.max, 100)
  assert.equal(ui.progress.value, loading.percent)
  assert.equal(ui.percent, loading.percent + '%')
  assert.equal(ui.basis, text[loading.basis])
  assert.ok(ui.progress.description.includes('loading-basis'))
  assert.equal(ui.progress.label, text.fetching)
  assert.equal(ui.statusRole, 'status')
  assert.equal(ui.phase, loading.phase)
  assert.equal(ui.step, loading.step)
  assert.equal(ui.generation, loading.generation)
  assert.equal(ui.barBasis, loading.basis)
  assert.ok(ui.stepText.length > 0)
  assert.equal(ui.ornamentHidden, 'true')
  assert.equal(ui.images, 0, 'No source image substituted for the ornament')
  if (frame.paused || frame.reducedMotion) assert.equal(ui.moving, 0, 'Static ornament when motion is off')
  if (options.greeting) {
    assert.ok(ui.screen.includes(text.greeting) && ui.screen.includes(text.fetching))
  }
  assert.equal(ui.slowFlag, loading.slow)
  if (options.slow) {
    assert.equal(loading.slow, options.slow)
    assert.ok(ui.slow?.includes(text.slow) && ui.notice.includes(text.slow))
    assert.ok(ui.slow.includes(ui.stepText.replace(/[.]$/, '')), 'Slow notice names current work')
  }
  if (options.preparing) {
    assert.equal(loading.percent, 100)
    assert.equal(loading.phase, 'preparing')
    assert.equal(loading.step, 'compile')
    assert.ok(ui.screen.includes(text.preparing))
    assert.notEqual(frame.loadPhase, 'ready')
    assert.equal(frame.frameCount, 0)
    assert.equal(frame.native.draws, 0)
    assert.ok(frame.native.blockedChecks > 0 && frame.native.readyChecks > 0)
  }
}

export function checkReady(frame, expected) {
  assert.equal(frame.loadPhase, 'ready')
  assert.equal(frame.lifecycle, 'ready')
  assert.equal(frame.loading.phase, 'ready')
  assert.equal(frame.loading.percent, 100)
  assert.equal(frame.specimen, expected)
  assert.equal(frame.ui.screen, null)
  assert.equal(frame.owners, expected === 'lab' ? 1 : 0)
  assert.ok(frame.frameCount > 0 && frame.native.draws > 0)
  assert.equal(frame.activeRenderers, 1)
  assert.equal(frame.ui.canvasCount, 1)
  assert.equal(frame.ui.failures, 0)
  if (frame.native.releasedAt) assert.ok(frame.native.firstDraw >= frame.native.releasedAt)
}
