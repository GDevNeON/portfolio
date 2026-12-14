import * as THREE from 'three'

export type MaterialVariant = 'authored-pbr' | 'authored-transmission'
export const materialSettings = {
  ior: 1.46, thickness: .55, attenuationDistance: 1.8,
  attenuationColor: '#72c9cd', roughness: .24, transmission: .65,
  transmissionResolutionScale: 1, opaqueHasTrueTransmission: false,
} as const

/** Changes crystal surfaces only. Geometry, maps, lights and exposure stay fixed. */
export function applyMaterialVariant(root: THREE.Object3D, variant: MaterialVariant) {
  const materials = new Set<THREE.MeshPhysicalMaterial>()
  root.getObjectByName('crystal_cluster')?.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.name.startsWith('crystal_')) return
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (material instanceof THREE.MeshPhysicalMaterial) materials.add(material)
    }
  })
  for (const material of materials) {
    material.transmission = variant === 'authored-transmission' ? materialSettings.transmission : 0
    material.ior = materialSettings.ior; material.thickness = materialSettings.thickness
    material.attenuationDistance = materialSettings.attenuationDistance
    material.attenuationColor.set(materialSettings.attenuationColor)
    material.roughness = materialSettings.roughness; material.needsUpdate = true
  }
}
