// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { GpuTimer } from '../../src/foundation/diagnostics/gpuTimer'
import {
  activeLab, collectFrameMetrics, countFrame, isMeasurementView, measurementLocation,
  SlowHint, StartupTiming, summarizeFrames, type DrawProbe, type MeasurementSnapshot,
} from '../../src/foundation/diagnostics/metrics'
import { describeResources, readHeap } from '../../src/foundation/diagnostics/resources'
import { AssetSession } from '../../src/foundation/loading/AssetSession'

afterEach(() => { vi.useRealTimers() })

const lab: Parameters<typeof activeLab>[0] = {
  specimen: 'lab', quality: 'full', loadPhase: 'ready', lifecycle: 'ready', mode: 'explore',
  paused: false, hidden: false, reducedMotion: false, pendingQuality: null, hold: false, journey: null,
}

describe('production measurement boundary and active-only slow hint', () => {
  it('requires the exact local preview URL, production, and a single explicit selector', () => {
    const url = 'http://127.0.0.1:4175/foundation.html?measure=lab-active'
    expect(measurementLocation(new URL(url + '&locale=en&material=authored-transmission'), true)).toBe(true)
    expect(measurementLocation(new URL(url), false)).toBe(false)
    expect(isMeasurementView()).toBe(false)
    for (const other of [
      url.replace('127.0.0.1', 'example.org'), url.replace('4175', '4176'), url.replace('http:', 'https:'),
      url.replace('foundation.html', 'index.html'), url.split('?')[0], url + '&measure=lab-active', url + '-test',
    ]) expect(measurementLocation(new URL(other), true)).toBe(false)
  })

  it('requires two consecutive slow windows, not a transient stall or exactly 30 fps', () => {
    const hint = new SlowHint()
    for (let i = 0; i <= 20; i++) expect(hint.sample(100 * i, true)).toBe(false)
    for (let i = 1; i <= 60; i++) expect(hint.sample(2000 + 2000 * i / 60, true)).toBe(false)
    for (let i = 1; i < 40; i++) expect(hint.sample(4000 + 100 * i, true)).toBe(false)
    expect(hint.sample(8000, true)).toBe(true)
    expect(hint.sample(8016, true)).toBe(true)
    expect(hint.sample(8020, false)).toBe(false)
  })

  it('extends each window to twelve intervals at very low fps and drops interrupted evidence', () => {
    const hint = new SlowHint()
    for (let i = 0; i < 24; i++) expect(hint.sample(500 * i, true)).toBe(false)
    hint.sample(12000, false)
    for (let i = 0; i < 24; i++) expect(hint.sample(20000 + 500 * i, true)).toBe(false)
    expect(hint.sample(32000, true)).toBe(true)
    expect(hint.sample(NaN, true)).toBe(false)
  })

  it('excludes blocked modes and suppresses a dismissed hint for the document, not the next visit', () => {
    const hint = new SlowHint()
    const visit = document.implementation.createHTMLDocument('')
    expect(hint.eligible(lab, visit, false)).toBe(true)
    expect(hint.eligible(lab, visit, true)).toBe(false)
    const changes: Partial<typeof lab>[] = [
      { paused: true }, { hidden: true }, { reducedMotion: true }, { loadPhase: 'transfer' },
      { loadPhase: 'preparing' }, { loadPhase: 'error' }, { mode: 'reading' }, { mode: 'menu' },
      { hold: true }, { pendingQuality: 'low' }, { specimen: 'tracer' }, { quality: 'low' },
      { journey: {} as NonNullable<typeof lab.journey> },
    ]
    for (const change of changes) expect(hint.eligible({ ...lab, ...change }, visit, false)).toBe(false)
    hint.dismiss(visit)
    expect(new SlowHint().eligible(lab, visit, false)).toBe(false)
    expect(new SlowHint().eligible(lab, document.implementation.createHTMLDocument(''), false)).toBe(true)
    expect(lab.quality).toBe('full')
  })
})

describe('startup marks and actual asset inventory', () => {
  it('observes a real AssetSession without promoting 100% payload to usable or merging generations', () => {
    const timing = new StartupTiming()
    const manifest = [{ id: 'lab', url: '/lab.glb', required: true, sceneIds: ['lab'], bytes: 4,
      variant: 'full', hash: 'a'.repeat(64) }]
    let now = 10
    const session = new AssetSession(manifest, {
      generation: 8, current: () => true, signal: new AbortController().signal,
    }, state => timing.observe(state, ++now))
    timing.observe(session.snapshot, now)
    session.begin('lab')
    session.received('lab', 4)
    timing.ready(12)
    const partial = timing.snapshot()
    expect(partial.usableMs).toBeNull()
    session.verifying('lab')
    session.complete('lab')
    session.decoding()
    session.preparing()
    session.compiled()
    session.drawn()
    timing.ready(19)
    timing.ready(22)
    timing.observe({ ...session.snapshot, generation: 9 }, 40)
    expect(timing.snapshot()).toEqual({
      generation: 8, startMs: 10, transferStartMs: 11, verifyStartMs: 13,
      decodeStartMs: 15, compileStartMs: 16, drawStartMs: 17, firstDrawMs: 18, usableMs: 19,
      files: [{ url: '/lab.glb', fromCache: false, receivedBytes: 4,
        transferStartMs: 11, verifyStartMs: 13, verifiedMs: 14 }],
    })
    expect(partial.files[0].verifiedMs).toBeNull()
  })

  it('counts shared geometry and mipmapped maps once, preserving the actual crystal material', () => {
    const geometry = new THREE.BufferGeometry()
    const interleaved = new THREE.InterleavedBuffer(new Float32Array(18), 6)
    geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(interleaved, 3, 0))
    geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(interleaved, 3, 3))
    geometry.setIndex([0, 1, 2])
    geometry.morphAttributes.position = [new THREE.BufferAttribute(new Float32Array(9), 3)]
    const map = new THREE.Texture()
    map.image = { width: 4, height: 2 }
    const material = new THREE.MeshPhysicalMaterial({ name: 'crystal', transmission: .65, map, roughnessMap: map })
    const root = new THREE.Group().add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material))
    const report = describeResources(root)
    expect(report).toMatchObject({ geometryCount: 1, geometryBytes: 114, textureCount: 1, textureBytes: 44 })
    expect(report.materials[0].transmission).toBe(.65)
    expect(report.textures[0]).toMatchObject({
      bindings: ['crystal.map', 'crystal.roughnessMap'], mipLevels: 3, width: 4, height: 2, storage: 'RGBA8',
    })
    map.generateMipmaps = false
    expect(describeResources(root).textureBytes).toBe(32)
    map.type = THREE.FloatType
    expect(describeResources(root).textureBytes).toBeNull()
    expect(report.assumptions.join(' ')).toContain('Not a measurement of VRAM')
    material.dispose()
    map.dispose()
    geometry.dispose()
  })

  it('does not invent heap values', () => {
    const heap = (usedJSHeapSize: number) => readHeap({ memory: { usedJSHeapSize } } as unknown as Performance)
    expect(readHeap({} as Performance)).toBeNull()
    expect(heap(0)).toBeNull()
    expect(heap(NaN)).toBeNull()
    expect(heap(12345)).toBe(12345)
  })
})

function queryFixture() {
  const flags = { disjoint: false, available: false, result: 7500000 }
  const api = {
    QUERY_RESULT_AVAILABLE: 4, QUERY_RESULT: 5, CURRENT_QUERY: 6,
    getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }),
    getParameter: () => flags.disjoint, getQuery: () => null, createQuery: () => ({}),
    beginQuery: vi.fn(), endQuery: vi.fn(), deleteQuery: vi.fn(),
    getQueryParameter: vi.fn((_query: unknown, key: number) => key === 4 ? flags.available : flags.result),
  }
  return { flags, api, gl: api as unknown as WebGL2RenderingContext }
}
const noGpu = { getExtension: () => null } as unknown as WebGL2RenderingContext

describe('full-pass counters and asynchronous GPU queries', () => {
  it('collects only available query results, converts ns to ms and discards the whole disjoint batch', () => {
    const { flags, api, gl } = queryFixture()
    const timer = new GpuTimer(gl)
    const a = { gpuMs: null }, b = { gpuMs: null }
    timer.draw(a, () => {})
    timer.collect()
    expect(api.getQueryParameter.mock.calls.map(pair => pair[1])).toEqual([4])
    expect(a.gpuMs).toBeNull()
    flags.available = true
    timer.draw(b, () => {})
    expect(a.gpuMs).toBe(7.5)
    flags.disjoint = true
    timer.collect()
    expect([a.gpuMs, b.gpuMs]).toEqual([null, null])
    expect(timer.close()).toMatchObject({ disjointCount: 1, submitted: 2, received: 0, discarded: 2 })
    timer.close()
    expect(api.deleteQuery).toHaveBeenCalledTimes(2)
  })

  it('caps in-flight queries, never blocks drawing, and releases even an incomplete queue', () => {
    const { api, gl } = queryFixture()
    const timer = new GpuTimer(gl)
    const draw = vi.fn()
    for (let i = 0; i < 20; i++) timer.draw({ gpuMs: null }, draw)
    expect(draw).toHaveBeenCalledTimes(20)
    expect(timer.close()).toMatchObject({ submitted: 16, unresolved: 16, skipped: 4, received: 0 })
    expect(api.deleteQuery).toHaveBeenCalledTimes(16)
  })

  it('resets once across multiple passes and restores the prior policy after an exception', () => {
    const counts = { calls: 80, triangles: 900 }
    const info = { render: counts, autoReset: true, reset: vi.fn(() => { counts.calls = counts.triangles = 0 }) }
    const renderer = { info } as unknown as Pick<THREE.WebGLRenderer, 'info'>
    const frame = { calls: 0, triangles: 0, timeMs: 10, progress: 0, gpuMs: null }
    const { api, gl } = queryFixture()
    const timer = new GpuTimer(gl)
    countFrame(renderer, () => {
      expect(info.autoReset).toBe(false)
      counts.calls += 10; counts.triangles += 50
      counts.calls += 12; counts.triangles += 55
    }, { timer, frame })
    expect(info.reset).toHaveBeenCalledTimes(1)
    expect(frame).toMatchObject({ calls: 22, triangles: 105 })
    expect(info.autoReset).toBe(true)
    info.autoReset = false
    expect(() => countFrame(renderer, () => { throw Error('draw') }, { timer, frame })).toThrow('draw')
    expect(info.autoReset).toBe(false)
    expect(api.endQuery).toHaveBeenCalledTimes(2)
    timer.close()
    expect(api.deleteQuery).toHaveBeenCalledTimes(2)
  })
})

function sample(gl = noGpu) {
  const before = { nowMs: 1 } as MeasurementSnapshot
  return collectFrameMetrics({ gl, before, snapshot: () => ({ ...before, nowMs: 43002 }) })
}
function submit(_progress: number, { frame, timer }: DrawProbe) {
  timer.draw(frame, () => { frame.calls = 12; frame.triangles = 500 })
}

describe('bounded render callback consumer', () => {
  it('uses raw intervals, nearest rank and interval count, not a clamped clock or frame count', () => {
    const raw = [0, 10, 30, 60, 1060].map(timeMs => ({ timeMs, progress: 0, calls: 1, triangles: 1, gpuMs: null }))
    expect(summarizeFrames(raw)).toMatchObject({
      intervalsMs: [10, 20, 30, 1000], p50Ms: 20, p95Ms: 1000, fps: 4000 / 1060,
    })
    expect(summarizeFrames([])).toMatchObject({ fps: null, p50Ms: null, p95Ms: null, durationMs: null })
  })

  it('preserves every interval across warm-up, the full cosine path, and a separate stationary window', async () => {
    vi.useFakeTimers()
    const run = sample()
    for (let now = 2; now <= 43002; now += 250) run.tick(now, submit)
    const { warmup, active, ambient, status, gpu, after } = await run.result
    expect(status).toBe('complete')
    expect(warmup.durationMs).toBe(3000)
    expect(active).toMatchObject({ durationMs: 20000, fps: 4, frameCount: 81 })
    expect(ambient).toMatchObject({ durationMs: 20000, fps: 4, frameCount: 81 })
    expect(active.frames[0]).toBe(warmup.frames.at(-1))
    expect(ambient.frames[0]).toBe(active.frames.at(-1))
    expect(active.frames[40].progress).toBe(1)
    expect(active.frames[20].progress).toBeCloseTo(.5)
    expect(ambient.frames.every(f => f.progress === 0 && f.gpuMs === null && f.calls > 0)).toBe(true)
    expect(gpu).toMatchObject({ supported: false, reason: 'unsupported' })
    expect(after?.nowMs).toBe(43002)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stops submitting draws during the finite GPU tail and releases pending queries', async () => {
    const { api, gl } = queryFixture()
    const run = sample(gl)
    const render = vi.fn(submit)
    for (let t = 0; t <= 44000; t += 500) run.tick(t, render)
    const receipt = await run.result
    expect(receipt.status).toBe('complete')
    expect(receipt.ambient.endMs).toBe(43000)
    expect(render).toHaveBeenCalledTimes(87)
    expect(receipt.gpu.unresolved).toBe(16)
    expect(api.deleteQuery).toHaveBeenCalledTimes(16)
  })

  it('retains interrupted partial evidence, discards duplicates and clears its deadline', async () => {
    vi.useFakeTimers()
    const run = sample()
    run.tick(10, submit)
    run.abort('hidden')
    run.abort('ignored')
    run.tick(20, submit)
    const answer = await run.result
    expect(answer).toMatchObject({ status: 'error', reason: 'hidden', after: null, warmup: { frameCount: 1 } })
    expect(vi.getTimerCount()).toBe(0)
    const other = sample()
    vi.advanceTimersByTime(60000)
    expect((await other.result).reason).toBe('timeout')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not certify a missing draw, nonmonotonic clock, exception or skipped path', async () => {
    const empty = sample(), duplicate = sample(), failed = sample(), skipped = sample()
    empty.tick(0, () => {})
    duplicate.tick(1, submit)
    duplicate.tick(1, submit)
    expect(() => failed.tick(0, () => { throw new Error('renderer') })).toThrow('renderer')
    for (const now of [0, 3000, 23000]) skipped.tick(now, submit)
    const results = await Promise.all([empty.result, duplicate.result, failed.result, skipped.result])
    expect(results.map(r => r.reason)).toEqual(['empty-draw', 'invalid-raf', 'draw-failed', 'incomplete-path'])
  })
})
