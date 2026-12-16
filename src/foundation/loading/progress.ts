import type { AssetManifestEntry, AssetProgress, TransferProgress } from './loadState'

/** Copy even nested IDs: a mutable authoring manifest cannot move the finish line. */
export function freezeManifest(entries: readonly AssetManifestEntry[]): readonly AssetProgress[] {
  const unique = new Map<string, AssetProgress>()
  for (const entry of entries) {
    const { id, url, hash, bytes, required, variant } = entry
    if (!id || !url || (bytes !== undefined && (!Number.isSafeInteger(bytes) || bytes < 0))) {
      throw new Error('Invalid manifest entry')
    }
    const previous = unique.get(id)
    if (previous && (previous.url !== url || previous.hash !== hash ||
      previous.bytes !== bytes || previous.variant !== variant)) {
      throw new Error('Conflicting asset identity: ' + id)
    }
    const sceneIds = Object.freeze([...new Set([...(previous?.sceneIds ?? []), ...entry.sceneIds])])
    unique.set(id, Object.freeze({
      id, url, hash, bytes, variant, sceneIds, required: required || !!previous?.required,
      status: 'queued', receivedBytes: 0, fromCache: false,
    }))
  }
  return Object.freeze([...unique.values()])
}

/** A verified cache hit supplies its payload once. Optional detail is accounted separately. */
export function computeProgress(assets: readonly AssetProgress[]): TransferProgress {
  let completedItems = 0, totalItems = 0, received = 0, size = 0
  let known = true
  for (const asset of assets) {
    if (!asset.required) continue
    totalItems++
    if (asset.status === 'complete') completedItems++
    if (!asset.bytes) known = false
    else {
      size += asset.bytes
      received += asset.fromCache ? asset.bytes : asset.receivedBytes
    }
  }
  const byBytes = known && size > 0 && Number.isSafeInteger(size)
  const loaded = byBytes ? received : completedItems
  const total = byBytes ? size : totalItems
  // Zero transfers (e.g. an existing scene) still require preparation and a real draw.
  const percent = loaded === total ? 100 : Math.min(99, Math.floor(100 * loaded / total))
  return { basis: byBytes ? 'bytes' : 'items', loaded, total, percent, completedItems, totalItems }
}
