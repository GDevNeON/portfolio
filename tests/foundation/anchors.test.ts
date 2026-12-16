// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { labAsset } from '../../src/foundation/config/labManifest'
import { LabScene } from '../../src/foundation/lab/LabScene'
import { TypeInWorld } from '../../src/foundation/lab/TypeInWorld'
import {
  AnchorBridge, AnchorProjector, crystalPoint, VIXIE_ANCHOR_ID,
} from '../../src/foundation/runtime/anchors'
import { ResourcePool } from '../../src/foundation/runtime/ResourcePool'
import { RuntimeController } from '../../src/foundation/runtime/RuntimeController'

const viewport = { width: 800, height: 450 }

function view(progress: number) {
  const camera = new THREE.PerspectiveCamera(27, viewport.width / viewport.height, .1, 100)
  camera.position.set(12 * Math.sin(Math.PI * progress), 3.7, 12 * Math.cos(Math.PI * progress))
  camera.lookAt(0, 1.3, 0)
  camera.updateMatrixWorld()
  return camera
}

describe('object to viewport', () => {
  it('projects in CSS pixels with an inverted y, and clips instead of pinning a point to the edge', () => {
    const lab = new THREE.Group()
    const camera = new THREE.PerspectiveCamera(90, 2, .1, 100)
    const pin = new AnchorProjector()
    const sample = (x: number, y: number, z: number) =>
      pin.project(new THREE.Vector3(x, y, z), camera, lab, { width: 640, height: 320 })
    const point = sample(2, 1, -2)
    expect(point.x).toBeCloseTo(480)
    expect(point.y).toBeCloseTo(80)
    expect(point).toMatchObject({ id: VIXIE_ANCHOR_ID, inFrame: true, depth: 2, visible: true })
    expect(sample(5, 0, -2).x).toBeGreaterThan(640)
    for (const p of [sample(5, 0, -2), sample(0, 4, -2), sample(0, 0, 1), sample(0, 0, 0),
      sample(0, 0, -.09), sample(0, 0, -101)]) {
      expect(p).toMatchObject({ visible: false, inFrame: false, occluded: false })
      expect(Number.isFinite(p.x + p.y)).toBe(true)
    }
  })

  it('does not confuse the bounds of a hole, a hidden object or a farther surface with a blocker', () => {
    const camera = new THREE.PerspectiveCamera()
    const pin = new AnchorProjector()
    const lab = new THREE.Group()
    const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .7, 32), new THREE.MeshBasicMaterial())
    lab.add(ring)
    const check = () => {
      lab.updateMatrixWorld()
      return pin.project(new THREE.Vector3(0, 0, -4), camera, lab, viewport)
    }
    ring.position.z = -2
    expect(check().visible).toBe(true)
    ring.position.x = .45
    expect(check()).toMatchObject({ inFrame: true, occluded: true, visible: false })
    lab.visible = false
    expect(check().visible).toBe(true)
    lab.visible = true
    ring.material.visible = false
    expect(check().visible).toBe(true)
    ring.material.visible = true
    ring.layers.set(2)
    expect(check().visible).toBe(true)
    ring.layers.set(0)
    ring.position.z = -5
    expect(check().visible).toBe(true)
    ring.geometry.dispose()
    ring.material.dispose()
  })

  it('follows nested transforms and publishes a stationary pose only once, even across late subscriptions', () => {
    const parent = new THREE.Group()
    parent.position.set(-1, .25, .3)
    parent.rotation.y = .5
    const surface = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial())
    surface.position.x = .4
    parent.add(surface)
    const point = crystalPoint(surface)
    const local = point.clone().applyMatrix4(surface.matrixWorld.clone().invert())
    expect(local.x).toBeCloseTo(.2069190611, 9)
    expect(local.y).toBeCloseTo(1.8120595676, 9)
    expect(local.z).toBeCloseTo(.1918759792, 9)
    const bridge = new AnchorBridge()
    const pin = new AnchorProjector()
    const measure = () => pin.project(point, view(.12), new THREE.Group(), viewport)
    const callback = vi.fn()
    const stop = bridge.subscribe(callback)
    bridge.publish(measure())
    bridge.publish(measure())
    expect(callback).toHaveBeenCalledTimes(2)
    const late = vi.fn()
    const unsubscribe = bridge.subscribe(late)
    expect(late).toHaveBeenCalledWith(bridge.current)
    unsubscribe()
    bridge.publish(null)
    bridge.publish(null)
    expect(callback).toHaveBeenLastCalledWith(null)
    stop()
    bridge.publish(measure())
    expect(callback).toHaveBeenCalledTimes(3)
    expect(late).toHaveBeenCalledTimes(1)
    surface.geometry.dispose()
    surface.material.dispose()
  })
})

describe('depth-tested word and divider', () => {
  it('has solid strokes, open counters in e and O, a nonzero extrusion and a single resource owner', () => {
    const scene = new THREE.Scene()
    const pool = new ResourcePool()
    const study = new TypeInWorld(scene, pool)
    const { word, divider, root } = study
    root.updateMatrixWorld()
    expect(scene.getObjectByName('lab-word-NeON')).toBe(word)
    expect(word.geometry).toBeInstanceOf(THREE.ExtrudeGeometry)
    expect(word.material).toMatchObject({ depthTest: true, depthWrite: true, map: null })
    const bounds = new THREE.Box3().setFromObject(word)
    expect(bounds.max.z).toBeLessThan(-1)
    expect(bounds.max.z - bounds.min.z).toBeGreaterThan(.07)
    const solid = (x: number, y: number) => {
      const from = new THREE.Vector3(x, y, 5).add(word.position)
      return new THREE.Raycaster(from, new THREE.Vector3(0, 0, -1)).intersectObject(word).length > 0
    }
    expect([.27, 2.14, 3.55, 5.8].map(x => solid(x, .96))).toEqual([true, true, true, true])
    expect(solid(2.65, 1.01)).toBe(false)
    expect(solid(4.38, .96)).toBe(false)
    expect(pool.ownerCount).toBe(1)
    expect(pool.size).toBe(4)
    const disposals = [word.geometry, word.material as THREE.Material, divider.geometry, divider.material as THREE.Material]
      .map(item => vi.spyOn(item, 'dispose'))
    study.dispose()
    study.dispose()
    for (const spy of disposals) expect(spy).toHaveBeenCalledTimes(1)
    expect(scene.children).toHaveLength(0)
    expect(pool.size + pool.ownerCount).toBe(0)
  })

  it('roots the curve at the actual point and hides the word, not the divider, from the back', () => {
    const study = new TypeInWorld(new THREE.Scene(), new ResourcePool())
    const crystal = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial())
    crystal.position.set(-1.25, 0, 0)
    for (const progress of [0, .12, .34, .68, 1]) {
      study.place(crystal, view(progress))
      expect(study.diagnostics().visible).toBe(progress < .5)
      expect(study.divider.visible).toBe(true)
    }
    const curve = (study.divider.geometry as THREE.TubeGeometry).parameters.path
    const sample = (t: number) => study.divider.localToWorld(curve.getPoint(t))
    expect(sample(0).distanceTo(crystalPoint(crystal))).toBeLessThan(1e-7)
    expect(sample(.72).distanceTo(sample(0).lerp(sample(1), .72))).toBeGreaterThan(.04)
    crystal.geometry.dispose()
    crystal.material.dispose()
    study.dispose()
  })
})

// Real manifest, files, SHA checks, GLTFLoader and skin/camera matrices. Only
// texture decoding, file transport and the GPU boundary are substituted here.
// Actual depth-buffer occlusion and context restoration are separate Edge checks.
vi.mock('three', async original => {
  const real = await original<typeof import('three')>()
  class Renderer {
    info = { render: { frame: 0, calls: 1, triangles: 1 }, memory: {}, programs: [] }
    readonly domElement: HTMLCanvasElement
    constructor({ canvas }: { canvas: HTMLCanvasElement }) { this.domElement = canvas }
    getContext() { return { isContextLost: () => false } }
    setClearColor() {}
    setPixelRatio() {}
    setSize() {}
    render(scene: THREE.Scene) { scene.updateMatrixWorld(true); this.info.render.frame++ }
    dispose() {}
    forceContextLoss() {}
  }
  return { ...real, WebGLRenderer: Renderer }
})

const runtimes: RuntimeController[] = []
afterEach(() => {
  for (const runtime of runtimes.splice(0)) runtime.dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

function localAssets() {
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('createImageBitmap', undefined)
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:local-lab-texture' }
    static revokeObjectURL() {}
  })
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation((_url, onLoad) => {
    const texture = new THREE.Texture(document.createElement('img'))
    onLoad?.(texture)
    return texture
  })
  const fetch = vi.fn(async (path: string) => {
    if (![labAsset('full').path, labAsset('low').path].includes(path)) throw new Error('Unexpected file request')
    const data = readFileSync('public' + path)
    return { ok: true, body: null, arrayBuffer: async () => Uint8Array.from(data).buffer }
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

describe('crystal study integration', () => {
  it.each(['full', 'low'] as const)('attaches to the same face on the actual %s asset and tests its back side', async quality => {
    localAssets()
    const pool = new ResourcePool()
    const lab = await LabScene.load(quality, { signal: new AbortController().signal, pool }, () => {})
    try {
      const surface = lab.readingSurface!
      expect(surface.parent?.name).toBe('crystal_cluster')
      expect(surface.name).toBe('crystal_0')
      const point = crystalPoint(surface)
      const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(surface.geometry.getAttribute('position'), i)
      const facet = new THREE.Triangle(vertex(19), vertex(53), vertex(49))
      const local = surface.worldToLocal(point.clone())
      const closest = facet.closestPointToPoint(local, new THREE.Vector3())
      expect(closest.distanceTo(local)).toBeCloseTo(.012, 4)
      const pin = new AnchorProjector()
      const samples = [0, .12, .34, .68, 1].map(p => pin.project(point, view(p), lab.root, viewport))
      expect(samples.every(p => p.inFrame)).toBe(true)
      expect(samples[0].visible).toBe(true)
      expect(samples[2].x).toBeGreaterThan(samples[0].x)
      expect(samples[4]).toMatchObject({ occluded: true, visible: false })
    } finally {
      lab.dispose()
      expect(pool.size).toBe(0)
    }
  })

  it('keeps one loop, pose, quality and the reading anchor through hiding, replacement and restoration', async () => {
    const fetch = localAssets()
    const visibility = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as WebGL2RenderingContext)
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(23)
    const host = document.createElement('div')
    Object.defineProperties(host, { clientWidth: { value: 800 }, clientHeight: { value: 450 } })
    document.body.append(host)
    const runtime = new RuntimeController()
    runtimes.push(runtime)
    const update = vi.fn()
    const stop = runtime.subscribeAnchor(update)
    expect(runtime.setAnchorStudy(true)).toBe(false)
    runtime.mount(host)
    expect(await runtime.retry()).toBe(true)
    const baseline = runtime.diagnostics()
    expect(baseline).toMatchObject({ anchor: null, worldType: null, anchorStudy: false, activeCallbacks: 1 })
    expect(runtime.setAnchorStudy(true)).toBe(true)
    expect(runtime.diagnostics()).toMatchObject({
      anchor: { visible: true, id: VIXIE_ANCHOR_ID }, cameraPose: baseline.cameraPose, labStats: baseline.labStats,
      owners: baseline.owners + 1, resources: baseline.resources + 4, activeCallbacks: 1,
    })
    expect(raf).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledTimes(1)
    runtime.setView(.34)
    runtime.setMode('reading', 'reading-panel')
    runtime.setPaused(true)
    const reading = runtime.diagnostics()
    const preserved = {
      cameraPose: reading.cameraPose, cameraProgress: .34, mode: 'reading', readingAnchor: 'reading-panel',
      anchorStudy: true, activeCallbacks: 0, paused: true,
    }
    visibility.mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(runtime.diagnostics()).toMatchObject({ ...preserved, anchor: null, worldType: null })
    expect(update).toHaveBeenLastCalledWith(null)
    visibility.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(runtime.diagnostics()).toMatchObject({ ...preserved, anchor: reading.anchor })
    expect(await runtime.setQuality('low')).toBe(true)
    expect(runtime.diagnostics()).toMatchObject({ ...preserved, quality: 'low', anchor: reading.anchor })
    const canvas = host.querySelector('canvas')!
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    expect(runtime.diagnostics()).toMatchObject({ ...preserved, lifecycle: 'context-lost', anchor: null, resources: 0 })
    canvas.dispatchEvent(new Event('webglcontextrestored'))
    expect(await runtime.retry()).toBe(true)
    expect(runtime.diagnostics()).toMatchObject({ ...preserved, quality: 'low', anchor: reading.anchor })
    const low = runtime.diagnostics()
    expect(runtime.setAnchorStudy(false)).toBe(true)
    expect(runtime.diagnostics()).toMatchObject({
      anchor: null, worldType: null, owners: low.owners - 1, resources: low.resources - 4, labStats: low.labStats,
    })
    stop()
    runtime.dispose()
    expect(runtime.diagnostics()).toMatchObject({ activeCallbacks: 0, owners: 0, resources: 0 })
  })
})
