import { routeOrder } from '../config/sceneRegistry'
import manifest from '../config/source-manifest.json'
import type { SceneId } from '../config/types'
import { validateArtDossiers } from './validation'

const files = import.meta.glob('./dossiers/*.json', { eager: true, import: 'default' })
const records = Object.fromEntries(Object.entries(files).map(([path, data]) =>
  [path.slice('./dossiers/'.length, -'.json'.length), data],
))

export const artDossiers = validateArtDossiers(records, manifest.sources, routeOrder)

export function getArtDossier(sceneId: SceneId) {
  const match = artDossiers.find(dossier => dossier.sceneId === sceneId)
  if (!match) throw new Error(`Unknown art scene: ${sceneId}`)
  return match
}
