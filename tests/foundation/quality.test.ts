// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { prepareQualitySwap } from '../../src/foundation/runtime/quality'
import { ResourcePool } from '../../src/foundation/runtime/ResourcePool'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

function request() {
  const controller = new AbortController()
  const candidate = { dispose: vi.fn() }
  const swap = {
    signal: controller.signal,
    isCurrent: vi.fn(() => true),
    load: vi.fn<(signal: AbortSignal) => Promise<typeof candidate>>().mockResolvedValue(candidate),
    validate: vi.fn<(value: typeof candidate, signal: AbortSignal) => void | Promise<void>>(),
    commit: vi.fn<(value: typeof candidate) => undefined>(),
  }
  const invalidate = (reason: 'abort' | 'generation') => {
    if (reason === 'abort') controller.abort()
    else swap.isCurrent.mockReturnValue(false)
  }
  return { candidate, swap, invalidate }
}

describe('quality ownership', () => {
  it('waits for validation, then hands the candidate to the renderer exactly once', async () => {
    const { candidate, swap, invalidate } = request()
    const started = deferred<void>()
    const ready = deferred<void>()
    swap.validate.mockImplementation(() => { started.resolve(); return ready.promise })
    const result = prepareQualitySwap(swap)
    await started.promise
    expect(swap.load).toHaveBeenCalledWith(swap.signal)
    expect(swap.validate).toHaveBeenCalledWith(candidate, swap.signal)
    expect(swap.commit).not.toHaveBeenCalled()
    ready.resolve()
    await expect(result).resolves.toBe('committed')
    expect(swap.commit).toHaveBeenCalledExactlyOnceWith(candidate)
    invalidate('abort')
    expect(candidate.dispose).not.toHaveBeenCalled()
  })

  it.each(['load', 'validate', 'commit'] as const)('propagates live %s failure without a fallback request', async stage => {
    const { swap, candidate } = request()
    const failure = new Error('Failed ' + stage)
    swap[stage].mockImplementationOnce(() => { throw failure })
    await expect(prepareQualitySwap(swap)).rejects.toBe(failure)
    expect(swap.load).toHaveBeenCalledTimes(1)
    expect(swap.commit).toHaveBeenCalledTimes(stage === 'commit' ? 1 : 0)
    expect(candidate.dispose).toHaveBeenCalledTimes(stage === 'load' ? 0 : 1)
  })

  it('does not confuse an active loader failure named AbortError with cancellation', async () => {
    const { swap } = request()
    const failure = new DOMException('Decoder failed', 'AbortError')
    swap.load.mockRejectedValueOnce(failure)
    await expect(prepareQualitySwap(swap)).rejects.toBe(failure)
    expect(swap.validate).not.toHaveBeenCalled()
  })

  it('releases a decoded scene if asynchronous validation fails', async () => {
    const { swap, candidate } = request()
    const failure = new Error('Missing mesh')
    swap.validate.mockImplementation(() => Promise.reject(failure))
    await expect(prepareQualitySwap(swap)).rejects.toBe(failure)
    expect(swap.commit).not.toHaveBeenCalled()
    expect(candidate.dispose).toHaveBeenCalledOnce()
  })
})

describe.each(['abort', 'generation'] as const)('stale quality request: %s', reason => {
  it('skips an already superseded request', async () => {
    const { swap, invalidate } = request()
    invalidate(reason)
    await expect(prepareQualitySwap(swap)).resolves.toBe('cancelled')
    expect(swap.load).not.toHaveBeenCalled()
  })

  it.each(['loaded', 'rejected'])('ignores a late decoder result: %s', async outcome => {
    const { swap, candidate, invalidate } = request()
    const arrival = deferred<typeof candidate>()
    swap.load.mockReturnValueOnce(arrival.promise)
    const result = prepareQualitySwap(swap)
    invalidate(reason)
    if (outcome === 'loaded') arrival.resolve(candidate)
    else arrival.reject(new Error('Stale decoder'))
    await expect(result).resolves.toBe('cancelled')
    expect(candidate.dispose).toHaveBeenCalledTimes(outcome === 'loaded' ? 1 : 0)
    expect(swap.validate).not.toHaveBeenCalled()
    expect(swap.commit).not.toHaveBeenCalled()
  })

  it.each(['accepted', 'rejected'])('cancels during validation: %s', async outcome => {
    const { swap, candidate, invalidate } = request()
    const started = deferred<void>()
    const ready = deferred<void>()
    swap.validate.mockImplementation(() => { started.resolve(); return ready.promise })
    const result = prepareQualitySwap(swap)
    await started.promise
    invalidate(reason)
    if (outcome === 'accepted') ready.resolve()
    else ready.reject(new Error('Stale validator'))
    await expect(result).resolves.toBe('cancelled')
    expect(swap.commit).not.toHaveBeenCalled()
    expect(candidate.dispose).toHaveBeenCalledOnce()
  })
})

describe('rapid quality selection', () => {
  it('full, low, full: drops late low without releasing the displayed full scene or its shared texture', async () => {
    const pool = new ResourcePool()
    const texture = { dispose: vi.fn() }
    const mesh = { dispose: vi.fn() }
    const full = {}
    pool.retain(full, texture)
    const { candidate, swap, invalidate } = request()
    candidate.dispose.mockImplementation(() => pool.disposeOwner(candidate))
    pool.retain(candidate, texture)
    pool.retain(candidate, mesh)
    const result = prepareQualitySwap(swap)
    // Selecting full again invalidates low but needs no second full request.
    invalidate('generation')
    invalidate('abort')
    await expect(result).resolves.toBe('cancelled')
    expect(swap.commit).not.toHaveBeenCalled()
    expect(candidate.dispose).toHaveBeenCalledOnce()
    expect(mesh.dispose).toHaveBeenCalledOnce()
    expect(texture.dispose).not.toHaveBeenCalled()
    expect([pool.ownerCount, pool.size]).toEqual([1, 1])
    pool.disposeOwner(full)
    expect(texture.dispose).toHaveBeenCalledOnce()
    expect([pool.ownerCount, pool.size]).toEqual([0, 0])
  })

  it('accepts only the newest generation even if many requests target the same variant', async () => {
    const requests = Array.from({ length: 40 }, (_, index) => {
      const candidate = { quality: index % 2 ? 'full' : 'low', dispose: vi.fn() }
      return { candidate, arrival: deferred<typeof candidate>() }
    })
    let generation = 0
    const commit = vi.fn(() => undefined)
    const pending = requests.map(({ arrival }) => {
      const token = ++generation
      return prepareQualitySwap({
        signal: new AbortController().signal,
        isCurrent: () => generation === token,
        load: () => arrival.promise,
        validate() {},
        commit,
      })
    })
    const newest = requests[requests.length - 1]
    for (const { arrival, candidate } of [...requests].reverse()) arrival.resolve(candidate)
    const results = await Promise.all(pending)
    expect(commit).toHaveBeenCalledExactlyOnceWith(newest.candidate)
    for (const [index, item] of requests.entries()) {
      expect(results[index]).toBe(item === newest ? 'committed' : 'cancelled')
      expect(item.candidate.dispose).toHaveBeenCalledTimes(item === newest ? 0 : 1)
    }
  })
})
