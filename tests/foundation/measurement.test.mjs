// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  checkMeasurement, checkSnapshot, checkTexture, checkWindow, distribution, parseMeasurement,
  protocol, qualities, materials, summariseIntervals,
} from '../../scripts/foundation-measure-statistics.mjs'
import { requireMatrix } from '../../scripts/foundation-measure-aggregate.mjs'
import { requestKey } from '../../scripts/foundation-measure-static.mjs'
import { describeProfile } from '../../scripts/foundation-measure-profile.mjs'

// Deliberately small synthetic series for arithmetic and rejection paths only.
// They never touch a browser, system inventory, the application or receipt files.
function windowOf(phase, start) {
  const interval = protocol[phase + 'Ms'] / 4
  const frames = [0,1,2,3,4].map(i => ({
    timeMs: start + i * interval,
    progress: phase === 'active' ? [0,.5,1,.5,0][i] : 0,
    calls: 9, triangles: 170, gpuMs: null,
  }))
  return {
    frames, intervalsMs: Array(4).fill(interval), frameCount: frames.length,
    startMs: start, endMs: frames.at(-1).timeMs, durationMs: interval * 4,
    p50Ms: interval, p95Ms: interval, fps: 1000 / interval,
  }
}
const sample = () => ({
  version: 1, status: 'complete',
  warmup: windowOf('warmup', 0), active: windowOf('active', 3000), ambient: windowOf('ambient', 23000),
  gpu: { supported: false, disjointCount: 0, submitted: 0, received: 0, discarded: 0, unresolved: 0 },
})

describe('measurement runner arithmetic', () => {
  it('uses nearest rank and elapsed intervals, never averages instantaneous FPS', () => {
    const raw = [80, 10, 10, 10]
    expect(summariseIntervals(raw)).toEqual({
      durationMs: 110, intervals: 4, p50Ms: 10, p95Ms: 80, maxMs: 80, fps: 4000 / 110,
    })
    expect(raw).toEqual([80, 10, 10, 10])
    expect(distribution(Array.from({ length: 20 }, (_, i) => 20 - i)).p95).toBe(19)
  })

  it('keeps long frames, rejects zero, missing and non-finite data', () => {
    expect(summariseIntervals([3, 5, 800]).p95Ms).toBe(800)
    for (const input of [[], [0], [-1], [Infinity], [NaN]]) expect(() => summariseIntervals(input)).toThrow()
    expect(distribution([])).toBeNull()
  })

  it('recomputes every interval and rejects a short, stationary or tampered active run', () => {
    const window = windowOf('active', 0)
    expect(checkWindow(window, 'active').intervals).toBe(4)
    expect(() => checkWindow({ ...window, durationMs: 19999 }, 'active')).toThrow()
    expect(() => checkWindow({ ...window, p95Ms: 0 }, 'active')).toThrow()
    expect(() => checkWindow(windowOf('ambient', 0), 'active')).toThrow()
    window.frames[1].timeMs++
    expect(() => checkWindow(window, 'active')).toThrow()
  })

  it('requires an unbroken 3+20+20 s sequence with real draws and no camera travel in ambient', () => {
    expect(checkMeasurement(sample()).ambient.gpuMs).toBeNull()
    const first = sample()
    first.ambient = windowOf('ambient', 23001)
    expect(() => checkMeasurement(first)).toThrow(/boundary/)
    const moved = sample()
    moved.ambient.frames[1].progress = .1
    expect(() => checkMeasurement(moved)).toThrow(/camera/)
    const empty = sample()
    empty.warmup.frames[1].calls = 0
    expect(() => checkMeasurement(empty)).toThrow()
  })

  it('does not recycle disjoint or unsupported queries as GPU samples', () => {
    const run = sample()
    run.active.frames[2].gpuMs = 1.4
    expect(() => checkMeasurement(run)).toThrow()
    run.gpu = { ...run.gpu, supported: true, submitted: 2, received: 1, unresolved: 1 }
    expect(checkMeasurement(run).active.gpuMs).toMatchObject({ n: 1, p50: 1.4 })
    run.gpu.disjointCount++
    expect(() => checkMeasurement(run)).toThrow(/Disjoint/)
    run.active.frames[2].gpuMs = null
    run.gpu = { ...run.gpu, received: 0, discarded: 2, unresolved: 0 }
    expect(checkMeasurement(run).active.gpuMs).toBeNull()
  })

  it('independently checks RGBA8 mip chains, including non-square and unknown storage', () => {
    const map = { storage: 'RGBA8', width: 5, height: 2, mipLevels: 3, generateMipmaps: true, estimatedBytes: 52 }
    expect(() => checkTexture(map)).not.toThrow()
    expect(() => checkTexture({ ...map, estimatedBytes: 40 })).toThrow()
    expect(() => checkTexture({ ...map, generateMipmaps: false, mipLevels: 1, estimatedBytes: 40 })).not.toThrow()
    expect(() => checkTexture({ storage: null, estimatedBytes: null })).not.toThrow()
    expect(() => checkTexture({ storage: null, estimatedBytes: 0 })).toThrow()
  })

  it('rejects camera metadata that does not match the requested quality', () => {
    expect(() => checkSnapshot({ version: 1, specimen: 'lab', quality: 'full' }, { quality: 'low' }, {})).toThrow()
  })
})

describe('finite, comparable and local only', () => {
  const args = ['--scenario','lab-active','--quality','low']
  it('selects exactly one sample and only allows the planned commands', () => {
    expect(parseMeasurement(args)).toMatchObject({ sample: 1, quality: 'low', material: 'authored-pbr' })
    expect(parseMeasurement([...args,'--material','authored-transmission','--sample','3']).sample).toBe(3)
    for (const extra of [['--quality','full'], ['--sample','4'], ['--sample'], ['--material','custom'],
      ['--port','80'], ['--url','external'], ['--profile'], ['--aggregate']]) {
      expect(() => parseMeasurement([...args,...extra])).toThrow()
    }
    expect(parseMeasurement(['--guard']).mode).toBe('guard')
    expect(() => parseMeasurement(['--guard','--profile'])).toThrow()
    expect(() => parseMeasurement(['--guard',...args])).toThrow()
    expect(parseMeasurement(['--profile']).mode).toBe('profile')
    expect(parseMeasurement(['--aggregate']).mode).toBe('aggregate')
  })

  it('rejects unrelated hosts, private paths, alternate schemes and traversal attempts', () => {
    const route = (url, method = 'GET', host = '127.0.0.1:4175') => requestKey(method, host, url)
    expect(route('/foundation.html?measure=lab-active')).toBe('/foundation.html')
    expect(route('/foundation/fonts/spectral/spectral-v15-600-vietnamese.woff2')).not.toBeNull()
    expect(route('/foundation/lab/lab-full.glb')).not.toBeNull()
    for (const url of ['/../.env','/%2e%2e/x','/assets/../index.html','//external','http://example.org/foundation.html',
      '/assets/foundation-foo.js?foo','/assets\\foundation-foo.js','/foundation.html?measure=lab-active&src=x',
      '/foundation/review/sources/private.jpg','/foundation/review/proposals/A03/wide.png']) {
      expect(route(url)).toBeNull()
    }
    expect(route('/foundation.html','POST')).toBeNull()
    expect(route('/foundation.html','GET','other:4175')).toBeNull()
  })

  it('never promotes a model label, Wi-Fi interface or an emulated viewport into target evidence', () => {
    const profile = describeProfile({ model: 'G500s', activePhysicalMedia: ['Wi-Fi'] }, { headless: true })
    expect(profile.targetEvidence).toBe(false)
    expect(profile.targetVerified).toBe(false)
    expect(profile.transport).toMatch(/loopback/)
  })

  it('requires all twelve unique samples and rejects a device, build or camera change', () => {
    const rows = qualities.flatMap(quality => materials.flatMap(material => [1,2,3].map(sample => ({
      options: { quality, material, sample }, source: { head: 'revision' }, sourceIdentity: 'source',
      buildIdentity: 'dist', profile: { identity: 'same-machine' }, protocol,
      measurement: { before: { cameraFov: 40 } }, images: { crystal: { pose: [1,2,3] } },
    }))))
    expect(requireMatrix(rows).map(group => group.entries.length)).toEqual([3,3,3,3])
    expect(() => requireMatrix(rows.slice(1))).toThrow(/Missing/)
    expect(() => requireMatrix([...rows,rows[0]])).toThrow(/Duplicate/)
    for (const patch of [{ profile: { identity: 'different' } }, { buildIdentity: 'other' },
      { measurement: { before: { cameraFov: 49 } } }, { images: { crystal: { pose: [1,2,4] } } }]) {
      expect(() => requireMatrix([{ ...rows[0], ...patch }, ...rows.slice(1)])).toThrow()
    }
  })
})
