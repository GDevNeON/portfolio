import * as THREE from 'three'

export const VIXIE_ANCHOR_ID = 'lab-vixie-crystal'
export const CRYSTAL_OBJECT = 'crystal_cluster'
export const CRYSTAL_SURFACE = 'crystal_0'

// Authored in crystal_0 local space on the upper front-right facet. A 12 mm
// stand-off from the triangle avoids flickering without ignoring self-occlusion.
const facet = [.2069190611, 1.8120595676, .1918759792] as const

export function crystalPoint(surface: THREE.Mesh, target = new THREE.Vector3()) {
  return surface.localToWorld(target.fromArray(facet))
}

export type AnchorProjection = Readonly<{
  id: typeof VIXIE_ANCHOR_ID
  objectId: typeof CRYSTAL_OBJECT
  meshId: typeof CRYSTAL_SURFACE
  world: readonly [number, number, number]
  x: number
  y: number
  width: number
  height: number
  depth: number
  inFrame: boolean
  occluded: boolean
  visible: boolean
}>

type Viewport = { width: number; height: number }
type Listener = (projection: AnchorProjection | null) => void

/** CSS coordinates relative to the canvas, not device pixels or page scroll. */
export class AnchorProjector {
  private readonly eye = new THREE.Vector3()
  private readonly direction = new THREE.Vector3()
  private readonly projected = new THREE.Vector3()
  private readonly ray = new THREE.Raycaster()
  private readonly hits: THREE.Intersection[] = []

  project(
    point: THREE.Vector3, camera: THREE.PerspectiveCamera, lab: THREE.Object3D,
    { width, height }: Viewport,
  ): AnchorProjection {
    const ndc = this.projected.copy(point).applyMatrix4(camera.matrixWorldInverse)
    const depth = -ndc.z
    // Never divide by zero or mirror an anchor from behind the viewer.
    const inDepth = depth >= camera.near && depth <= camera.far
    if (inDepth) ndc.applyMatrix4(camera.projectionMatrix)
    const inFrame = inDepth && width > 0 && height > 0 && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1
    const occluded = inFrame && this.blocked(point, depth, camera, lab)
    return {
      id: VIXIE_ANCHOR_ID, objectId: CRYSTAL_OBJECT, meshId: CRYSTAL_SURFACE,
      world: [point.x, point.y, point.z], depth, width, height,
      x: inDepth ? (ndc.x + 1) * width / 2 : 0,
      y: inDepth ? (1 - ndc.y) * height / 2 : 0,
      inFrame, occluded, visible: inFrame && !occluded,
    }
  }

  private blocked(point: THREE.Vector3, depth: number, camera: THREE.PerspectiveCamera, lab: THREE.Object3D) {
    const eye = this.eye.setFromMatrixPosition(camera.matrixWorld)
    const distance = this.direction.subVectors(point, eye).length()
    this.ray.set(eye, this.direction.normalize())
    this.ray.layers.mask = camera.layers.mask
    this.ray.near = camera.near * distance / depth
    this.ray.far = distance - .001
    // The divider and lettering are *not* lab children. Test visible triangles
    // only, including the far side of this very crystal, never a projected box.
    let blocked = false
    lab.traverseVisible(object => {
      if (blocked || !(object instanceof THREE.Mesh) || !camera.layers.test(object.layers)) return
      const material: THREE.Material | THREE.Material[] = object.material
      if (!Array.isArray(material) && !material.visible) return
      object.raycast(this.ray, this.hits)
      blocked = this.hits.some(hit => !Array.isArray(material) || material[hit.face?.materialIndex ?? 0]?.visible)
      this.hits.length = 0
    })
    return blocked
  }
}

/** The position channel is independent of the throttled React status store.
 * A stationary camera need not touch DOM styles on every ambient frame. */
export class AnchorBridge {
  private readonly listeners = new Set<Listener>()
  private value: AnchorProjection | null = null
  get current() { return this.value }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener)
    listener(this.value)
    return () => { this.listeners.delete(listener) }
  }

  publish(next: AnchorProjection | null) {
    const previous = this.value
    if (previous === next || (previous && next &&
      previous.x === next.x && previous.y === next.y && previous.depth === next.depth &&
      previous.width === next.width && previous.height === next.height &&
      previous.occluded === next.occluded && previous.inFrame === next.inFrame &&
      previous.world.every((component, i) => component === next.world[i]))) return
    this.value = next
    this.listeners.forEach(listener => listener(next))
  }
}
