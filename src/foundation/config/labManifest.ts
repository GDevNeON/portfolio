import manifest from './lab-assets.json'
export const labManifest = manifest
export type LabAssetId = keyof typeof labManifest.variants
export function labAsset(id: LabAssetId) {
  const asset = labManifest.variants[id]
  if (!asset) throw new Error('Unsupported lab asset')
  return asset
}
