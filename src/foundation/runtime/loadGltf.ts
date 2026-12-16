import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ResourcePool, type Owner } from './ResourcePool'
import { labManifest } from '../config/labManifest'
import { transport, type NetworkHints } from '../loading/network'
import type { AssetSession, AssetManifestEntry } from '../loading/AssetSession'

export type LoadSession = {
  signal: AbortSignal
  pool: ResourcePool
  progress?: AssetSession
  network?: NetworkHints
  /** An already downloaded payload, keyed by content hash. Never skip integrity on reuse. */
  cachedBytes?: Pick<ReadonlyMap<string, ArrayBuffer>, 'get'>
  remember?: (hash: string, bytes: ArrayBuffer) => void
  transfer?: <T>(signal: AbortSignal, run: () => Promise<T>) => Promise<T>
}
type FileRecord = { path: string; bytes: number; sha256: string }
export type GltfAsset = FileRecord & { codec?: 'baseline' | 'draco'; variant?: string }
type Payload = AssetManifestEntry & { bytes: number; hash: string }
const decoderPath = '/foundation/decoders/draco/'

export function gltfManifest(asset: GltfAsset): readonly Payload[] {
  const entry = (file: FileRecord, variant: string): Payload => ({
    id: file.path, url: file.path, bytes: file.bytes, hash: file.sha256,
    sceneIds: ['lab'], variant, required: true,
  })
  const result = [entry(asset, asset.variant ?? asset.codec ?? 'baseline')]
  if (asset.codec === 'draco') {
    for (const name of ['draco_wasm_wrapper.js', 'draco_decoder.wasm']) {
      const decoder = labManifest.decoders.find(file => file.path === decoderPath + name)
      if (!decoder) throw new Error('Missing decoder manifest entry')
      result.push(entry(decoder, 'draco'))
    }
  }
  return result
}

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

async function readBody(file: Payload, { signal, progress, network }: LoadSession) {
  const read = transport(signal, network)
  const response = await read(() => fetch(file.url, { signal }))
  signal.throwIfAborted()
  if (!response.ok) throw new Error('Asset HTTP ' + response.status)
  if (!response.body) {
    const bytes = await read(() => response.arrayBuffer())
    signal.throwIfAborted()
    progress?.received(file.id, bytes.byteLength)
    return bytes
  }

  // The manifest describes the decoded response body. Content-Length may be
  // missing, compressed by the server or a length for a different response.
  const bytes = new Uint8Array(file.bytes)
  const reader = response.body.getReader()
  const cancel = () => { void reader.cancel().catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })
  let offset = 0
  try {
    while (true) {
      const chunk = await read(() => reader.read())
      signal.throwIfAborted()
      if (chunk.done) break
      if (offset + chunk.value.byteLength > bytes.length) throw new Error('Oversized asset')
      bytes.set(chunk.value, offset)
      offset += chunk.value.byteLength
      progress?.received(file.id, offset)
      signal.throwIfAborted()
    }
    if (offset !== bytes.length) throw new Error('Incomplete asset')
    return bytes.buffer
  } catch (error) {
    if (!signal.aborted) cancel()
    throw error
  } finally {
    signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

export async function readVerifiedPayload(file: Payload, session: LoadSession): Promise<ArrayBuffer> {
  const { progress, signal } = session
  try {
    signal.throwIfAborted()
    progress?.begin(file.id)
    signal.throwIfAborted()
    const cached = session.cachedBytes?.get(file.hash)
    const request = () => readBody(file, session)
    const bytes = cached ?? await (session.transfer ? session.transfer(signal, request) : request())
    signal.throwIfAborted()
    if (bytes.byteLength !== file.bytes) throw new Error('Asset size mismatch')
    progress?.verifying(file.id)
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    signal.throwIfAborted()
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    if (hash !== file.hash) throw new Error('Asset integrity mismatch')
    if (!cached) session.remember?.(file.hash, bytes)
    progress?.complete(file.id, cached !== undefined)
    return bytes
  } catch (error) {
    progress?.fail(file.id)
    throw error
  }
}

export async function loadGltf(asset: GltfAsset, session: LoadSession, transferred: () => void = () => {}) {
  const started = performance.now()
  const [main, ...dependencies] = gltfManifest(asset)
  const bytes = await readVerifiedPayload(main, session)
  const loader = new GLTFLoader()
  const blobs = new Map<string, string>()
  const manager = new THREE.LoadingManager()
  const cancel = () => manager.abort()
  let decoder: DRACOLoader | undefined
  try {
    if (dependencies.length) {
      if (typeof WebAssembly !== 'object') throw new Error('WASM decoder unavailable')
      for (const detail of dependencies) {
        const payload = await readVerifiedPayload(detail, session)
        session.signal.throwIfAborted()
        const type = detail.url.endsWith('.wasm') ? 'application/wasm' : 'text/javascript'
        blobs.set(detail.url, URL.createObjectURL(new Blob([payload], { type })))
      }
      // The decoder's private FileLoader reads only the two verified objects.
      // Never fetch them twice or include embedded texture URLs in the denominator.
      manager.setURLModifier(url => {
        const blob = blobs.get(url)
        if (!blob) throw new Error('Undeclared decoder dependency')
        return blob
      })
      decoder = new DRACOLoader(manager).setDecoderPath(decoderPath).setWorkerLimit(1)
      loader.setDRACOLoader(decoder)
      session.signal.addEventListener('abort', cancel, { once: true })
    }
    session.signal.throwIfAborted()
    transferred()
    session.signal.throwIfAborted()
    const parseStarted = performance.now()
    const gltf = await loader.parseAsync(bytes, '/foundation/lab/')
    const owned = ownGltf(gltf, session)
    return {
      ...owned,
      metrics: {
        bytes: bytes.byteLength, transferMs: parseStarted - started,
        parseMs: performance.now() - parseStarted, codec: asset.codec ?? 'baseline',
      },
    }
  } finally {
    session.signal.removeEventListener('abort', cancel)
    decoder?.dispose()
    for (const blob of blobs.values()) URL.revokeObjectURL(blob)
  }
}
