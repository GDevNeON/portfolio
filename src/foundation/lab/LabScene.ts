import * as THREE from 'three'
import type { Quality } from '../runtime/types'
import { CRYSTAL_OBJECT, CRYSTAL_SURFACE } from '../runtime/anchors'
import { labAsset } from '../config/labManifest'
import { gltfManifest, loadGltf, type LoadSession } from '../runtime/loadGltf'

export const labRoots = ['rock_cluster', 'crystal_cluster', 'carved_fragment', 'organic_segment'] as const
type LabAsset = Awaited<ReturnType<typeof loadGltf>>

function studyFile(quality: Quality, codec: 'baseline' | 'draco') {
  const variant = codec === 'draco' ? 'draco' : quality
  return { ...labAsset(variant), variant, codec }
}

function joint(root: THREE.Object3D, name: string) {
  const node = root.getObjectByName(name)
  if (!node) throw new Error('Laboratory joint missing: ' + name)
  return { node, rest: node.quaternion.clone() }
}

export class LabScene {
  readonly root: THREE.Group
  readonly metrics: LabAsset['metrics']
  readonly file: Pick<ReturnType<typeof studyFile>, 'path' | 'sha256' | 'variant'>
  readonly ambientMesh: THREE.SkinnedMesh
  readonly readingSurface: THREE.Mesh | null
  private readonly release: () => void
  private readonly joints: ReturnType<typeof joint>[]
  private readonly restBounds: THREE.Box3
  private readonly halfWidth: number
  private readonly corners: THREE.Vector3[] = []
  private readonly eye = new THREE.Vector3()

  private constructor(asset: LabAsset, file: ReturnType<typeof studyFile>) {
    this.file = { path: file.path, sha256: file.sha256, variant: file.variant }
    this.root = asset.root
    this.metrics = asset.metrics
    this.release = asset.release
    if (labRoots.some(name => !this.root.getObjectByName(name))) throw new Error('Laboratory root missing')
    const surface = this.root.getObjectByName(CRYSTAL_OBJECT)?.getObjectByName(CRYSTAL_SURFACE)
    this.readingSurface = surface instanceof THREE.Mesh ? surface : null
    const pivot = joint(this.root, 'organic_segment')
    const skin = pivot.node.getObjectByName('organic_skin')
    if (!(skin instanceof THREE.SkinnedMesh)) throw new Error('Laboratory skin missing')
    this.ambientMesh = skin
    this.joints = [pivot, joint(pivot.node, 'segment_1'), joint(pivot.node, 'segment_2')]

    // Capture bind-space bounds before the first sway, including after codec or quality changes.
    this.root.updateMatrixWorld(true)
    this.restBounds = new THREE.Box3().setFromObject(this.root)
    // The low-poly rock differs by 2 cm. Use the outer faces of the enclosing
    // decimetre cells so neither quality changes nor the swaying tip pump the lens.
    const min = this.restBounds.min.clone().multiplyScalar(10).round().addScalar(-.5).multiplyScalar(.1)
    const max = this.restBounds.max.clone().multiplyScalar(10).round().addScalar(.5).multiplyScalar(.1)
    max.x += .5
    this.halfWidth = Math.max(-min.x, max.x)
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      this.corners.push(new THREE.Vector3(x, y, z))
    }
  }

  static manifest(quality: Quality, codec: 'baseline' | 'draco') {
    return gltfManifest(studyFile(quality, codec))
  }

  static async load(quality: Quality, session: LoadSession, transferred: () => void, codec: 'baseline' | 'draco' = 'baseline') {
    const file = studyFile(quality, codec)
    const asset = await loadGltf(file, session, transferred)
    try { return new LabScene(asset, file) }
    catch (error) { asset.release(); throw error }
  }

  sampleAmbient(seconds: number) {
    // Absolute offsets from the authored rotations. Neither reversing the camera nor
    // slowing the clock for reading can reverse or reset the pose.
    const phase = seconds * 1.45
    const [base, middle, tip] = this.joints
    base.node.quaternion.copy(base.rest)
    base.node.rotateZ(.115 * Math.sin(phase))
    base.node.rotateX(.045 * Math.sin(.72 * phase))
    middle.node.quaternion.copy(middle.rest)
    middle.node.rotateZ(.065 * Math.sin(phase) - .025 * Math.sin(2 * phase))
    tip.node.quaternion.copy(tip.rest)
    tip.node.rotateZ(.085 * Math.sin(phase) - .04 * Math.sin(2 * phase))
  }

  overviewFov(camera: THREE.PerspectiveCamera, distance: number, near: boolean) {
    // Fit in camera space. A stable horizontal floor prevents a sudden zoom
    // when all four specimens overlap in profile; resize changes only the lens.
    let tangent = this.halfWidth / (distance * camera.aspect)
    for (const point of this.corners) {
      const { x, y, z } = this.eye.copy(point).applyMatrix4(camera.matrixWorldInverse)
      tangent = Math.max(tangent, Math.max(Math.abs(x) / camera.aspect, Math.abs(y)) / -z)
    }
    const fill = near ? .98 : .9
    return Math.max(18, THREE.MathUtils.radToDeg(2 * Math.atan(tangent / fill)))
  }

  getStats() {
    let meshes = 0, triangles = 0, skins = 0, mappedMaterials = 0
    this.root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      meshes++; triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3
      if (object instanceof THREE.SkinnedMesh) skins++
      for (const mat of Array.isArray(object.material) ? object.material : [object.material]) {
        if (mat instanceof THREE.MeshStandardMaterial && mat.map && mat.normalMap && mat.roughnessMap) mappedMaterials++
      }
    })
    const bounds = this.restBounds
    return { meshes, triangles, skins, mappedMaterials, roots: labRoots.filter(name => this.root.getObjectByName(name)), bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() } }
  }
  dispose() { this.release() }
}
