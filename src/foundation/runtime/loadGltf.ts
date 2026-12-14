import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ResourcePool, type Owner } from './ResourcePool'

export type LoadSession = { signal: AbortSignal; pool: ResourcePool }
export type GltfAsset = { path: string; bytes: number; sha256: string; codec?: 'baseline' | 'draco' }
export function retainTree(pool: ResourcePool, owner: Owner, root: THREE.Object3D) {
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    pool.retain(owner, object.geometry)
    if (object instanceof THREE.SkinnedMesh) pool.retain(owner, object.skeleton)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      pool.retain(owner, material)
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) {
        pool.retain(owner, value)
        if (typeof ImageBitmap !== 'undefined' && value.source.data instanceof ImageBitmap) pool.retain(owner, value.source.data)
      }
    }
  })
}

/** Keeps parsed sources distinct from skeleton instances and shared GPU resources. */
export function ownGltf(gltf: Pick<GLTF, 'scene'>, session: LoadSession) {
  const sourceOwner = {}, instanceOwner = {}
  retainTree(session.pool, sourceOwner, gltf.scene)
  let root: THREE.Group
  try {
    root = clone(gltf.scene) as THREE.Group
    retainTree(session.pool, instanceOwner, root)
  } catch (error) { session.pool.disposeOwner(instanceOwner); throw error }
  finally { session.pool.disposeOwner(sourceOwner) }
  let released = false
  const release = () => {
    if (released) return
    released = true; root.removeFromParent(); session.pool.disposeOwner(instanceOwner)
  }
  if (session.signal.aborted) { release(); session.signal.throwIfAborted() }
  return { root, release }
}

export async function loadGltf(asset: GltfAsset, session: LoadSession, transferred: () => void = () => {}) {
  const started = performance.now()
  const response = await fetch(asset.path, { signal: session.signal })
  if (!response.ok) throw new Error(`GLB HTTP ${response.status}`)
  const bytes = await response.arrayBuffer()
  if (bytes.byteLength !== asset.bytes) throw new Error('GLB size mismatch')
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  if (hash !== asset.sha256) throw new Error('GLB integrity mismatch')
  session.signal.throwIfAborted(); transferred()
  const transferMs = performance.now() - started
  const decoder = asset.codec === 'draco' ? new DRACOLoader().setDecoderPath('/foundation/decoders/draco/').setWorkerLimit(1) : null
  const loader = new GLTFLoader()
  if (decoder) loader.setDRACOLoader(decoder)
  const parseStarted = performance.now()
  const gltf = await loader.parseAsync(bytes, '/foundation/lab/').finally(() => decoder?.dispose())
  const owned = ownGltf(gltf, session)
  return { ...owned, metrics: { bytes: bytes.byteLength, transferMs, parseMs: performance.now() - parseStarted, codec: asset.codec ?? 'baseline' } }
}
