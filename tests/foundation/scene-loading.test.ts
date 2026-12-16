// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Box3, Frustum, Matrix4, Mesh, PerspectiveCamera, Scene, Group, type WebGLRenderer } from 'three'
import { annexAsset, studyFiles } from '../../src/foundation/config/annexManifest'
import { labAsset } from '../../src/foundation/config/labManifest'
import { journeyFov, journeyPose, prepareNeighbor } from '../../src/foundation/lab/BoundaryStudy'
import { SceneLoadCoordinator } from '../../src/foundation/loading/SceneLoadCoordinator'
import { StudyCache, residencyAt } from '../../src/foundation/loading/residency'
import {
  advanceNavigation, createNavigation, gateJourney, JOURNEY_VIEWPOINTS, LAB_VIEWPOINTS,
} from '../../src/foundation/runtime/navigation'
import { ResourcePool } from '../../src/foundation/runtime/ResourcePool'
import type { Quality } from '../../src/foundation/runtime/types'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

const groups = new Set<SceneLoadCoordinator>()
const fetchBlob = globalThis.fetch
const full = annexAsset('full').path
const detail = annexAsset('detail').path

async function payload(path: string) {
  const bytes = await readFile(new URL('../../public' + path, import.meta.url))
  return new Response(Uint8Array.from(bytes))
}

// Real GLBs, SHA checks, Three mesh parsing, skeleton cloning and ownership.
// Browser-only image decoding and GPU validation are covered by boundary-hold.
type Services = ConstructorParameters<typeof SceneLoadCoordinator>[2]
async function laboratory(options: {
  request?: (url: string, signal: AbortSignal) => Promise<Response>
  prepare?: Services['prepare']
} = {}) {
  const pool = new ResourcePool()
  const cache = new StudyCache(studyFiles())
  const requests: string[] = []
  vi.stubGlobal('self', globalThis)
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }))
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (url.startsWith('blob:')) return fetchBlob(url, init)
    requests.push(url)
    return options.request ? options.request(url, init.signal!) : payload(url)
  })
  const subscribers = new Set<() => void>()
  const barrier = vi.fn()
  const prepare = options.prepare ?? (async (_root, signal, compiled) => { signal.throwIfAborted(); compiled() })
  const services: Services = {
    cache, pool, prepare, barrier, material: 'authored-pbr',
    notify: () => { for (const check of subscribers) check() },
  }
  const changed = (predicate: () => boolean) => new Promise<void>(resolve => {
    const check = () => { if (predicate()) { subscribers.delete(check); resolve() } }
    subscribers.add(check)
    check()
  })
  const create = async (quality: Quality, position: number) => {
    const group = new SceneLoadCoordinator(quality, position, services)
    groups.add(group)
    await group.loadVisible(new AbortController().signal)
    return group
  }
  const group = await create('full', 0)
  group.activate()
  return { group, create, cache, pool, requests, changed, barrier }
}

afterEach(() => {
  for (const group of groups) group.dispose()
  groups.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('fixed cache and the two transfer leases', () => {
  it('counts hashes once, refuses unknown content and excludes alternative formats', () => {
    const files = studyFiles()
    const [file] = files
    const cache = new StudyCache([...files, file])
    expect(cache.limit).toBe(files.reduce((bytes, entry) => bytes + entry.bytes, 0))
    expect(() => new StudyCache([file, { ...file, bytes: 1 }])).toThrow('manifest')
    const verified = new ArrayBuffer(file.bytes)
    cache.remember(file.sha256, verified)
    cache.remember(file.sha256, verified)
    cache.remember('undeclared', verified)
    cache.remember(file.sha256, new ArrayBuffer(0))
    expect(cache.get(file.sha256)).toBe(verified)
    expect(cache.diagnostics().cacheBytes).toBe(file.bytes)
    cache.clear()
    expect(cache.diagnostics().cacheBytes).toBe(0)
  })

  it('never grants a third lease, drops cancelled queued work and frees slots even on error', async () => {
    const cache = new StudyCache(studyFiles())
    const first = deferred<void>()
    const second = deferred<void>()
    const signal = new AbortController().signal
    const cancelled = new AbortController()
    const a = cache.transfer(signal, () => first.promise)
    const b = cache.transfer(signal, () => second.promise)
    const never = vi.fn()
    const stale = cache.transfer(cancelled.signal, never)
    const c = cache.transfer(signal, async () => { throw new Error('third') })
    expect(cache.diagnostics()).toMatchObject({ activeTransfers: 2, queuedTransfers: 2, peakTransfers: 2 })
    cancelled.abort()
    await expect(stale).rejects.toMatchObject({ name: 'AbortError' })
    first.resolve()
    await expect(c).rejects.toThrow('third')
    second.resolve()
    await Promise.all([a, b])
    expect(never).not.toHaveBeenCalled()
    expect(cache.diagnostics()).toMatchObject({ activeTransfers: 0, queuedTransfers: 0, peakTransfers: 2 })
  })
})

describe('motion before a missing section', () => {
  it('leaves the original lab alone and uses exactly five reduced journey views', () => {
    const reduced = { reducedMotion: true }
    let nav = createNavigation()
    expect(advanceNavigation(nav, 1, 0, reduced, { step: 1 }).progress).toBe(LAB_VIEWPOINTS[1])
    for (const progress of JOURNEY_VIEWPOINTS.slice(1)) {
      nav = advanceNavigation(nav, 1, 0, reduced, { step: 1 }, JOURNEY_VIEWPOINTS)
      expect(nav).toEqual(createNavigation(progress))
    }
    expect(gateJourney(1, createNavigation(0), false, true)).toEqual({ navigation: createNavigation(.8), blocked: -1 })
    expect(gateJourney(.8, createNavigation(1), false, true).blocked).toBeNull()
    expect(residencyAt(.5)).toMatchObject({ needLab: true, needAnnex: true })
  })

  it('consumes a forward burst without retaining velocity or replaying it on readiness', () => {
    let nav = createNavigation(.19)
    for (let frame = 0; frame < 90; frame++) {
      const next = advanceNavigation(nav, frame * 16, .016, {}, { delta: 800 })
      nav = gateJourney(nav.progress, next, true, false).navigation
    }
    expect(nav).toEqual(createNavigation(.2))
    for (let frame = 91; frame < 180; frame++) nav = advanceNavigation(nav, frame * 16, .016, {})
    expect(nav).toEqual(createNavigation(.2))
    const reverse = advanceNavigation(nav, 3200, .016, {}, { delta: -40 })
    expect(gateJourney(.2, reverse, true, false).navigation.progress).toBeLessThan(.2)
  })
})

describe('actual study sections and generation changes', () => {
  it('shows zero and real bytes, waits for the trial draw, and does not block on an optional detail', async () => {
    const stream = deferred<ReadableStreamDefaultController<Uint8Array>>()
    const optional = deferred<Response>()
    const draw = deferred<void>()
    const file = await readFile(new URL('../../public' + full, import.meta.url))
    const { group, changed, requests, barrier } = await laboratory({
      request: async url => {
        if (url === full) return new Response(new ReadableStream({ start(controller) { stream.resolve(controller) } }))
        if (url === detail) return optional.promise
        return payload(url)
      },
      prepare: async (_root, _signal, compiled) => { compiled(); await draw.promise },
    })
    const source = await stream.promise
    expect(requests).toEqual([labAsset('full').path, full, detail])
    expect(group.resident).toEqual(['lab'])
    const held = group.move(0, createNavigation(.5))
    expect(held).toEqual(createNavigation(.2))
    expect(group.snapshot).toMatchObject({ status: 'waiting', blocked: true, loading: { loaded: 0, total: file.length } })
    source.enqueue(file.subarray(0, 128))
    await changed(() => group.snapshot.loading?.loaded === 128)
    expect(group.snapshot.loading?.percent).toBe(Math.floor(12800 / file.length))
    expect(group.move(.2, createNavigation(0))).toEqual(createNavigation(0))
    expect(group.snapshot.blocked).toBe(false)
    group.move(0, createNavigation(1))
    source.enqueue(file.subarray(128))
    source.close()
    await changed(() => group.snapshot.loading?.step === 'draw')
    expect(group.snapshot.status).toBe('waiting')
    expect(group.resident).toEqual(['lab'])
    draw.resolve()
    await changed(() => group.snapshot.status === 'available')
    expect(group.snapshot).toMatchObject({ blocked: false, section: 'lab', loading: { phase: 'ready', percent: 100 } })
    expect(barrier).toHaveBeenLastCalledWith(1)
    expect(held).toEqual(createNavigation(.2))
    expect(group.move(.2, createNavigation(.5))).toEqual(createNavigation(.5))
    expect(group.snapshot.section).toBe('annex')
    optional.resolve(new Response(null, { status: 404 }))
    await changed(() => group.snapshot.warningIds.includes(detail))
    expect(group.snapshot.status).toBe('ready')
    expect(group.resident).toEqual(['lab', 'annex'])
  })

  it('prefetches without warming distant GPU groups; returns from either endpoint with no repeated GET', async () => {
    const { group, changed, cache, requests, pool } = await laboratory()
    // complete() notifies before the transfer promise yields back to the
    // coordinator. Wait for the explicit CPU-only handoff, not a timer.
    await changed(() => group.parked === 'annex')
    expect(group.snapshot.loading?.completedItems).toBe(1)
    expect(group.snapshot.loading?.assets[0].fromCache).toBe(false)
    expect(group.resident).toEqual(['lab'])
    expect(pool.ownerCount).toBe(1)
    group.move(0, createNavigation(.15))
    await changed(() => group.resident.includes('detail'))
    expect(group.snapshot.loading?.assets[0].fromCache).toBe(true)
    expect(group.resident).toEqual(['lab', 'annex', 'detail'])
    expect(pool.ownerCount).toBe(3)
    expect(group.move(.15, createNavigation(1))).toEqual(createNavigation(1))
    expect(group.resident).toEqual(['annex', 'detail'])
    expect(pool.ownerCount).toBe(2)
    const back = group.move(1, createNavigation(.5))
    expect(back).toEqual(createNavigation(.8))
    expect(group.snapshot).toMatchObject({ direction: -1, status: 'waiting' })
    await changed(() => group.snapshot.status === 'available')
    expect(group.snapshot.loading?.assets[0].fromCache).toBe(true)
    expect(group.move(.8, createNavigation(0))).toEqual(createNavigation(0))
    expect(group.resident).toEqual(['lab'])
    expect(pool.ownerCount).toBe(1)
    expect(requests).toEqual([labAsset('full').path, full, detail])
    expect(cache.diagnostics().cacheBytes).toBe(labAsset('full').bytes + annexAsset('full').bytes + annexAsset('detail').bytes)
    expect(cache.diagnostics().peakTransfers).toBe(2)
    const restored = group.takeLab()
    group.dispose()
    expect(pool.ownerCount).toBe(1)
    restored.dispose()
    expect([pool.ownerCount, pool.size]).toEqual([0, 0])
  })

  it('retains visible geometry on required failure and coalesces repeated retry at the gate', async () => {
    let attempts = 0
    const { group, changed } = await laboratory({
      request: async url => url === full && !attempts++ ? new Response(null, { status: 503 }) : payload(url),
    })
    const prior = group.lab
    group.move(0, createNavigation(.5))
    await changed(() => group.snapshot.status === 'error')
    expect(group.snapshot).toMatchObject({ blocked: true, loading: { phase: 'error' } })
    expect(group.lab).toBe(prior)
    expect(group.root.children).toContain(prior?.root)
    group.retry()
    group.retry()
    await changed(() => group.snapshot.status === 'available')
    expect(attempts).toBe(2)
    expect(group.lab).toBe(prior)
    expect(group.snapshot.section).toBe('lab')
  })

  it('disposes a late full candidate after low wins without replacing or moving the selected stage', async () => {
    const delayed = deferred<void>()
    const staged = deferred<void>()
    const disposed = deferred<void>()
    let first = true
    const { group, changed, create, pool } = await laboratory({
      prepare: async (root, _signal, compiled) => {
        compiled()
        if (!first) return
        first = false
        root.traverse(node => {
          if (node instanceof Mesh) node.geometry.addEventListener('dispose', () => disposed.resolve())
        })
        staged.resolve()
        await delayed.promise
      },
    })
    group.move(0, createNavigation(.5))
    await staged.promise
    group.suspend()
    const low = await create('low', .2)
    group.dispose()
    low.activate(true)
    await changed(() => low.snapshot.status === 'available')
    const state = low.snapshot
    delayed.resolve()
    await disposed.promise
    expect(low.snapshot.loading).toEqual(state.loading)
    expect(low.snapshot).toMatchObject({ section: 'lab', status: 'available' })
    expect(low.quality).toBe('low')
    expect(low.snapshot.loading?.assets[0].url).toBe(annexAsset('low').path)
    await changed(() => low.resident.includes('detail'))
    low.dispose()
    expect(pool.ownerCount).toBe(0)
  })

  it('moves one optional owner across quality trial and rollback without re-fetch or double disposal', async () => {
    const { group, changed, create, pool, requests } = await laboratory()
    group.move(0, createNavigation(.2))
    await changed(() => group.resident.includes('detail'))
    group.move(.2, createNavigation(.5))
    group.suspend()
    const low = await create('low', .5)
    const owners = pool.ownerCount
    low.takeDetailFrom(group)
    expect(low.resident).toContain('detail')
    expect(group.resident).not.toContain('detail')
    group.takeDetailFrom(low)
    expect(group.resident).toContain('detail')
    expect(low.resident).not.toContain('detail')
    expect(pool.ownerCount).toBe(owners)
    expect(requests.filter(path => path === detail)).toHaveLength(1)
    low.dispose()
    group.dispose()
    expect(pool.ownerCount).toBe(0)
  })

  it('restores the original lab before exiting from the far end, without requesting it again', async () => {
    const { group, changed, requests } = await laboratory()
    group.move(0, createNavigation(1))
    await changed(() => group.snapshot.status === 'available')
    group.move(.2, createNavigation(1))
    expect(group.lab).toBeNull()
    const restored = group.prepareExit()
    expect(group.snapshot.busy).toBe(true)
    expect(await restored).toBe(true)
    expect(group.snapshot.busy).toBe(false)
    expect(requests.filter(url => url === labAsset('full').path)).toHaveLength(1)
    const lab = group.takeLab()
    expect(lab.ambientMesh.name).toBe('organic_skin')
    lab.dispose()
  })

  it('changes only the final approach and never drifts backwards, even near the endpoint', () => {
    const ease = (p: number) => p * p * (3 - 2 * p)
    let oldX = journeyPose(0).target[0]
    let lastX = oldX
    let minTravel = 1, maxEarlierChange = 0
    for (let frame = 1; frame <= 10000; frame++) {
      const p = frame / 10000
      const original = -1.6 + 11.4 * ease(p) - .55 * (1 - ease(Math.min(1, p / .2)))
      const x = journeyPose(p).target[0]
      if (p <= .8) maxEarlierChange = Math.max(maxEarlierChange, Math.abs(x - original))
      minTravel = Math.min(minTravel, (x - lastX) / (original - oldX))
      lastX = x
      oldX = original
    }
    expect(maxEarlierChange).toBe(0)
    expect(minTravel).toBeGreaterThan(.546)
    expect(lastX).toBeCloseTo(9.37, 10)
  })

  it('keeps an authored section in frame across the track and hides its neighbor at each hold', async () => {
    const { group, changed, create } = await laboratory()
    group.move(0, createNavigation(.2))
    await changed(() => group.snapshot.status === 'available')
    const lab = new Box3().setFromObject(group.lab!.root)
    const annex = new Box3().setFromObject(group.root.getObjectByName('annex')!)
    const variants = [group, await create('low', .5)].map(study => ({
      dial: new Box3().setFromObject(study.root.getObjectByName('annex_dial')!),
      bedrock: new Box3().setFromObject(study.root.getObjectByName('annex_bedrock')!),
    }))
    const camera = new PerspectiveCamera(45, 1, .1, 100)
    const frustum = new Frustum()
    for (const aspect of [1, 288 / 208, 722 / 492, 1.6, 1.82, 2, 1216 / 346, 5.1]) {
      for (let frame = 0; frame <= 100; frame++) {
        const p = frame / 100
        const pose = journeyPose(p)
        camera.aspect = aspect
        camera.fov = journeyFov(p, aspect)
        camera.position.fromArray(pose.position)
        camera.lookAt(...pose.target)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld(true)
        frustum.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
        const a = frustum.intersectsBox(lab)
        const b = frustum.intersectsBox(annex)
        expect(a || b).toBe(true)
        if (p <= .2) expect(b).toBe(false)
        if (p >= .8) expect(a).toBe(false)
        if (p === .5) expect(a && b).toBe(true)
        if (p === 1) for (const { dial, bedrock } of variants) {
          // NDC spans -1..1. Keep the whole dial and the far-right stone,
          // not just the center of either bounding box.
          const left = dial.max.clone().setX(dial.min.x).project(camera)
          expect(left.x).toBeGreaterThan(-.93)
          expect(bedrock.max.clone().project(camera).x).toBeLessThan(.90)
          if (aspect >= 1.6 && aspect <= 2) {
            expect(dial.max.clone().setZ(dial.min.z).project(camera).y).toBeLessThan(.87)
            expect(bedrock.min.clone().setZ(bedrock.max.z).project(camera).y).toBeGreaterThan(-.95)
          }
        }
        if (aspect >= 1.6 && aspect <= 2) {
          if (p === 0) expect(lab.min.clone().setZ(lab.max.z).project(camera).x).toBeGreaterThan(-1)
          if (p === 1) expect(annex.max.clone().project(camera).x).toBeLessThan(1)
        }
      }
    }
  })

  it('restores the previous render target and rejects a probe with no draw', async () => {
    const previous = {}
    const target = vi.fn()
    const renderer = {
      getRenderTarget: () => previous, setRenderTarget: target, getContext: () => ({ isContextLost: () => false }),
      info: { render: { frame: 5, calls: 0, triangles: 0 } }, render: vi.fn(),
    } as unknown as WebGLRenderer
    const root = new Group()
    await expect(prepareNeighbor(renderer, new Scene(), root, new AbortController().signal,
      async () => {}, () => {})).rejects.toThrow('No neighbour draw')
    expect(target).toHaveBeenLastCalledWith(previous)
    expect(root.parent).toBeNull()
  })
})
