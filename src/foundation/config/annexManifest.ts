import annex from './annex-assets.json'
import { labAsset } from './labManifest'
import type { Quality } from '../runtime/types'

export function annexAsset(variant: Quality | 'detail') {
  const file = annex.variants[variant]
  if (!file || file.path !== '/foundation/lab/study-annex-' + variant + '.glb') {
    throw new Error('Invalid annex asset')
  }
  return { ...file, variant }
}

export function studyFiles() {
  return [labAsset('full'), labAsset('low'), annexAsset('full'), annexAsset('low'), annexAsset('detail')]
}
