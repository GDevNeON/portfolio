import assert from 'node:assert/strict'
import { lstat, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { profileIdentity } from './foundation-measure-profile.mjs'
import { sha } from './foundation-measure-static.mjs'
import {
  checkMeasurement, checkSnapshot, distribution, materials, protocol, qualities, sceneKey, summariseIntervals,
} from './foundation-measure-statistics.mjs'

export function candidateId({ quality, material, sample }) {
  assert.ok(qualities.includes(quality) && materials.includes(material) && [1,2,3].includes(sample))
  return quality + '-' + material + '-s' + sample
}

function pooled(rows, phase) {
  const windows = rows.map(row => row.measurement[phase])
  const frames = windows.flatMap(window => window.frames)
  const intervals = windows.flatMap(window => window.intervalsMs)
  return {
    pooled: summariseIntervals(intervals),
    perRun: windows.map(({ durationMs, frameCount, p50Ms, p95Ms, fps }) => ({ durationMs, frameCount, p50Ms, p95Ms, fps })),
    runFPS: distribution(windows.map(window => window.fps)),
    renderer: {
      calls: distribution(frames.map(frame => frame.calls)),
      triangles: distribution(frames.map(frame => frame.triangles)),
    },
    gpuMs: distribution(frames.flatMap(frame => frame.gpuMs === null ? [] : [frame.gpuMs])),
    gpuMissingFrames: frames.filter(frame => frame.gpuMs === null).length,
  }
}

function startup(rows, phase) {
  return rows.map(row => {
    const { durations, network } = row[phase]
    return {
      ...durations,
      httpBodyBytes: network.httpBodyBytes, labHttpBodyBytes: network.labHttpBodyBytes,
      encodedBodyBytes: network.encodedBodyBytes, decodedBodyBytes: network.decodedBodyBytes,
      browserTransferSize: network.browserTransferSize, labDelivery: network.labDelivery,
    }
  })
}

export function requireMatrix(rows) {
  const runs = new Map()
  let reference
  for (const row of rows) {
    const key = candidateId(row.options)
    assert.ok(!runs.has(key), 'Duplicate successful sample: ' + key + '; refusing to pick winners')
    const comparison = {
      sourceIdentity: row.sourceIdentity, buildIdentity: row.buildIdentity, head: row.source.head,
      profile: row.profile.identity, protocol: row.protocol, cache: row.cachePolicy,
      camera: sceneKey(row.measurement.before), crystal: row.images.crystal.pose,
    }
    if (!reference) reference = comparison
    else assert.deepEqual(comparison, reference, 'Hardware, camera, light, build or measurement policy differs: ' + key)
    runs.set(key, row)
  }
  const groups = []
  for (const quality of qualities) for (const material of materials) {
    const entries = [1,2,3].map(sample => {
      const key = candidateId({ quality, material, sample })
      assert.ok(runs.has(key), 'Missing completed sample ' + key)
      return runs.get(key)
    })
    groups.push({ quality, material, entries })
  }
  return groups
}

async function checkedBytes(file) {
  const info = await lstat(file)
  assert.ok(info.isFile() && !info.isSymbolicLink(), 'Expected a regular evidence file')
  return readFile(file)
}

async function verifyInput(row, directory, inventory) {
  assert.deepEqual(row.protocol, protocol)
  assert.equal(row.status, 'complete')
  assert.equal(row.exitCode, 0)
  assert.equal(row.options.scenario, protocol.scenario)
  assert.equal(row.completedSourceIdentity, row.sourceIdentity)
  assert.equal(row.completedBuildIdentity, row.buildIdentity)
  assert.equal(row.profile.identity, profileIdentity(row.profile.device, row.profile.browser))
  assert.equal(row.hidden, false)
  assert.deepEqual(row.errors, [])
  assert.deepEqual(row.summary, checkMeasurement(row.measurement))
  const expected = inventory.variants[row.options.quality]
  for (const key of ['cold','warm']) {
    const leg = row[key]
    assert.deepEqual(leg.durations, checkSnapshot(leg.snapshot, row.options, expected))
    assert.deepEqual(sceneKey(leg.snapshot), sceneKey(row.measurement.before))
  }
  for (const leg of [row.measurement.before, row.measurement.after]) {
    checkSnapshot(leg, row.options, expected)
    assert.deepEqual(sceneKey(leg), sceneKey(row.warm.snapshot))
  }
  for (const [key,file] of [['overview','overview-p0-lit.png'], ['crystal','crystal-p0-near-lit.png']]) {
    assert.equal(row.images[key].file, file)
    const bytes = await checkedBytes(path.join(directory, file))
    assert.equal(row.images[key].sha256, sha(bytes), 'Comparison image mismatch')
  }
}

// Resolve once, from closed receipts only. No subprocesses, retries, directory
// watchers, fastest-run selection or averaging per-run percentiles.
export async function aggregateRuns(folder, receipt, inventory) {
  const inputs = receipt.inputs = [], records = []
  const entries = await readdir(folder, { withFileTypes: true })
  for (const entry of entries.sort((a,b) => a.name.localeCompare(b.name))) {
    if (!/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z-lab-active-(full|low)-authored-(pbr|transmission)-s[123]$/.test(entry.name)) continue
    assert.ok(entry.isDirectory() && !entry.isSymbolicLink())
    const dir = path.join(folder, entry.name)
    const bytes = await checkedBytes(path.join(dir, 'receipt.json'))
    const row = JSON.parse(bytes)
    const input = { directory: entry.name, receiptSHA256: sha(bytes), status: row.status }
    inputs.push(input)
    if (row.status !== 'complete') { input.excluded = 'not complete'; continue }
    if (row.buildIdentity !== receipt.buildIdentity || row.sourceIdentity !== receipt.sourceIdentity ||
      row.options.headed !== receipt.options.headed || row.source.head !== receipt.source.head) {
      input.excluded = 'different revision, bundle or browser mode'; continue
    }
    assert.equal(entry.name, row.timestamp.replaceAll(':','-') + '-lab-active-' + candidateId(row.options))
    await verifyInput(row, dir, inventory)
    records.push({ ...row, directory: entry.name })
  }

  const matrix = requireMatrix(records)
  receipt.profile = records[0].profile
  receipt.candidates = matrix.map(({ quality, material, entries }) => {
    const { resources, labStats, asset } = entries[0].measurement.before
    for (const row of entries) {
      assert.deepEqual(row.measurement.before.resources, resources)
      assert.deepEqual(row.measurement.before.labStats, labStats)
      assert.equal(row.measurement.before.asset.sha256, asset.sha256)
    }
    return {
      quality, material, assetSHA256: asset.sha256, labStats, resources,
      active: pooled(entries, 'active'), ambient: pooled(entries, 'ambient'),
      cold: startup(entries, 'cold'), warm: startup(entries, 'warm'),
      windows: entries.map(row => ({
        sample: row.options.sample, receipt: row.directory + '/receipt.json',
        overview: row.directory + '/' + row.images.overview.file,
        crystal: row.directory + '/' + row.images.crystal.file,
        heap: row.heap, gpu: row.measurement.gpu,
      })),
    }
  })
  receipt.notes = [
    'Each candidate pools all intervals from three separate, equal-policy runs. FPS uses all intervals / all elapsed seconds.',
    'Frames are not patched across runs. Warm-up is never included. Null GPU data remains unavailable.',
    'Compare saved PNGs at the same angles; quantitative data is not a visual sign-off.',
  ]
}
