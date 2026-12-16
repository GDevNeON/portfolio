// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RecoveryCoordinator, type FailureReason, type RecoveryAttempt } from '../../src/foundation/runtime/lifecycle'
import { RuntimeController } from '../../src/foundation/runtime/RuntimeController'
import { LabScene } from '../../src/foundation/lab/LabScene'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

describe('RecoveryCoordinator', () => {
  it('joins callers before synchronous failures, distinguishes a second failure and clears it on success', async () => {
    const work = vi.fn<(ticket: RecoveryAttempt) => Promise<FailureReason | null>>()
      .mockResolvedValueOnce('webgl-unavailable')
      .mockResolvedValueOnce('webgl-unavailable')
      .mockResolvedValueOnce(null)
    const phases: string[] = []
    const owner = new RecoveryCoordinator(work, state => phases.push(state.lifecycle))
    expect(owner.state.lifecycle).toBe('idle')
    expect(await owner.load()).toBe(false)
    expect(owner.state).toEqual({ lifecycle: 'failed', failureReason: 'webgl-unavailable', retryFailed: false })
    const retry = owner.retry()
    expect(owner.retry()).toBe(retry)
    expect(owner.state.lifecycle).toBe('recovering')
    expect(await retry).toBe(false)
    expect(owner.state.retryFailed).toBe(true)
    expect(await owner.retry()).toBe(true)
    expect(await owner.retry()).toBe(true)
    expect(owner.state).toEqual({ lifecycle: 'ready', failureReason: null, retryFailed: false })
    expect(phases).toEqual(['loading', 'failed', 'recovering', 'failed', 'recovering', 'ready'])
    expect(owner.diagnostics()).toMatchObject({ loadAttempts: 3, recoveryAttempts: 2, activeLoads: 0 })
  })

  it('aborts an old transfer and ignores late failures while still counting actual outstanding work', async () => {
    const pending = deferred<FailureReason | null>()
    const started = deferred<RecoveryAttempt>()
    const owner = new RecoveryCoordinator(ticket => {
      if (ticket.generation === 1) { started.resolve(ticket); return pending.promise }
      return Promise.resolve(null)
    }, () => {})
    const first = owner.load()
    const stale = await started.promise
    owner.fail('context-lost')
    expect(stale.current()).toBe(false)
    expect(stale.signal.aborted).toBe(true)
    expect(await first).toBe(false)
    expect(await owner.retry()).toBe(true)
    expect(owner.diagnostics().activeLoads).toBe(1)
    pending.resolve('asset-load')
    await pending.promise
    expect(owner.diagnostics().activeLoads).toBe(0)
    expect(owner.state.lifecycle).toBe('ready')
    expect(owner.diagnostics().lastFailureReason).toBe('context-lost')
  })

  it('retires a provisional mount before acquisition, supports explicit remount, then destroys once', async () => {
    const work = vi.fn(async () => null)
    const notify = vi.fn()
    const owner = new RecoveryCoordinator(work, notify)
    const retired = owner.load()
    owner.destroy()
    const generation = owner.generation
    owner.destroy()
    owner.unload()
    owner.fail('context-lost')
    expect(owner.generation).toBe(generation)
    expect(await retired).toBe(false)
    expect(await owner.retry()).toBe(false)
    expect(work).not.toHaveBeenCalled()
    expect(await owner.load()).toBe(true)
    owner.unload()
    owner.fail('context-lost')
    expect(owner.state.lifecycle).toBe('idle')
    expect(await owner.retry()).toBe(false)
    expect(work).toHaveBeenCalledTimes(1)
  })
})

// Real canvas EventTargets, scene graph, camera, clock, frame bookkeeping and
// controller. Only the GPU boundary and asset transport are simulated here.
// Native loss/restoration is checked separately by the browser suite.
const gpu = vi.hoisted(() => ({ failedSetup: false, draw: 'ok' as 'ok' | 'empty' | 'throw' }))
vi.mock('three', async importOriginal => {
  const three = await importOriginal<typeof import('three')>()
  class Renderer {
    domElement: HTMLCanvasElement
    context: WebGL2RenderingContext
    info = { render: { frame: 0, calls: 0, triangles: 0 }, memory: {}, programs: [] }
    renderLists = { dispose: vi.fn() }
    constructor(args: { canvas: HTMLCanvasElement; context: WebGL2RenderingContext }) {
      if (gpu.failedSetup) throw new Error('GPU initialization failed')
      this.domElement = args.canvas
      this.context = args.context
    }
    getContext() { return this.context }
    setClearColor() {}
    setPixelRatio() {}
    setSize() {}
    render() {
      if (gpu.draw === 'throw') throw new Error('GPU vendor detail must not be shown')
      this.info.render.frame++
      this.info.render.calls = this.info.render.triangles = gpu.draw === 'empty' ? 0 : 1
    }
    dispose() {}
    forceContextLoss() {}
  }
  return { ...three, WebGLRenderer: Renderer }
})

const runtimes: RuntimeController[] = []
afterEach(() => {
  for (const runtime of runtimes.splice(0)) runtime.dispose()
  gpu.draw = 'ok'
  gpu.failedSetup = false
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

function fixture(specimen: 'tracer' | 'lab' = 'tracer') {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const frames = new Map<number, FrameRequestCallback>()
  let serial = 0
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(fn => { frames.set(++serial, fn); return serial })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id) })
  function frame(now: number) {
    expect(frames.size).toBe(1)
    const [id, render] = [...frames][0]
    frames.delete(id)
    render(now)
  }

  const disconnected = vi.fn()
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect = disconnected })
  const query = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => query)
  const flags = { available: true, lost: null as HTMLCanvasElement | null, asset: true }
  const loseAbandoned = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    if (!flags.available) return null
    return {
      isContextLost: () => flags.lost === this, getExtension: () => ({ loseContext: loseAbandoned }),
    } as unknown as WebGL2RenderingContext
  })
  const transport = vi.fn(async () => ({
    ok: flags.asset,
    json: async () => ({ positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] }),
  }))
  vi.stubGlobal('fetch', transport)
  const host = document.createElement('div')
  const reading = document.createElement('a')
  reading.href = '#projects'
  document.body.append(host, reading)
  const runtime = new RuntimeController(specimen)
  runtimes.push(runtime)
  const start = () => { runtime.mount(host); return runtime.retry() }
  const canvas = () => host.querySelector('canvas')!
  function lose() {
    flags.lost = canvas()
    const event = new Event('webglcontextlost', { cancelable: true })
    canvas().dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  }
  return { runtime, start, canvas, flags, frame, frames, host, reading, disconnected, transport, lose, loseAbandoned }
}

describe('RuntimeController lifecycle', () => {
  it('preserves a nonzero pose, elapsed time, user pause, current reading anchor and focus after restoration', async () => {
    const { start, runtime, canvas, frame, flags, reading, lose } = fixture()
    await runtime.setQuality('low')
    expect(await start()).toBe(true)
    const original = canvas()
    runtime.setView(.61)
    runtime.setOrbit(true)
    frame(200)
    frame(240)
    runtime.setMode('reading', 'projects')
    runtime.setPaused(true)
    reading.focus()
    const before = runtime.diagnostics()
    expect(before.ambientSeconds).toBeGreaterThan(0)
    expect(before.cameraSeconds).toBeGreaterThan(0)
    expect(before.cameraProgress).toBeGreaterThan(.61)
    lose()
    expect(runtime.diagnostics()).toMatchObject({
      lifecycle: 'context-lost', activeLoop: 0, activeRenderers: 1, contextListeners: 2, failureReason: 'context-lost',
    })
    runtime.setMode('reading', 'contact')
    runtime.setReducedMotion(true)
    flags.lost = null
    original.dispatchEvent(new Event('webglcontextrestored'))
    expect(runtime.getSnapshot().lifecycle).toBe('recovering')
    const flight = runtime.retry()
    expect(runtime.retry()).toBe(flight)
    expect(await flight).toBe(true)
    expect(canvas()).toBe(original)
    expect(document.activeElement).toBe(reading)
    expect(runtime.diagnostics()).toMatchObject({
      lifecycle: 'ready', failureReason: null, recoveryAttempts: 1, activeRenderers: 1, activeCallbacks: 0,
      paused: true, mode: 'reading', readingAnchor: 'contact', reducedMotion: true, quality: 'low',
      cameraPose: before.cameraPose, cameraProgress: before.cameraProgress, cameraMatrix: before.cameraMatrix,
      ambientSeconds: before.ambientSeconds, cameraSeconds: before.cameraSeconds,
      ambientDeltaSeconds: 0, cameraDeltaSeconds: 0, orbiting: false,
    })
  })

  it('distinguishes initial absence, failed assets and a first frame without draws; no false ready or raw errors', async () => {
    const { runtime, start, flags, host } = fixture()
    flags.available = false
    expect(await start()).toBe(false)
    expect(runtime.diagnostics()).toMatchObject({ failureReason: 'webgl-unavailable', activeRenderers: 0, retryFailed: false })
    flags.available = true
    flags.asset = false
    expect(await runtime.retry()).toBe(false)
    expect(runtime.diagnostics()).toMatchObject({ failureReason: 'asset-load', activeRenderers: 0, retryFailed: true })
    flags.asset = true
    gpu.draw = 'empty'
    expect(await runtime.retry()).toBe(false)
    expect(runtime.diagnostics()).toMatchObject({ lifecycle: 'failed', failureReason: 'render', frameCount: 0, activeLoop: 0 })
    gpu.draw = 'throw'
    expect(await runtime.retry()).toBe(false)
    expect(runtime.getSnapshot().error).toBe('Cảnh gặp sự cố khi mở')
    expect(host.childElementCount).toBe(0)
    gpu.draw = 'ok'
    expect(await runtime.retry()).toBe(true)
    expect(runtime.diagnostics()).toMatchObject({ retryFailed: false, failureReason: null, activeRenderers: 1, frameCount: 1 })
  })

  it('releases the fresh context when renderer construction fails before attachment', async () => {
    const { runtime, start, host, loseAbandoned } = fixture()
    gpu.failedSetup = true
    expect(await start()).toBe(false)
    expect(loseAbandoned).toHaveBeenCalledTimes(1)
    expect(host.childElementCount).toBe(0)
    expect(runtime.diagnostics()).toMatchObject({ activeRenderers: 0, failureReason: 'webgl-unavailable' })
    gpu.failedSetup = false
    expect(await runtime.retry()).toBe(true)
    expect(loseAbandoned).toHaveBeenCalledTimes(1)
  })

  it('uses the last presented frame if the next tick fails, dropping unpresented motion and time', async () => {
    const { start, runtime, frame } = fixture()
    await start()
    runtime.setView(.4)
    runtime.setOrbit(true)
    frame(100)
    frame(126)
    const before = runtime.diagnostics()
    gpu.draw = 'throw'
    frame(160)
    expect(runtime.diagnostics()).toMatchObject({
      lifecycle: 'failed', failureReason: 'render', activeLoop: 0, cameraProgress: before.cameraProgress,
      ambientSeconds: before.ambientSeconds, cameraSeconds: before.cameraSeconds,
    })
    gpu.draw = 'ok'
    await runtime.retry()
    expect(runtime.diagnostics().cameraMatrix).toEqual(before.cameraMatrix)
  })

  it('detaches a manually retired lost canvas and ignores its late restoration event', async () => {
    const { start, runtime, canvas, lose, transport } = fixture()
    await start()
    const retired = canvas()
    lose()
    const replacement = runtime.retry()
    expect(runtime.retry()).toBe(replacement)
    // The previous canvas remains lost throughout the successful retry.
    expect(await replacement).toBe(true)
    expect(canvas()).not.toBe(retired)
    retired.dispatchEvent(new Event('webglcontextrestored'))
    expect(transport).toHaveBeenCalledTimes(2)
    expect(runtime.diagnostics()).toMatchObject({
      activeRenderers: 1, rendererCreates: 2, rendererReleases: 1, recoveryAttempts: 1,
    })
  })

  it('does not resurrect a deliberately unloaded specimen when the retained idle context returns', async () => {
    const { start, runtime, canvas, flags, lose } = fixture()
    await start()
    runtime.setSpecimen('lab')
    runtime.unloadAsset()
    const idle = runtime.diagnostics()
    expect(idle.lifecycle).toBe('idle')
    lose()
    flags.lost = null
    canvas().dispatchEvent(new Event('webglcontextrestored'))
    expect(await runtime.retry()).toBe(false)
    expect(runtime.diagnostics()).toMatchObject({
      lifecycle: 'idle', failureReason: null, generation: idle.generation,
      loadAttempts: idle.loadAttempts, recoveryAttempts: 0, owners: 0, activeLoads: 0,
    })
  })

  it('owns one event group and at most one callback over five mount/teardown cycles', async () => {
    const { start, runtime, frames, host, disconnected } = fixture()
    for (let cycle = 1; cycle <= 5; cycle++) {
      expect(await start()).toBe(true)
      runtime.setOrbit(true)
      expect(runtime.diagnostics()).toMatchObject({
        activeRenderers: 1, activeCallbacks: 1, visibilityListeners: 1, contextListeners: 2,
        resizeObservers: 1, inputListeners: 17, motionListeners: 1, networkListeners: 2, activeListeners: 23,
      })
      expect(host.childElementCount).toBe(1)
      const late = [...frames.values()][0]
      runtime.dispose()
      runtime.dispose()
      late(1000)
      expect(frames.size).toBe(0)
      expect(host.childElementCount).toBe(0)
      expect(disconnected).toHaveBeenCalledTimes(cycle)
      expect(runtime.diagnostics()).toMatchObject({
        lifecycle: 'disposed', activeRenderers: 0, activeCallbacks: 0, networkListeners: 0, activeListeners: 0,
        resizeObservers: 0, owners: 0, resources: 0, rendererCreates: cycle, rendererReleases: cycle,
      })
    }
  })

  it('releases a decoded lab even when the decoder ignores abort and finishes after unmount', async () => {
    const { start, runtime } = fixture('lab')
    const started = deferred<AbortSignal>()
    const decode = deferred<void>()
    const released = deferred<void>()
    const dispose = vi.fn(() => released.resolve())
    vi.spyOn(LabScene, 'load').mockImplementation(async (_, { signal, pool }, transferred) => {
      started.resolve(signal)
      await decode.promise
      transferred()
      const owner = {}
      pool.retain(owner, { dispose })
      return { dispose: () => pool.disposeOwner(owner) } as LabScene
    })
    const opening = start()
    const signal = await started.promise
    runtime.dispose()
    expect(signal.aborted).toBe(true)
    expect(await opening).toBe(false)
    expect(runtime.diagnostics().activeLoads).toBe(1)
    decode.resolve()
    await released.promise
    await Promise.resolve()
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(runtime.diagnostics()).toMatchObject({
      lifecycle: 'disposed', owners: 0, resources: 0, activeRenderers: 0, activeLoads: 0, frameCount: 0,
    })
  })
})
