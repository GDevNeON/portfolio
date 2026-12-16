import assert from 'node:assert/strict'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { appRoot } from './foundation-paths.mjs'
import { annex, full } from './foundation-progress-wire.mjs'

export const low = '/foundation/lab/lab-low.glb'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

function inspectAnnex(data, declaration) {
  assert.equal(data.readUInt32LE(4), 2)
  assert.equal(data.toString('ascii', 16, 20), 'JSON')
  const model = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  assert.ok(model.buffers.every(row => !row.uri) && (model.images ?? []).every(row => !row.uri),
    'Embedded assets only')
  const triangles = model.meshes.flatMap(mesh => mesh.primitives).reduce((sum, primitive) => {
    assert.equal(primitive.mode ?? 4, 4)
    return sum + model.accessors[primitive.indices ?? primitive.attributes.POSITION].count / 3
  }, 0)
  const report = {
    rootName: model.nodes[model.scenes[model.scene].nodes[0]].name,
    objectIds: model.nodes.map(node => node.name).sort(),
    materialSlots: model.materials.map(material => material.name).sort(),
    textureBytes: (model.images ?? []).reduce((total, image) => total + model.bufferViews[image.bufferView].byteLength, 0),
    meshes: model.meshes.length, triangles,
  }
  for (const [key, found] of Object.entries(report)) assert.deepEqual(found, declaration[key], key)
  return report
}

export async function studyFiles() {
  const variants = async name => {
    const doc = JSON.parse(await readFile(
      path.join(appRoot, 'src/foundation/config', name + '-assets.json'), 'utf8'))
    assert.equal(doc.version, 1)
    assert.equal(doc.status, 'study')
    if (name === 'annex') assert.deepEqual(Object.keys(doc.variants).sort(), ['detail', 'full', 'low'])
    return doc.variants
  }
  const a = await variants('lab'), b = await variants('annex')
  const entries = [a.full, a.low, b.full, b.low, b.detail]
  const manifest = []
  for (const [index, url] of [full, low, annex.full, annex.low, annex.detail].entries()) {
    const file = path.resolve(appRoot, 'public', '.' + url)
    assert.ok((await lstat(file)).isFile() && !path.relative(file, await realpath(file)))
    const bytes = await readFile(file)
    const { path: declared, bytes: size, sha256 } = entries[index]
    assert.equal(declared, url)
    assert.equal(bytes.length, size)
    assert.equal(hash(bytes), sha256)
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
    assert.equal(bytes.readUInt32LE(8), bytes.length)
    const structure = index >= 2 ? inspectAnnex(bytes, entries[index]) : undefined
    manifest.push({ path: url, bytes: size, sha256, structure })
  }
  assert.equal(new Set(manifest.map(item => item.sha256)).size, manifest.length, 'Distinct study objects')
  return manifest
}

const near = (x, y) => Math.abs(x - y) < 1e-7
export function verifyPose(frame, name) {
  assert.equal(frame.lifecycle, 'ready', name + ': current renderer remains usable')
  assert.equal(frame.loadPhase, 'ready')
  assert.equal(frame.renderers, 1)
  assert.equal(frame.canvasCount, 1)
  assert.ok(frame.frame > 0 && frame.calls > 0 && frame.triangles > 0, name + ': drawn geometry')
  for (const matrix of [frame.matrix, frame.projection]) {
    assert.ok(matrix?.length === 16 && matrix.every(Number.isFinite), name + ': finite matrix')
  }
  assert.ok(frame.p >= 0 && frame.p <= 1 && frame.target >= 0 && frame.target <= 1)
  const { position, target } = frame.pose
  const delta = position.map((item, i) => item - target[i])
  const length = Math.hypot(...delta)
  for (let i = 0; i < 3; i++) {
    assert.ok(near(frame.matrix[12 + i], position[i]), name + ': rendered eye')
    assert.ok(near(frame.matrix[8 + i], delta[i] / length), name + ': rendered look direction')
  }
}

export function atBarrier(frame, position = .2) {
  assert.equal(frame.p, position, 'Clamped to last valid position')
  assert.equal(frame.target, position, 'Discard any remaining impulse')
}

export function fixed(before, after) {
  atBarrier(before, before.p)
  atBarrier(after, before.p)
  assert.deepEqual(after.pose, before.pose, 'Pose did not drift')
  assert.deepEqual(after.matrix, before.matrix, 'World camera did not drift')
  if (after.viewport.width === before.viewport.width && after.viewport.height === before.viewport.height) {
    assert.deepEqual(after.projection, before.projection, 'No lens drift at a fixed viewport')
  }
}

function recount(state, manifest) {
  const required = state.assets.filter(asset => asset.required)
  assert.equal(required.length, 1, 'Only one required neighboring payload')
  const file = required[0]
  const expected = manifest.find(item => item.path === file.url)
  assert.ok(expected && expected.path !== annex.detail)
  assert.equal(file.bytes, expected.bytes)
  assert.equal(file.hash, expected.sha256)
  const total = expected.bytes
  const loaded = file.fromCache ? total : file.receivedBytes
  assert.ok(Number.isInteger(loaded) && loaded >= 0 && loaded <= total)
  assert.equal(state.total, total, 'Optional detail never expands denominator')
  assert.equal(state.loaded, loaded)
  assert.equal(state.basis, 'bytes')
  assert.equal(state.percent, Math.floor(100 * loaded / total))
  return { url: file.url, loaded, total, percent: state.percent }
}

export function checkWait(frame, expectedSize, expectedReceived) {
  const { ui, journey } = frame
  assert.equal(journey.status, 'waiting')
  assert.equal(ui.status, 'waiting')
  assert.ok(ui.text.includes(ui.lang === 'en' ? 'A moment before the journey continues' :
    'Chờ một chút để tiếp tục hành trình'))
  assert.equal(ui.max, 100)
  const next = journey.direction === 1 ? 2 : 1
  assert.equal(ui.label, ui.lang === 'en' ? 'Section ' + next + ' progress' : 'Tiến độ chặng ' + next)
  assert.equal(journey.loading.total, expectedSize)
  assert.equal(journey.loading.loaded, expectedReceived)
  assert.equal(ui.value, Math.floor(100 * expectedReceived / expectedSize))
  assert.equal(ui.percent, ui.value + '%')
  assert.ok(ui.description?.split(/\s+/).includes('journey-basis') && ui.basis)
  assert.match(ui.basis, /byte/i)
}

export function checkAvailable(frame) {
  assert.equal(frame.journey.status, 'available')
  assert.equal(frame.ui.status, 'available')
  const en = frame.ui.lang === 'en'
  const expected = frame.journey.direction === 1
    ? en ? 'Section 2 is ready.' : 'Chặng 2 đã sẵn sàng.'
    : en ? 'You can return to section 1.' : 'Đã có thể trở lại chặng 1.'
  assert.ok(frame.ui.text.includes(expected), 'Explain availability: ' + expected)
}

export function inspectRun(proof, manifest) {
  const { trace, transport } = proof
  assert.deepEqual(proof.foreign, [], 'No remote dependencies')
  assert.equal(proof.requests[0], full, 'Required initial study first')
  const budget = manifest.reduce((n, f) => n + f.bytes, 0)
  const counts = {}
  for (const url of proof.requests) {
    assert.ok(manifest.some(f => f.path === url), 'No speculative production or undeclared fetches: ' + url)
    counts[url] = (counts[url] ?? 0) + 1
  }
  assert.equal(counts[full], 1, 'No second GET for the lab')
  for (const row of proof.http) {
    assert.ok(!row.error && !row.timedOut && row.complete && row.length === row.released, row.url + ' transfer')
    const expected = manifest.find(f => f.path === row.url)
    assert.equal(row.sha256, expected.sha256)
    assert.equal(row.length, expected.bytes)
    const received = row.corruptedSha256 ?? row.sha256
    assert.ok(trace.digests.some(d => d.hash === received), 'Native SHA covers transmitted bytes: ' + row.url)
  }
  const samples = []
  let peak = 0, highWater = 0
  for (const event of trace.states) {
    const r = event.residency
    if (r) {
      assert.equal(r.cacheLimit, budget, 'The bound comes from the finite study manifest')
      const held = [...new Set(r.cachedHashes)]
      assert.equal(held.length, r.cachedHashes.length, 'One copy per verified payload')
      assert.equal(r.cacheBytes, held.reduce((sum, hash) => {
        const file = manifest.find(row => row.sha256 === hash)
        assert.ok(file, 'An undeclared payload was retained')
        return sum + file.bytes
      }, 0))
      assert.ok(r.cacheBytes >= 0 && r.cacheBytes <= r.cacheLimit, 'Bounded byte cache')
      assert.ok(r.activeTransfers >= 0 && r.activeTransfers <= r.peakTransfers && r.peakTransfers <= 2)
      peak = Math.max(peak, r.peakTransfers)
      highWater = Math.max(highWater, r.cacheBytes)
    }
    const l = event.journey?.loading
    if (l) samples.push({ at: event.at, ...recount(l, manifest) })
  }
  assert.ok(peak >= 1 && highWater > 0, 'Observed transfer and cache activity')
  for (const item of trace.visible) {
    assert.equal(item.max, 100)
    assert.equal(item.percent, item.value + '%')
    const sample = samples.findLast(s => s.at <= item.at && s.percent === item.value)
    assert.ok(sample, 'Visible percentage backed by observed bytes: ' + JSON.stringify(item))
    item.source = sample
  }
  assert.deepEqual(trace.failures, [], 'No blank frame or camera drift')
  const batches = trace.windows.flatMap(interval => interval.frames)
  if (!proof.reduced) assert.ok(batches.length > 0, 'Observed native WebGL draws')
  const reads = transport.bodies.filter(row => row.finished)
  assert.deepEqual(reads.map(body => body.url).sort(), [...proof.requests].sort(), 'Every request read once')
  for (const body of reads) {
    const expected = manifest.find(f => f.path === body.url)
    assert.equal(body.total, expected.bytes, 'Stream length ' + body.url)
  }
  proof.audit = {
    counts, peak, highWater, budget, transferSamples: samples.length, visible: trace.visible.length,
    drawnBatches: batches.length,
    minForeground: batches.length ? Math.min(...batches.map(row => row[5])) : null,
    minLumaRange: batches.length ? Math.min(...batches.map(row => row[6])) : null,
    finishedStreams: reads.length, verifiedDigests: trace.digests.filter(row => row.url).length,
  }
}
