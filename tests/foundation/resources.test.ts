// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { ResourcePool } from '../../src/foundation/runtime/ResourcePool'
import { ownGltf } from '../../src/foundation/runtime/loadGltf'

describe('resource ownership', () => {
  it('retains shared texture until the last owner; repeated operations are safe', () => {
    const pool = new ResourcePool(), a = {}, b = {}, texture = new THREE.Texture()
    const dispose = vi.spyOn(texture, 'dispose')
    pool.retain(a, texture); pool.retain(a, texture); pool.retain(b, texture)
    pool.disposeOwner(a); pool.disposeOwner(a); expect(dispose).not.toHaveBeenCalled()
    pool.release(b, texture); pool.disposeOwner(b)
    expect(dispose).toHaveBeenCalledTimes(1); expect(pool.size).toBe(0)
  })
  it('tracks render targets and closes shared image sources once', () => {
    const pool = new ResourcePool(), a = {}, b = {}, image = { close: vi.fn() }
    const target = new THREE.WebGLRenderTarget(4, 4), dispose = vi.spyOn(target, 'dispose')
    pool.retain(a, target); pool.retain(a, image); pool.retain(b, image)
    pool.disposeOwner(a); expect(dispose).toHaveBeenCalledTimes(1); expect(image.close).not.toHaveBeenCalled()
    pool.disposeOwner(b); expect(image.close).toHaveBeenCalledTimes(1)
  })
  it('separates runtime root and skeleton while keeping shared geometry alive', () => {
    const pool = new ResourcePool(), source = new THREE.Group(), geometry = new THREE.BoxGeometry()
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial())
    const bone = new THREE.Bone(); mesh.add(bone); mesh.bind(new THREE.Skeleton([bone])); source.add(mesh)
    const dispose = vi.spyOn(geometry, 'dispose')
    const loaded = ownGltf({ scene: source }, { pool, signal: new AbortController().signal })
    expect(loaded.root).not.toBe(source)
    expect((loaded.root.children[0] as THREE.SkinnedMesh).skeleton).not.toBe(mesh.skeleton)
    expect(dispose).not.toHaveBeenCalled()
    loaded.release(); loaded.release(); expect(dispose).toHaveBeenCalledTimes(1); expect(pool.ownerCount).toBe(0)
  })
  it('releases late parse result before it can attach after cancellation', async () => {
    const pool = new ResourcePool(), abort = new AbortController(), host = new THREE.Group(), source = new THREE.Group()
    const geometry = new THREE.BoxGeometry(); source.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()))
    const dispose = vi.spyOn(geometry, 'dispose')
    const result = Promise.resolve().then(() => ownGltf({ scene: source }, { pool, signal: abort.signal })).then(asset => host.add(asset.root))
    abort.abort()
    await expect(result).rejects.toThrow()
    expect(host.children).toHaveLength(0); expect(pool.size).toBe(0); expect(dispose).toHaveBeenCalledTimes(1)
  })
})
