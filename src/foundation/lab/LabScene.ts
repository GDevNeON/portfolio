import * as THREE from 'three'
import type { Quality } from '../runtime/types'
import { labAsset } from '../config/labManifest'
import { loadGltf, type LoadSession } from '../runtime/loadGltf'

export const labRoots = ['rock_cluster', 'crystal_cluster', 'carved_fragment', 'organic_segment'] as const
export class LabScene {
  readonly root: THREE.Group
  readonly metrics: Awaited<ReturnType<typeof loadGltf>>['metrics']
  private release: () => void
  private constructor(asset: Awaited<ReturnType<typeof loadGltf>>) {
    this.root = asset.root; this.metrics = asset.metrics; this.release = asset.release
  }
  static async load(quality: Quality, session: LoadSession, transferred: () => void, codec: 'baseline' | 'draco' = 'baseline') {
    const asset = await loadGltf({ ...labAsset(codec === 'draco' ? 'draco' : quality), codec }, session, transferred)
    const result = new LabScene(asset)
    if (labRoots.some(name => !result.root.getObjectByName(name))) { result.dispose(); throw new Error('Laboratory root missing') }
    return result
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
    const bounds = new THREE.Box3().setFromObject(this.root)
    return { meshes, triangles, skins, mappedMaterials, roots: labRoots.filter(name => this.root.getObjectByName(name)), bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() } }
  }
  dispose() { this.release() }
}
