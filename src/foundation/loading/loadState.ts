/** A manifest describes one transfer group, not Three's dynamic dependency count. */
export type AssetManifestEntry = Readonly<{
  id: string
  url: string
  bytes?: number
  required: boolean
  sceneIds: readonly string[]
  variant: string
  hash: string | null
}>

export type AssetProgress = AssetManifestEntry & Readonly<{
  status: 'queued' | 'transferring' | 'verifying' | 'complete' | 'failed'
  /** Absolute payload bytes read, not compressed wire size or an increment. */
  receivedBytes: number
  fromCache: boolean
}>

export type TransferProgress = Readonly<{
  basis: 'bytes' | 'items'
  loaded: number
  total: number
  percent: number
  completedItems: number
  totalItems: number
}>

export type LoadState = TransferProgress & Readonly<{
  generation: number
  phase: 'queued' | 'transferring' | 'decoding' | 'preparing' | 'ready' | 'error'
  step: 'queue' | 'transfer' | 'verify' | 'decode' | 'compile' | 'draw' | null
  slow: 'stalled' | 'preparing' | null
  assets: readonly AssetProgress[]
  warningIds: readonly string[]
}>
