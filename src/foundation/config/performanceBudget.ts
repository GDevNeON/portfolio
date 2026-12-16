import type { Quality } from '../runtime/types'

// Policy, not a device measurement. A slow notice never changes quality.
// These transfer leases are shared across both active and queued generations.
export const performanceBudget = Object.freeze({
  loader: Object.freeze({ stalledMs: 8_000, preparingMs: 20_000 }),
  maxTransfers: 2,
})

type SceneEnvelope = Readonly<{
  transferBytes: number
  geometryTextureBytes: number
  gpuP95Ms: number
}>

const MiB = 1024 * 1024

// Planning targets for each of the nine future scenes, not a runtime cache
// limit, a VRAM measurement, or device certification. See 01-PERFORMANCE.md.
// A seam budgets the current scene plus one neighbour at the selected quality.
export const proposedSceneBudget = Object.freeze({
  status: 'proposed',
  residentScenes: 2,
  perScene: Object.freeze({
    full: Object.freeze({ transferBytes: 2 * MiB, geometryTextureBytes: 24 * MiB, gpuP95Ms: 10 }),
    low: Object.freeze({ transferBytes: 9 * MiB / 8, geometryTextureBytes: 12 * MiB, gpuP95Ms: 8 }),
  } satisfies Record<Quality, SceneEnvelope>),
})
