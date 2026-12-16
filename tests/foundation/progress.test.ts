// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PerspectiveCamera, Scene, type WebGLRenderer } from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { LabScene } from '../../src/foundation/lab/LabScene'
import { AssetSession, type AssetManifestEntry, type LoadState } from '../../src/foundation/loading/AssetSession'
import { computeProgress, freezeManifest } from '../../src/foundation/loading/progress'
import { compileForDraw } from '../../src/foundation/runtime/RuntimeController'
import { ResourcePool } from '../../src/foundation/runtime/ResourcePool'
import { loadGltf, readVerifiedPayload } from '../../src/foundation/runtime/loadGltf'
import { labAsset } from '../../src/foundation/config/labManifest'

// Three payload bytes: "abc".
const piece = {
  id: 'shared', url: '/piece', sceneIds: ['study'], bytes: 3, required: true, variant: 'full',
  hash: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
} satisfies AssetManifestEntry
const deco = { ...piece, id: 'detail', url: '/detail', required: false }
const openSessions: AssetSession[] = []

function open(entries: readonly AssetManifestEntry[] = [piece], generation = 1, options = {}) {
  const controller = new AbortController()
  const history: LoadState[] = []
  const attempt = { signal: controller.signal, generation, current: () => true }
  const progress = new AssetSession(entries, attempt, state => history.push(state), options)
  openSessions.push(progress)
  return { controller, progress, history, attempt, session: { signal: controller.signal, progress, pool: new ResourcePool() } }
}

afterEach(() => {
  for (const session of openSessions.splice(0)) session.dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('fixed transfer accounting', () => {
  it('merges shared IDs, freezes nested authoring data and cannot discover a new denominator halfway', () => {
    const mutable = { ...piece, sceneIds: ['one'] }
    const files = [mutable, { ...piece, sceneIds: ['two'] }]
    const { progress } = open(files)
    const initial = progress.snapshot
    mutable.bytes = 99
    mutable.sceneIds.push('late')
    files.pop()
    expect(Object.isFrozen(initial.assets[0].sceneIds)).toBe(true)
    expect(initial.assets[0].sceneIds).toEqual(['one', 'two'])
    expect(progress.begin('unknown')).toBe(false)
    expect(progress.complete('late', true)).toBe(false)
    expect(progress.snapshot).toBe(initial)
    expect(progress.begin(piece.id)).toBe(true)
    expect(progress.received(piece.id, 2)).toBe(true)
    expect(progress.received(piece.id, 2)).toBe(false)
    expect(progress.received(piece.id, 1)).toBe(false)
    expect(progress.received(piece.id, NaN)).toBe(false)
    expect(progress.snapshot).toMatchObject({ basis: 'bytes', loaded: 2, total: 3, percent: 66, totalItems: 1 })
    expect(initial.loaded).toBe(0)
    expect(() => freezeManifest([piece, { ...piece, hash: 'different' }])).toThrow('Conflicting')
    expect(() => freezeManifest([{ ...piece, bytes: -1 }])).toThrow('Invalid')
  })

  it.each([0, undefined])('uses whole items when even one required length is %s', bytes => {
    const { progress } = open([piece, { ...deco, bytes, required: true }])
    progress.begin(piece.id)
    progress.received(piece.id, 3)
    expect(progress.snapshot).toMatchObject({ basis: 'items', total: 2, loaded: 0, percent: 0 })
    progress.complete(piece.id)
    expect(progress.snapshot.percent).toBe(50)
    progress.begin(deco.id)
    progress.complete(deco.id)
    expect(progress.snapshot).toMatchObject({ total: 2, loaded: 2, percent: 100 })
    expect(progress.decoding()).toBe(true)
  })

  it('never rounds an incomplete payload up to 100%', () => {
    const { progress } = open([{ ...piece, bytes: 1000 }])
    progress.begin(piece.id)
    progress.received(piece.id, 999)
    expect(progress.snapshot.percent).toBe(99)
    expect(progress.complete(piece.id)).toBe(false)
    expect(progress.snapshot.phase).toBe('error')
    expect(progress.decoding()).toBe(false)
  })

  it('credits cached payload only once, reports optional failure once and still requires a draw', () => {
    const { progress } = open([piece, { ...deco, bytes: undefined }])
    progress.begin(deco.id)
    expect(progress.fail(deco.id)).toBe(true)
    expect(progress.fail(deco.id)).toBe(false)
    expect(progress.complete(piece.id, true)).toBe(true)
    expect(progress.complete(piece.id, true)).toBe(false)
    expect(progress.snapshot).toMatchObject({
      basis: 'bytes', loaded: 3, total: 3, percent: 100, completedItems: 1, totalItems: 1,
      warningIds: [deco.id], phase: 'transferring',
    })
    expect(progress.snapshot.assets[1].status).toBe('failed')
    expect(progress.decoding()).toBe(true)
    expect(progress.preparing()).toBe(true)
    expect(progress.drawn()).toBe(false)
    expect(progress.compiled()).toBe(true)
    expect(progress.drawn()).toBe(true)
    expect(progress.snapshot).toMatchObject({ phase: 'ready', step: null, warningIds: [deco.id] })
    expect(progress.fail()).toBe(false)
  })

  it('keeps 0/0 explicitly empty, with no invented transfers, through decode, compile and first frame', () => {
    const { progress, history } = open([])
    expect(computeProgress([])).toMatchObject({ basis: 'items', percent: 100, loaded: 0, total: 0 })
    expect(progress.snapshot.phase).toBe('queued')
    expect(progress.preparing()).toBe(false)
    expect(progress.drawn()).toBe(false)
    progress.decoding()
    progress.preparing()
    expect(progress.snapshot.step).toBe('compile')
    progress.compiled()
    expect(progress.snapshot).toMatchObject({ phase: 'preparing', step: 'draw' })
    progress.drawn()
    expect(history.map(state => state.phase)).toEqual(['decoding', 'preparing', 'preparing', 'ready'])
  })

  it('cannot turn a failed required item or a canceled generation into a successful retry', () => {
    const old = open()
    old.progress.begin(piece.id)
    expect(old.progress.decoding()).toBe(false)
    expect(old.progress.fail(piece.id)).toBe(true)
    expect(old.progress.complete(piece.id, true)).toBe(false)
    expect(old.progress.snapshot.phase).toBe('error')
    const retry = open([piece], 2)
    expect(retry.progress.snapshot).toMatchObject({ generation: 2, loaded: 0, completedItems: 0, warningIds: [] })
    retry.progress.complete(piece.id, true)
    retry.progress.decoding()
    retry.progress.preparing()
    retry.controller.abort()
    expect(retry.progress.compiled()).toBe(false)
    expect(retry.progress.drawn()).toBe(false)
    const retired = open([piece], 3)
    retired.attempt.current = () => false
    expect(retired.progress.complete(piece.id, true)).toBe(false)
    expect(retired.history).toEqual([])
    const latest = open([piece], 4)
    expect(latest.progress.snapshot).toMatchObject({ generation: 4, percent: 0, phase: 'queued' })
  })

  it('times only real inactivity, then shares one preparation deadline across hash, decode and compile', () => {
    vi.useFakeTimers()
    const { progress } = open()
    progress.begin(piece.id)
    vi.advanceTimersByTime(7_999)
    expect(progress.snapshot.slow).toBeNull()
    progress.received(piece.id, 1)
    vi.advanceTimersByTime(7_999)
    progress.received(piece.id, 1)
    expect(progress.snapshot.slow).toBeNull()
    vi.advanceTimersByTime(1)
    expect(progress.snapshot.slow).toBe('stalled')
    progress.received(piece.id, 3)
    progress.verifying(piece.id)
    expect(progress.snapshot).toMatchObject({ percent: 100, slow: null, step: 'verify' })
    vi.advanceTimersByTime(5_000)
    progress.complete(piece.id)
    progress.decoding()
    vi.advanceTimersByTime(10_000)
    progress.preparing()
    vi.advanceTimersByTime(4_999)
    expect(progress.snapshot.slow).toBeNull()
    vi.advanceTimersByTime(1)
    expect(progress.snapshot).toMatchObject({ phase: 'preparing', percent: 100, step: 'compile', slow: 'preparing' })
    progress.compiled()
    progress.drawn()
    expect(progress.snapshot.slow).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('honors configurable thresholds and cancels pending notifications on abort or disposal', () => {
    vi.useFakeTimers()
    const { progress, controller, history } = open([piece], 1, { stalledMs: 30, preparingMs: 50 })
    vi.advanceTimersByTime(30)
    expect(progress.snapshot.slow).toBe('stalled')
    progress.complete(piece.id, true)
    vi.advanceTimersByTime(50)
    expect(progress.snapshot.slow).toBe('preparing')
    controller.abort()
    const count = history.length
    progress.dispose()
    const other = open()
    other.progress.dispose()
    vi.advanceTimersByTime(60_000)
    expect(vi.getTimerCount()).toBe(0)
    expect(history).toHaveLength(count)
    expect(other.history).toEqual([])
  })
})

describe('payload reader', () => {
  it('reports actual cumulative chunks even when Content-Length is misleading', async () => {
    const { history, session, progress } = open()
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.of(97))
        controller.enqueue(Uint8Array.of(98, 99))
        controller.close()
      },
    })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { headers: { 'Content-Length': '1' } })))
    const bytes = await readVerifiedPayload(piece, session)
    expect(new TextDecoder().decode(bytes)).toBe('abc')
    expect(history.map(s => s.loaded)).toEqual([0, 1, 3, 3, 3])
    expect(history.map(s => s.percent)).toEqual([0, 33, 100, 100, 100])
    expect(history.at(-2)).toMatchObject({ step: 'verify', completedItems: 0 })
    expect(progress.snapshot).toMatchObject({ percent: 100, completedItems: 1, phase: 'transferring' })
    expect(progress.snapshot.assets[0]).toMatchObject({ status: 'complete', fromCache: false, receivedBytes: 3 })
  })

  it('verifies warm bytes, never fetching or double-crediting a cache hit', async () => {
    const transport = vi.fn()
    vi.stubGlobal('fetch', transport)
    const { progress, session } = open()
    const cachedBytes = new Map([[piece.hash, Uint8Array.of(97, 98, 99).buffer]])
    await readVerifiedPayload(piece, { ...session, cachedBytes })
    expect(progress.snapshot).toMatchObject({ loaded: 3, total: 3, percent: 100 })
    expect(progress.snapshot.assets[0]).toMatchObject({ receivedBytes: 0, fromCache: true, status: 'complete' })
    const retry = open()
    cachedBytes.set(piece.hash, Uint8Array.of(97, 98, 0).buffer)
    await expect(readVerifiedPayload(piece, { ...retry.session, cachedBytes })).rejects.toThrow('integrity')
    expect(retry.progress.snapshot).toMatchObject({ phase: 'error', loaded: 0, completedItems: 0 })
    expect(transport).not.toHaveBeenCalled()
  })

  it.each([
    ['ab', 200, 'Incomplete'], ['abcd', 200, 'Oversized'], ['bad', 200, 'integrity'], ['', 404, '404'],
  ] as const)('rejects %s (HTTP %i) without ever reporting ready', async (body, status, error) => {
    vi.stubGlobal('fetch', async () => new Response(body, { status }))
    const { session, progress } = open()
    await expect(readVerifiedPayload(piece, session)).rejects.toThrow(error)
    expect(progress.snapshot).toMatchObject({ phase: 'error', completedItems: 0 })
    expect(progress.snapshot.assets[0].status).toBe('failed')
    expect(progress.decoding()).toBe(false)
  })

  it('cancels a still-open response even when a custom transport ignores the signal', async () => {
    const cancel = vi.fn()
    const stream = new ReadableStream({ start(c) { c.enqueue(Uint8Array.of(97)) }, cancel })
    vi.stubGlobal('fetch', async () => new Response(stream))
    const controller = new AbortController()
    const attempt = { signal: controller.signal, current: () => true, generation: 4 }
    const progress = new AssetSession([piece], attempt, state => {
      if (state.loaded === 1) controller.abort()
    })
    openSessions.push(progress)
    await expect(readVerifiedPayload(piece, {
      signal: controller.signal, pool: new ResourcePool(), progress,
    })).rejects.toMatchObject({ name: 'AbortError' })
    expect(cancel).toHaveBeenCalledOnce()
    expect(stream.locked).toBe(false)
    expect(progress.snapshot.completedItems).toBe(0)
  })

  it('counts the real Draco file, wrapper and WASM exactly once and revokes both URLs if parsing fails', async () => {
    const manifest = LabScene.manifest('full', 'draco')
    expect(manifest.map(file => file.url.split('/').at(-1))).toEqual([
      'lab-draco.glb', 'draco_wasm_wrapper.js', 'draco_decoder.wasm',
    ])
    const { progress, session } = open(manifest)
    const transport = vi.fn(async (url: string) => {
      const data = await readFile(new URL('../../public' + url, import.meta.url))
      return new Response(Uint8Array.from(data))
    })
    vi.stubGlobal('fetch', transport)
    const parse = vi.spyOn(GLTFLoader.prototype, 'parseAsync').mockRejectedValue(new Error('parse failed'))
    const path = vi.spyOn(DRACOLoader.prototype, 'setDecoderPath')
    const dispose = vi.spyOn(DRACOLoader.prototype, 'dispose')
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    await expect(loadGltf({ ...labAsset('draco'), codec: 'draco' }, session, () => {
      expect(progress.snapshot).toMatchObject({ completedItems: 3, totalItems: 3, percent: 100 })
      progress.decoding()
    })).rejects.toThrow('parse failed')
    expect(transport.mock.calls.map(call => call[0])).toEqual(manifest.map(file => file.url))
    expect(progress.snapshot.total).toBe(manifest.reduce((sum, entry) => sum + entry.bytes, 0))
    expect(parse).toHaveBeenCalledOnce()
    const manager = (path.mock.contexts[0] as DRACOLoader).manager
    const objects = manifest.slice(1).map(entry => manager.resolveURL(entry.url))
    expect(objects.every(url => url.startsWith('blob:'))).toBe(true)
    expect(new Set(objects).size).toBe(2)
    expect(revoke.mock.calls.map(call => call[0])).toEqual(objects)
    expect(dispose).toHaveBeenCalledOnce()
    expect(session.pool.ownerCount).toBe(0)
  })
})

function shaders(parallel = true) {
  const status = { complete: false, linked: true, lost: false }
  const compile = vi.fn()
  const driver = {
    LINK_STATUS: 0x8B82, isContextLost: () => status.lost,
    getExtension: () => parallel ? { COMPLETION_STATUS_KHR: 0x91B1 } : null,
    getProgramParameter: vi.fn((_program: unknown, parameter: number) =>
      parameter === 0x91B1 ? status.complete : status.linked),
  }
  const renderer = {
    compile, getContext: () => driver, info: { programs: [{ program: {} }, { program: {} }] },
  } as unknown as WebGLRenderer
  const controller = new AbortController()
  const start = () => compileForDraw(renderer, new Scene(), new PerspectiveCamera(), controller.signal)
  return { status, compile, driver, controller, start }
}

describe('compile before the first frame', () => {
  it('waits for actual completion without a visible-tab RAF; then checks both links', async () => {
    vi.useFakeTimers()
    const { start, driver, status, compile } = shaders()
    const done = vi.fn()
    const pending = start().then(done)
    await vi.advanceTimersByTimeAsync(32)
    expect(compile).toHaveBeenCalledOnce()
    expect(done).not.toHaveBeenCalled()
    expect(driver.getProgramParameter.mock.calls.every(([, flag]) => flag === 0x91B1)).toBe(true)
    status.complete = true
    await vi.advanceTimersByTimeAsync(16)
    await pending
    expect(done).toHaveBeenCalledOnce()
    expect(driver.getProgramParameter.mock.calls.filter(([, flag]) => flag === driver.LINK_STATUS)).toHaveLength(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('checks link success without the parallel extension and refuses a bad link', async () => {
    const { start, driver, status } = shaders(false)
    await start()
    expect(driver.getProgramParameter.mock.calls.every(([, flag]) => flag === driver.LINK_STATUS)).toBe(true)
    status.linked = false
    await expect(start()).rejects.toThrow('Shader link failed')
  })

  it('retires pending driver checks synchronously with the canceled generation', async () => {
    vi.useFakeTimers()
    const { start, controller, driver } = shaders()
    const remove = vi.spyOn(controller.signal, 'removeEventListener')
    const pending = start()
    expect(vi.getTimerCount()).toBe(1)
    controller.abort()
    expect(vi.getTimerCount()).toBe(0)
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function))
    vi.advanceTimersByTime(500)
    expect(driver.getProgramParameter).toHaveBeenCalledOnce()
  })

  it('does not draw or leave a timer when WebGL is lost mid-compile', async () => {
    vi.useFakeTimers()
    const { start, status } = shaders()
    const pending = expect(start()).rejects.toThrow('Context lost during compile')
    status.lost = true
    vi.advanceTimersByTime(16)
    await pending
    expect(vi.getTimerCount()).toBe(0)
  })
})
