import assert from 'node:assert/strict'

export const qualities = ['full', 'low']
export const materials = ['authored-pbr', 'authored-transmission']
export const scenario = 'lab-active'
export const protocol = Object.freeze({
  version: 1, scenario, warmupMs: 3000, activeMs: 20000, ambientMs: 20000,
  path: 'p = (1 - cos(2π × min(elapsed / 20000, 1))) / 2; stationary p=0',
  light: 'lit', target: 'all', distance: 'far', codec: 'baseline',
  viewport: { width: 1280, height: 960 }, dpr: 1,
  rank: 'nearest rank: sorted[ceil(n × p) - 1]',
  fps: '1000 × (frameCount - 1) / (endMs - startMs)',
})

export function parseMeasurement(args) {
  const flags = new Map()
  for (let i = 0; i < args.length; i++) {
    const option = args[i]
    assert.ok(['--scenario', '--quality', '--material', '--sample', '--guard', '--profile', '--aggregate', '--headed'].includes(option),
      'Unsupported measurement option')
    assert.ok(!flags.has(option), 'Repeated measurement option')
    if (['--guard', '--profile', '--aggregate', '--headed'].includes(option)) flags.set(option, true)
    else flags.set(option, args[++i])
  }
  const headed = flags.delete('--headed')
  if (flags.has('--guard') || flags.has('--aggregate') || flags.has('--profile')) {
    assert.equal(flags.size, 1, 'A guard, profile or aggregate is a separate command')
    return { mode: flags.keys().next().value.slice(2), headed }
  }
  const quality = flags.get('--quality')
  const material = flags.has('--material') ? flags.get('--material') : materials[0]
  const sample = flags.has('--sample') ? flags.get('--sample') : '1'
  assert.equal(flags.get('--scenario'), scenario, 'Expected --scenario lab-active')
  assert.ok(qualities.includes(quality), 'Expected --quality full|low')
  assert.ok(materials.includes(material), 'Expected --material authored-pbr|authored-transmission')
  assert.ok(['1','2','3'].includes(sample), 'Expected --sample 1|2|3')
  return { mode: 'sample', scenario, quality, material, sample: Number(sample), headed }
}

function nonnegative(n, key) {
  assert.ok(Number.isFinite(n) && n >= 0, key + ' must be a non-negative, finite number')
  return n
}

function positive(n, key) {
  assert.ok(Number.isFinite(n) && n > 0, key + ' must be a positive, finite number')
  return n
}

function close(a, b, label, tolerance = 1e-5) {
  assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance,
    label + ': observed ' + a + ', expected ' + b)
}

export function distribution(samples) {
  if (!samples.length) return null
  const sorted = samples.map(x => nonnegative(x, 'sample')).sort((a, b) => a - b)
  return {
    n: sorted.length, p50: sorted[Math.ceil(.50 * sorted.length) - 1],
    p95: sorted[Math.ceil(.95 * sorted.length) - 1], min: sorted[0], max: sorted.at(-1),
  }
}

// Recompute from timestamps, not from reported per-run percentiles. Never trim
// outliers, omit the slowest runs, count the first point as an interval, or
// conflate the presentation cadence with GPU execution.
export function summariseIntervals(intervalsMs) {
  assert.ok(intervalsMs.length, 'At least two accepted frames required')
  const sum = intervalsMs.reduce((total, value) => total + positive(value, 'frame interval'), 0)
  const stats = distribution(intervalsMs)
  return {
    durationMs: sum, intervals: intervalsMs.length,
    p50Ms: stats.p50, p95Ms: stats.p95, maxMs: stats.max,
    fps: intervalsMs.length * 1000 / sum,
  }
}

export function checkWindow(window, key) {
  const { frames, intervalsMs, startMs, endMs, durationMs, frameCount } = window
  assert.equal(frameCount, frames.length, key + ' frame count')
  assert.equal(intervalsMs.length, frames.length - 1, key + ' interval count')
  assert.ok(durationMs >= protocol[key + 'Ms'], 'Short ' + key + ' window')
  nonnegative(startMs, key + ' start')
  close(startMs, frames[0].timeMs, key + ' first timestamp')
  close(endMs, frames.at(-1).timeMs, key + ' last timestamp')
  const independent = summariseIntervals(intervalsMs)
  for (const label of ['p50Ms','p95Ms','fps','durationMs']) close(window[label], independent[label], key + ' ' + label)
  for (let index = 0; index < frames.length; index++) {
    const frame = frames[index]
    if (index > 0) close(frame.timeMs - frames[index - 1].timeMs, intervalsMs[index - 1], key + ' interval')
    for (const field of ['triangles','calls']) {
      positive(frame[field], field)
      assert.ok(Number.isSafeInteger(frame[field]), 'Fractional renderer count')
    }
    if (frame.gpuMs !== null) positive(frame.gpuMs, 'GPU duration')
    const t = Math.min(1, (frame.timeMs - startMs) / protocol.activeMs)
    const expectedProgress = key === 'active' ? (1 - Math.cos(2 * Math.PI * t)) / 2 : 0
    close(frame.progress, expectedProgress, key + ' camera path')
  }
  const progress = distribution(frames.map(frame => frame.progress))
  if (key === 'active') assert.ok(progress.max >= .95, 'No useful coverage of rear view')
  return {
    ...independent, progress,
    gpuMs: distribution(frames.flatMap(frame => frame.gpuMs === null ? [] : [frame.gpuMs])),
    calls: distribution(frames.map(frame => frame.calls)),
    triangles: distribution(frames.map(frame => frame.triangles)),
  }
}

export function checkMeasurement(result) {
  assert.equal(result.version, 1)
  assert.equal(result.status, 'complete', result.reason || 'Runtime did not complete the sample')
  const summaries = {}
  for (const phase of ['warmup', 'active', 'ambient']) summaries[phase] = checkWindow(result[phase], phase)
  assert.deepEqual(result.warmup.frames.at(-1), result.active.frames[0], 'Warm-up boundary frame')
  assert.deepEqual(result.active.frames.at(-1), result.ambient.frames[0], 'Ambient boundary frame')
  const gpu = result.gpu
  assert.equal(typeof gpu.supported, 'boolean')
  for (const name of ['disjointCount', 'submitted', 'received', 'discarded', 'unresolved']) {
    assert.ok(Number.isSafeInteger(gpu[name]) && gpu[name] >= 0, 'Invalid GPU query accounting: ' + name)
  }
  const successful = new Set()
  for (const name of ['warmup', 'active', 'ambient']) {
    for (const frame of result[name].frames) if (frame.gpuMs !== null) successful.add(frame.timeMs)
  }
  if (!gpu.supported) {
    assert.equal(successful.size, 0, 'GPU samples without hardware timer support')
    assert.equal(gpu.submitted, 0)
  }
  assert.equal(successful.size, gpu.received, 'Invalid GPU query result count')
  assert.equal(gpu.received + gpu.discarded + gpu.unresolved, gpu.submitted, 'Lost GPU query')
  if (gpu.disjointCount) assert.equal(successful.size, 0, 'Disjoint times must be rejected')
  return summaries
}

export function checkTexture(map) {
  if (map.storage === null) {
    assert.equal(map.estimatedBytes, null, 'No byte estimate for an unrecognised texture')
    return
  }
  assert.equal(map.storage, 'RGBA8')
  const { width, height, generateMipmaps } = map
  assert.ok([width, height].every(n => Number.isSafeInteger(n) && n > 0), 'Invalid texture dimensions')
  assert.equal(typeof generateMipmaps, 'boolean')
  const levels = generateMipmaps ? 1 + Math.floor(Math.log2(Math.max(width, height))) : 1
  const dim = (value, level) => Math.max(1, Math.floor(value / 2 ** level))
  let estimate = 0
  for (let i = 0; i < levels; i++) estimate += 4 * dim(width, i) * dim(height, i)
  assert.equal(map.mipLevels, levels)
  assert.equal(map.estimatedBytes, estimate, 'Texture storage estimate does not include the expected mip chain')
}

export function checkSnapshot(snapshot, candidate, expected) {
  assert.equal(snapshot.version, 1)
  assert.equal(snapshot.specimen, 'lab')
  assert.equal(snapshot.quality, candidate.quality)
  assert.equal(snapshot.materialVariant, candidate.material)
  assert.equal(snapshot.inspectionTarget, protocol.target)
  assert.equal(snapshot.inspectionLight, protocol.light)
  assert.equal(snapshot.inspectionDistance, protocol.distance)
  assert.equal(snapshot.assetCodec, protocol.codec)
  assert.equal(snapshot.asset.codec, protocol.codec)
  assert.equal(snapshot.asset.variant, candidate.quality)
  for (const name of ['path','bytes','sha256']) assert.equal(snapshot.asset[name], expected[name])
  assert.equal(snapshot.labStats.meshes, expected.meshes)
  assert.equal(snapshot.labStats.skins, expected.skins)
  assert.equal(snapshot.labStats.mappedMaterials, expected.meshes)
  positive(snapshot.labStats.triangles, 'authored triangles')
  close(snapshot.cameraProgress, 0, 'comparison pose')
  for (const name of ['cameraMatrix','projectionMatrix']) {
    assert.ok(snapshot[name].length === 16 && snapshot[name].every(Number.isFinite), 'Invalid ' + name)
  }
  assert.ok(snapshot.worldLights.length > 0, 'No world lights')
  for (const name of ['width','height','drawingWidth','drawingHeight','dpr']) positive(snapshot.viewport[name], name)
  for (const name of ['calls','triangles','geometries','textures']) positive(snapshot.renderer[name], name)
  for (const name of ['geometryCount','textureCount']) positive(snapshot.resources[name], name)
  if (snapshot.resources.geometryBytes !== null) positive(snapshot.resources.geometryBytes, 'geometryBytes')
  const { textures, materials: surfaces, assumptions } = snapshot.resources
  assert.ok(textures.length > 0 && assumptions?.length, 'Missing texture assumptions')
  assert.equal(textures.length, snapshot.resources.textureCount)
  for (const map of textures) checkTexture(map)
  const estimate = textures.some(t => t.estimatedBytes === null) ? null : textures.reduce((sum,t) => sum + t.estimatedBytes, 0)
  assert.equal(snapshot.resources.textureBytes, estimate, 'Texture storage total')
  const transmission = surfaces.find(surface => surface.meshes.includes('crystal_0'))?.transmission
  close(transmission, candidate.material === 'authored-transmission' ? .65 : 0, 'actual transmission')
  const timing = snapshot.timing
  const stages = ['startMs','transferStartMs','verifyStartMs','decodeStartMs','compileStartMs','drawStartMs','firstDrawMs','usableMs']
  const values = stages.map(stage => nonnegative(timing[stage], stage))
  for (let i = 1; i < values.length; i++) assert.ok(values[i] >= values[i - 1], 'Out of order: ' + stages[i])
  assert.equal(timing.files.length, 1, 'Unexpected dependencies for baseline lab')
  assert.equal(timing.files[0].url, expected.path)
  assert.equal(timing.files[0].receivedBytes, expected.bytes)
  return {
    manifestSHA256: expected.sha256, assetBytes: expected.bytes, generation: timing.generation,
    transferMs: timing.verifyStartMs - timing.transferStartMs,
    verifyToDecodeMs: timing.decodeStartMs - timing.verifyStartMs,
    parseAndOwnMs: nonnegative(snapshot.asset.parseMs, 'parse'),
    decodeAndSetupMs: timing.compileStartMs - timing.decodeStartMs,
    prepareAndCompileMs: timing.drawStartMs - timing.compileStartMs,
    firstDrawSubmissionMs: timing.firstDrawMs - timing.drawStartMs,
    firstDrawFromNavigationMs: timing.firstDrawMs, usableFromNavigationMs: timing.usableMs,
  }
}

// These are intentionally limited to properties expected to match across
// geometry/material candidates. Resource inventories belong to each candidate.
export function sceneKey(snapshot) {
  const { cameraPose, cameraMatrix, projectionMatrix, cameraFov, worldLights, exposure, viewport } = snapshot
  return { cameraPose, cameraMatrix, projectionMatrix, cameraFov, worldLights, exposure, viewport }
}
