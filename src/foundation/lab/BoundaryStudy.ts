import * as THREE from 'three'
import { annexAsset } from '../config/annexManifest'
import { gltfManifest, loadGltf, type LoadSession } from '../runtime/loadGltf'
import type { CameraPose, Quality } from '../runtime/types'

const elevation = 1.45
const depth = 9.5
const distance = Math.hypot(elevation, depth)
const ease = (p: number) => p * p * (3 - 2 * p)

// Ease the last correction in travelled distance rather than raw time.
// Its slope in q never exceeds 1.25: even the slowest final increment
// retains more than half the original forward motion. No reversal at 1.
function finalFraming(progress: number) {
  if (progress <= .8) return 0
  const start = ease(.8)
  const q = (ease(progress) - start) / (1 - start)
  return q * (1 - (1 - q) ** 3)
}

export function journeyPose(progress: number): CameraPose {
  // The asymmetrical rock reaches x=-4.48. Give its leading edge room in
  // the narrow 1.6:1 layout without shifting the two gates or the join.
  const lead = 1 - ease(Math.min(1, progress / .2))
  const x = -1.6 + 11.4 * ease(progress) - .55 * lead - .43 * finalFraming(progress)
  return { position: [x, 1.3 + elevation, depth], target: [x, 1.3, 0] }
}

export function journeyFov(progress: number, aspect: number) {
  // Both quality variants use the same track and lens. At either gate even
  // the neighbour's far corners are still outside the horizontal frustum.
  const opening = ease(Math.max(0, 1 - Math.abs(progress - .5) / .3))
  const center = THREE.MathUtils.clamp(3.35 * aspect, 3.7, 13)
  const edge = Math.min(center, 7.5)
  const track = THREE.MathUtils.lerp(edge, center, opening)
  const width = track + Math.max(0, 6.25 - track) * finalFraming(progress)
  return THREE.MathUtils.radToDeg(2 * Math.atan(width / (2 * aspect * distance)))
}

export class BoundaryStudy {
  readonly root: THREE.Group
  private readonly release: () => void

  private constructor(asset: Awaited<ReturnType<typeof loadGltf>>, detail: boolean) {
    this.root = asset.root
    this.release = asset.release
    const authored = this.root.getObjectByName(detail ? 'annex_detail' : 'annex')
    if (!authored) throw new Error('Missing authored annex root')
    const bounds = new THREE.Box3().setFromObject(authored)
    if (bounds.isEmpty() || ![...bounds.min, ...bounds.max].every(Number.isFinite)) {
      throw new Error('Invalid annex bounds')
    }
    if (!detail && (bounds.min.x > -3.6 || bounds.max.x < 3.6 || bounds.max.y < 2.5 ||
      bounds.min.x < -4 || bounds.max.x > 4 || Math.abs(bounds.min.y) > .1)) {
      throw new Error('Invalid annex alignment')
    }
    // The optional inlay and both silhouettes share one local origin.
    this.root.position.x = 7.95
    this.root.updateMatrixWorld(true)
  }

  static manifest(variant: Quality | 'detail') {
    const [file] = gltfManifest(annexAsset(variant))
    return { ...file, sceneIds: ['annex'], required: variant !== 'detail' }
  }

  static async load(variant: Quality | 'detail', session: LoadSession, transferred?: () => void) {
    const asset = await loadGltf(annexAsset(variant), session, transferred)
    try { return new BoundaryStudy(asset, variant === 'detail') }
    catch (error) { asset.release(); throw error }
  }

  dispose() { this.release() }
}

type Compiler = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, signal: AbortSignal) => Promise<void>

/** Validate the incoming geometry alone. Never clear, resize, or reparent the live canvas. */
export async function prepareNeighbor(
  renderer: THREE.WebGLRenderer, world: THREE.Scene, root: THREE.Group, signal: AbortSignal,
  compile: Compiler, compiled: () => void,
) {
  signal.throwIfAborted()
  const stage = new THREE.Scene()
  for (const child of world.children) if (child instanceof THREE.Light) stage.add(child.clone())
  stage.add(root)
  const bounds = new THREE.Box3().setFromObject(root)
  const center = bounds.getCenter(new THREE.Vector3())
  const radius = Math.max(.1, bounds.getSize(new THREE.Vector3()).length() / 2)
  const camera = new THREE.PerspectiveCamera(45, 1, .01, 100)
  camera.position.copy(center).add(new THREE.Vector3(0, radius * .4, radius * 2.8))
  camera.lookAt(center)
  camera.updateMatrixWorld(true)
  try {
    await compile(renderer, stage, camera, signal)
    signal.throwIfAborted()
    compiled()
    signal.throwIfAborted()
    const prior = renderer.getRenderTarget()
    const probe = new THREE.WebGLRenderTarget(32, 32)
    try {
      const frame = renderer.info.render.frame
      renderer.setRenderTarget(probe)
      renderer.render(stage, camera)
      const stats = renderer.info.render
      if (renderer.getContext().isContextLost() || stats.frame === frame || !stats.calls || !stats.triangles) {
        throw new Error('No neighbour draw')
      }
    } finally {
      renderer.setRenderTarget(prior)
      probe.dispose()
    }
  } finally {
    stage.clear()
  }
}
