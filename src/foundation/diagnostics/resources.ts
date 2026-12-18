import * as THREE from 'three'

type Dimensions = { width?: number; height?: number }
type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute

// Size of the arrays submitted for geometry. Interleaved views share a data
// store; separate attributes can legitimately use different slices of a GLB.
function geometrySize(geometries: Set<THREE.BufferGeometry>) {
  const buffers = new Set<THREE.BufferAttribute | THREE.InterleavedBuffer>()
  const add = (attribute: Attribute) => buffers.add(
    attribute instanceof THREE.InterleavedBufferAttribute ? attribute.data : attribute,
  )
  for (const geometry of geometries) {
    if (geometry.index) add(geometry.index)
    Object.values(geometry.attributes).forEach(add)
    for (const targets of Object.values(geometry.morphAttributes)) targets?.forEach(add)
  }
  let total = 0
  for (const buffer of buffers) {
    if (!ArrayBuffer.isView(buffer.array)) return null
    total += buffer.array.byteLength
  }
  return total
}

function describeTexture(texture: THREE.Texture, bindings: Set<string>) {
  const image = texture.image as Dimensions | null
  const width = image?.width ?? 0, height = image?.height ?? 0
  // This study imports ordinary 2D maps. Do not guess a size for compressed,
  // packed, incomplete, cube, render target or explicitly supplied mip data.
  const known = texture.format === THREE.RGBAFormat && texture.type === THREE.UnsignedByteType &&
    !(texture instanceof THREE.CompressedTexture) && !(texture instanceof THREE.CubeTexture) &&
    !(texture instanceof THREE.DataArrayTexture) && !(texture instanceof THREE.Data3DTexture) &&
    !texture.isRenderTargetTexture && !texture.mipmaps?.length &&
    Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0
  let mipLevels = 0, bytes = 0
  if (known) {
    let w = width, h = height
    for (;;) {
      bytes += w * h * 4
      mipLevels++
      if (!texture.generateMipmaps || (w === 1 && h === 1)) break
      w = Math.max(1, Math.floor(w / 2))
      h = Math.max(1, Math.floor(h / 2))
    }
  }
  return {
    name: texture.name, bindings: [...bindings].sort(), width: width || null, height: height || null,
    format: texture.format, type: texture.type, colorSpace: texture.colorSpace,
    storage: known ? 'RGBA8' : null, generateMipmaps: texture.generateMipmaps,
    mipLevels: known ? mipLevels : null, estimatedBytes: known ? bytes : null,
  }
}

/** Called only at explicit measurement boundaries, never in the frame loop. */
export function describeResources(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const owners = new Map<THREE.Material, Set<string>>()
  const maps = new Map<THREE.Texture, Set<string>>()
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!owners.has(material)) owners.set(material, new Set())
      owners.get(material)!.add(object.name)
    }
  })
  const materials = Array.from(owners, ([material, meshes]) => {
    for (const [slot, texture] of Object.entries(material)) {
      if (!(texture instanceof THREE.Texture)) continue
      if (!maps.has(texture)) maps.set(texture, new Set())
      maps.get(texture)!.add(material.name + '.' + slot)
    }
    const physical = material instanceof THREE.MeshPhysicalMaterial ? material : null
    const standard = material instanceof THREE.MeshStandardMaterial ? material : null
    return {
      name: material.name, type: material.type, meshes: [...meshes].sort(),
      roughness: standard?.roughness ?? null, metalness: standard?.metalness ?? null,
      transmission: physical?.transmission ?? null, ior: physical?.ior ?? null,
      thickness: physical?.thickness ?? null, attenuationDistance: physical?.attenuationDistance ?? null,
      attenuationColor: physical ? '#' + physical.attenuationColor.getHexString() : null,
      side: material.side, transparent: material.transparent, depthWrite: material.depthWrite,
    }
  })
  const textures = Array.from(maps, ([image, slots]) => describeTexture(image, slots))
  const textureBytes = textures.some(record => record.estimatedBytes === null) ? null :
    textures.reduce((total, record) => total + record.estimatedBytes!, 0)
  return {
    geometryCount: geometries.size, geometryBytes: geometrySize(geometries),
    textureCount: textures.length, textureBytes, textures, materials,
    assumptions: [
      'Lab tree only. Geometry bytes count unique attribute stores, including indices and morph targets.',
      'One estimate per material Texture object; shared bindings counted once. 2D RGBA8: 4 bytes per texel, each generated mip down to 1x1. Unsupported formats give null.',
      'Excludes driver padding, shaders, bone textures, render targets and framebuffers. Not a measurement of VRAM.',
    ],
  }
}

export function readHeap(clock: Performance) {
  const value = (clock as Performance & { memory?: { usedJSHeapSize?: number } }).memory?.usedJSHeapSize
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}
