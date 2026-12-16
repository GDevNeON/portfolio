// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { studyFiles, annexAsset } from '../../src/foundation/config/annexManifest'
import { LabScene } from '../../src/foundation/lab/LabScene'
import { NetworkHints, RetryPayloads, transport } from '../../src/foundation/loading/network'
import { SceneLoadCoordinator } from '../../src/foundation/loading/SceneLoadCoordinator'
import { StudyCache } from '../../src/foundation/loading/residency'
import { readVerifiedPayload, type LoadSession } from '../../src/foundation/runtime/loadGltf'
import { createNavigation } from '../../src/foundation/runtime/navigation'
import { ResourcePool } from '../../src/foundation/runtime/ResourcePool'

const fixtures = new Set<NetworkHints>()
const groups = new Set<SceneLoadCoordinator>()
const fetchBlob = globalThis.fetch
const file = LabScene.manifest('full', 'baseline')[0]
const interrupted = () => new TypeError('Disconnected stream')

function fixture(online = true) {
  const win = Object.assign(new EventTarget(), { navigator: { onLine: online } }) as unknown as Window
  const added = vi.spyOn(win, 'addEventListener')
  const removed = vi.spyOn(win, 'removeEventListener')
  const change = vi.fn()
  const network = new NetworkHints(change)
  fixtures.add(network)
  network.connect(win)
  const session = { signal: new AbortController().signal, network, pool: new ResourcePool() }
  return {
    network, win, added, removed, change, session,
    offline: () => win.dispatchEvent(new Event('offline')),
    online: () => win.dispatchEvent(new Event('online')),
  }
}

async function failed(work: Promise<unknown>) {
  try { await work } catch (error) { return error }
  throw new Error('Expected a failed transfer')
}

async function payload(url: string) {
  const bytes = await readFile(new URL('../../public' + url, import.meta.url))
  return new Response(Uint8Array.from(bytes))
}

function gate<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

afterEach(() => {
  for (const group of groups) group.dispose()
  for (const hints of fixtures) hints.dispose()
  fixtures.clear()
  groups.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('connection edges belong to missing transfers, not page state', () => {
  it('accepts valid data even when the initial hint says offline; no work or announcement on restoration', async () => {
    const { network, online, session } = fixture(false)
    const get = vi.fn(payload)
    vi.stubGlobal('fetch', get)
    expect(network.snapshot).toEqual({ offline: true, resuming: false, resumed: false })
    expect((await readVerifiedPayload(file, session)).byteLength).toBe(file.bytes)
    online()
    online()
    expect(network.snapshot).toEqual({ offline: false, resuming: false, resumed: false })
    expect(network.diagnostics()).toMatchObject({ automaticResumes: 0, missingTransfers: 0 })
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('consumes an outage once even if the connection comes back before reader.read rejects', async () => {
    const { network, session, offline, online } = fixture()
    const body = gate<ReadableStreamDefaultController<Uint8Array>>()
    const read = gate<void>()
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array(211)); body.resolve(controller) },
      pull() { read.resolve() },
    })))
    const failure = failed(readVerifiedPayload(file, session))
    const controller = await body.promise
    await read.promise
    offline()
    online()
    expect(network.snapshot.resuming).toBe(false)
    controller.error(interrupted())
    const error = await failure
    const owner = {}
    const resume = vi.fn()
    network.failed(owner, error, resume)
    await Promise.resolve()
    expect(resume).toHaveBeenCalledTimes(1)
    expect(network.snapshot).toEqual({ offline: false, resuming: true, resumed: false })
    network.failed(owner, error, resume)
    offline()
    online()
    online()
    expect(resume).toHaveBeenCalledTimes(1)
    expect(network.snapshot).toEqual({ offline: false, resuming: false, resumed: false })
    expect(network.diagnostics()).toMatchObject({ automaticResumes: 1, missingTransfers: 0 })
  })

  it('lets a manual retry or disposal beat an already-queued automatic retry', async () => {
    const { network, offline, online, session } = fixture()
    const io = transport(session.signal, network)
    const failure = failed(io(async () => { throw interrupted() }))
    offline()
    online()
    const reason = await failure
    const owner = {}
    const resume = vi.fn()
    network.failed(owner, reason, resume)
    network.cancel(owner)
    network.failed({}, reason, resume)
    network.dispose()
    await Promise.resolve()
    expect(resume).not.toHaveBeenCalled()
    expect(network.diagnostics()).toEqual({ networkListeners: 0, automaticResumes: 0, missingTransfers: 0 })
  })

  it('keeps a fast success readable only until the original deadline, not after failure or unmount', async () => {
    vi.useFakeTimers()
    const { network, session, win, offline, online, added, removed, change } = fixture()
    network.connect(win)
    const fail = async (owner: object) => {
      offline()
      const reason = await failed(transport(session.signal, network)(async () => { throw interrupted() }))
      network.failed(owner, reason, vi.fn())
      expect(network.diagnostics().missingTransfers).toBe(1)
      online()
      expect(network.snapshot.resuming).toBe(true)
    }
    const owner = {}
    await fail(owner)
    vi.advanceTimersByTime(300)
    network.complete(owner)
    expect(network.snapshot).toEqual({ offline: false, resuming: false, resumed: true })
    vi.advanceTimersByTime(2699)
    expect(network.snapshot.resumed).toBe(true)
    vi.advanceTimersByTime(1)
    expect(network.snapshot.resumed).toBe(false)
    await fail(owner)
    network.failed(owner, new Error('Decoder failed'), vi.fn())
    expect(network.snapshot).toEqual({ offline: false, resuming: false, resumed: false })
    expect(vi.getTimerCount()).toBe(0)
    await fail(owner)
    network.dispose()
    network.dispose()
    expect(vi.getTimerCount()).toBe(0)
    expect(added.mock.calls.map(([event]) => event)).toEqual(['online', 'offline', 'online', 'offline'])
    expect(removed.mock.calls).toEqual(added.mock.calls)
    change.mockClear()
    offline()
    online()
    expect(change).not.toHaveBeenCalled()
  })

  it('does not announce a successful batch when a sibling transfer failed', async () => {
    const { network, session, offline, online } = fixture()
    const required = {}, optional = {}
    offline()
    const error = await failed(transport(session.signal, network)(async () => { throw interrupted() }))
    network.failed(required, error, vi.fn())
    network.failed(optional, error, vi.fn())
    online()
    network.complete(optional)
    expect(network.snapshot.resuming).toBe(true)
    network.failed(required, new Error('Asset HTTP 404'), vi.fn())
    expect(network.snapshot).toEqual({ offline: false, resuming: false, resumed: false })
    offline()
    online()
    expect(network.diagnostics().automaticResumes).toBe(2)
  })

  it('never turns HTTP, bad size, SHA, JSON, decode or a cancelled request into reconnect work', async () => {
    const { network, session, offline, online } = fixture()
    const retry = vi.fn()
    offline()
    const get = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(new Uint8Array(100)))
      .mockResolvedValueOnce(new Response(new Uint8Array(file.bytes)))
      .mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
    vi.stubGlobal('fetch', get)
    for (const expected of ['Asset HTTP 404', 'Incomplete asset', 'Asset integrity mismatch', 'Cancelled']) {
      const failure = await failed(readVerifiedPayload(file, session))
      expect(failure).toMatchObject({ message: expected })
      network.failed({}, failure, retry)
    }
    const json = await failed(transport(session.signal, network)(async () => JSON.parse('{')))
    network.failed({}, json, retry)
    network.failed({}, new TypeError('Bad shader or decoder'), retry)
    const cancelled = new AbortController()
    const body = gate<void>()
    const pending = failed(transport(cancelled.signal, network)(async () => {
      await body.promise
      throw interrupted()
    }))
    cancelled.abort()
    body.resolve()
    network.failed({}, await pending, retry)
    online()
    expect(retry).not.toHaveBeenCalled()
    expect(network.diagnostics()).toMatchObject({ automaticResumes: 0, missingTransfers: 0 })
  })
})

describe('verified prerequisites and the real laboratory route', () => {
  it('retains each complete Draco payload once, rechecks bytes and only fetches the missing decoder', async () => {
    const files = LabScene.manifest('full', 'draco')
    const [main, wrapper, wasm] = files
    const cache = new RetryPayloads([...files, main])
    expect(cache.limit).toBe(main.bytes + wrapper.bytes + wasm.bytes)
    cache.remember('undeclared', new ArrayBuffer(main.bytes))
    cache.remember(main.hash, new ArrayBuffer(main.bytes - 1))
    expect(cache.bytes).toBe(0)
    expect(() => new RetryPayloads([main, { ...main, bytes: 1 }])).toThrow('Invalid retry manifest')
    const { network, session, online, offline } = fixture()
    const options: LoadSession = { ...session, cachedBytes: cache, remember: cache.remember }
    const requests: string[] = []
    let blocked = true
    vi.stubGlobal('fetch', async (url: string) => {
      requests.push(url)
      if (blocked && url === wasm.url) throw interrupted()
      return payload(url)
    })
    const attempt = async () => {
      for (const asset of files) await readVerifiedPayload(asset, options)
    }
    offline()
    const error = await failed(attempt())
    expect(cache.bytes).toBe(main.bytes + wrapper.bytes)
    expect(cache.get(wasm.hash)).toBeUndefined()
    const owner = {}
    const complete = gate<Promise<void>>()
    network.failed(owner, error, () => complete.resolve(attempt()))
    blocked = false
    online()
    await complete.promise
    network.complete(owner)
    expect(cache.bytes).toBe(cache.limit)
    expect(requests).toEqual([main.url, wrapper.url, wasm.url, wasm.url])
    new Uint8Array(cache.get(wrapper.hash)!)[0] ^= 1
    await expect(readVerifiedPayload(wrapper, options)).rejects.toThrow('Asset integrity mismatch')
    expect(requests).toHaveLength(4)
  })

  it('retries an interrupted neighbour and optional inlay independently, preserves the held camera and disposes both', async () => {
    const { network, session, offline, online } = fixture()
    const { pool } = session
    const neighbor = annexAsset('full').path
    const detail = annexAsset('detail').path
    const requests: string[] = []
    let blocked = true
    vi.stubGlobal('self', globalThis)
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }))
    vi.stubGlobal('fetch', (url: string, options?: RequestInit) => {
      if (url.startsWith('blob:')) return fetchBlob(url, options)
      requests.push(url)
      if (blocked && (url === neighbor || url === detail)) return Promise.reject(interrupted())
      return payload(url)
    })
    const gap = gate<void>()
    const installed = gate<void>()
    const manualFailed = gate<void>()
    const group = new SceneLoadCoordinator('full', 0, {
      network, pool, cache: new StudyCache(studyFiles()), material: 'authored-pbr',
      barrier: vi.fn(),
      prepare: async (_root, signal, compiled) => { signal.throwIfAborted(); compiled() },
      notify: current => {
        if (current.snapshot.status === 'error' && current.snapshot.warningIds.length) gap.resolve()
        if (current.snapshot.retryFailed) manualFailed.resolve()
        if (current.snapshot.status === 'available' && current.resident.includes('detail')) installed.resolve()
      },
    })
    groups.add(group)
    await group.loadVisible(session.signal)
    const original = group.lab
    offline()
    group.activate()
    const held = group.move(0, createNavigation(.5))
    await gap.promise
    expect(group.snapshot).toMatchObject({ status: 'error', retryFailed: false, blocked: true, warningIds: [detail] })
    expect(network.diagnostics().missingTransfers).toBe(2)
    group.retry()
    group.retry()
    await manualFailed.promise
    expect(group.snapshot.retryFailed).toBe(true)
    expect(group.lab).toBe(original)
    blocked = false
    online()
    online()
    group.retry()
    await installed.promise
    expect(group.snapshot).toMatchObject({ status: 'available', section: 'lab', retryFailed: false, warningIds: [] })
    expect(group.lab).toBe(original)
    expect(held).toEqual(createNavigation(.2))
    expect(network.diagnostics()).toMatchObject({ automaticResumes: 2, missingTransfers: 0 })
    expect(requests.filter(url => url === file.url)).toHaveLength(1)
    expect(requests.filter(url => url === neighbor)).toHaveLength(3)
    expect(requests.filter(url => url === detail)).toHaveLength(2)
    expect(group.move(.2, createNavigation(.5)).progress).toBe(.5)
    group.dispose()
    expect(pool.ownerCount).toBe(0)
    expect(network.snapshot).toEqual({ offline: false, resuming: false, resumed: false })
  })
})
