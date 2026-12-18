import type { LoadState } from '../loading/loadState'
import type { NetworkState } from '../loading/network'
import type { LifecycleStatus } from './lifecycle'
import type { SceneId } from '../config/types'
import type { MaterialVariant } from '../lab/materialVariants'

export type Quality = 'full' | 'low'
export type RuntimeMode = 'explore' | 'reading' | 'menu'
export type CameraPose = { position: [number, number, number]; target: [number, number, number] }
export type JourneyState = Readonly<{
  section: 'lab' | 'annex'
  direction: -1 | 1
  status: 'prefetching' | 'waiting' | 'available' | 'ready' | 'error'
  blocked: boolean
  busy: boolean
  retryFailed?: boolean
  loading: LoadState | null
  warningIds: readonly string[]
}>
export type RuntimeSnapshot = LifecycleStatus & {
  version: 1
  sceneId: SceneId
  cameraProgress: number
  cameraPose: CameraPose
  ambientSeconds: number
  quality: Quality
  pendingQuality: Quality | null
  qualityError: string | null
  mode: RuntimeMode
  hold: boolean
  hidden: boolean
  paused: boolean
  reducedMotion: boolean
  network: NetworkState
  loading: LoadState | null
  journey: JourneyState | null
  loadPhase: 'transfer' | 'preparing' | 'ready' | 'error'
  readingAnchor: string | null
  anchorStudy: boolean
  slowHint: boolean
  completedItems: number
  totalItems: number
  error: string | null
  specimen: 'tracer' | 'lab'
  materialVariant: MaterialVariant
  inspectionTarget: string
  inspectionDistance: 'near' | 'far'
  inspectionLight: 'lit' | 'shaded'
  assetCodec: 'baseline' | 'draco'
  orbiting: boolean
  labStats: {
    meshes: number
    triangles: number
    skins: number
    mappedMaterials: number
    roots: readonly string[]
    bounds: { min: number[]; max: number[] }
  } | null
}
