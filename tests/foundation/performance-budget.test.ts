// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { annexAsset, studyFiles } from '../../src/foundation/config/annexManifest'
import { labAsset } from '../../src/foundation/config/labManifest'
import { performanceBudget, proposedSceneBudget } from '../../src/foundation/config/performanceBudget'
import { StudyCache } from '../../src/foundation/loading/residency'

describe('study policy and proposed scene envelopes', () => {
  it('shares immutable loading defaults, not an automatic quality decision', () => {
    expect(performanceBudget).toEqual({
      loader: { stalledMs: 8_000, preparingMs: 20_000 },
      maxTransfers: 2,
    })
    expect(Object.isFrozen(performanceBudget)).toBe(true)
    expect(Object.isFrozen(performanceBudget.loader)).toBe(true)
  })

  it('keeps the study cache tied to unique payloads, not the scene estimates', () => {
    const files = studyFiles()
    const unique = new Map(files.map(file => [file.sha256, file.bytes]))
    const cache = new StudyCache([...files, annexAsset('detail')])
    expect(unique.size).toBe(5)
    expect(cache.limit).toBe([...unique.values()].reduce((a, b) => a + b, 0))
  })

  // December 15 local PBR reference only. These inputs size a proposal;
  // they are not fresh samples or acceptance criteria for a physical machine.
  it.each([
    { quality: 'full', geometryBytes: 514_872, pbrP95Ms: 2.566, density: 4 },
    { quality: 'low', geometryBytes: 354_300, pbrP95Ms: 2.190, density: 2 },
  ] as const)('derives the proposed $quality allowance with explicit headroom', ({
    quality, geometryBytes, pbrP95Ms, density,
  }) => {
    const budget = proposedSceneBudget.perScene[quality]
    const payload = Math.max(labAsset(quality).bytes, annexAsset(quality).bytes + annexAsset('detail').bytes)
    const step = 128 * 1024
    const mib = 1024 * 1024
    const textureBytes = 4_194_288
    expect(proposedSceneBudget.status).toBe('proposed')
    expect(proposedSceneBudget.residentScenes).toBe(2)
    expect(Object.isFrozen(budget)).toBe(true)
    expect(budget.transferBytes).toBe(Math.ceil(payload * 1.25 / step) * step)
    expect(budget.geometryTextureBytes).toBe(Math.ceil((geometryBytes + textureBytes) * density / .75 / mib) * mib)
    expect(budget.gpuP95Ms).toBe(Math.floor(pbrP95Ms * 4 / 2) * 2)
    expect(budget.gpuP95Ms * proposedSceneBudget.residentScenes).toBeLessThan(1000 / 30)
  })
})
