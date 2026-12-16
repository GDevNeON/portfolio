// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { artDossiers, getArtDossier } from '../../src/foundation/art/registry'
import { isNormalizedRect, validateArtDossiers } from '../../src/foundation/art/validation'
import { routeOrder } from '../../src/foundation/config/sceneRegistry'
import manifest from '../../src/foundation/config/source-manifest.json'

function copies() {
  return Object.fromEntries(artDossiers.map(d => [d.sceneId, structuredClone(d)]))
}

function validate(records: Record<string, unknown>) {
  return validateArtDossiers(records, manifest.sources, routeOrder)
}

describe('art review registry', () => {
  it('binds nine dossiers to immutable sources in travel order, not filename order', () => {
    expect(artDossiers.map(d => d.sceneId)).toEqual(routeOrder)
    expect(artDossiers.filter(d => d.exceptions.length).map(d => d.sceneId))
      .toEqual(['A03', 'A04', 'A08', 'A01', 'A09'])
    for (const [i, dossier] of artDossiers.entries()) {
      expect(getArtDossier(dossier.sceneId)).toBe(dossier)
      expect(dossier.sourceHash).toBe(manifest.sources[i].sha256)
      expect(dossier.filename).toBe(manifest.sources[i].filename)
      expect(dossier.views.map(view => view.kind)).toEqual(['overall', 'subject', 'addition'])
      expect(dossier.views.every(v => !v.render && !v.clip && v.status === 'proposed')).toBe(true)
      expect(dossier.approval).toEqual({ status: 'pending', receipt: null })
      expect(dossier.reviewIssues[0].viewId).toBe(dossier.views[0].id)
    }
  })

  it('links a separate wide, side and on/off comparison for every scene', () => {
    const urls = new Set<string>()
    for (const dossier of artDossiers) {
      const base = `/foundation/review/proposals/${dossier.sceneId}/`
      const [side, wide, feature] = dossier.extensionProposals
      expect([side.media, wide.media, feature.media, feature.before]).toEqual([
        base + 'side.png', base + 'wide.png', base + 'addition-on.png', base + 'addition-off.png',
      ])
      expect([side.before, wide.before]).toEqual([null, null])
      for (const proposal of dossier.extensionProposals) {
        expect(proposal.approval).toEqual({ status: 'pending', receipt: null })
        if (proposal.media) urls.add(proposal.media)
        if (proposal.before) urls.add(proposal.before)
      }
    }
    expect(urls.size).toBe(36)
  })

  it('rejects extra, missing or mixed-up dossiers and changed source hashes', () => {
    const data = copies()
    expect(() => validate({ ...data, extra: data.A01 })).toThrow(/nine unique/)
    expect(() => validate({ ...data, A01: undefined })).toThrow(/A01 identity/)
    expect(() => validate({ ...data, A01: data.A09 })).toThrow(/A01 identity/)
    data.A01.sourceHash = data.A02.sourceHash
    expect(() => validate(data)).toThrow(/A01 source/)
  })

  it('rejects invented exceptions, credits and approvals', () => {
    const a = copies()
    a.A02.exceptions.push('Extra exception')
    expect(() => validate(a)).toThrow(/A02 exceptions/)
    const b = copies()
    b.A03.credit.creditedArtist = b.A03.filename
    expect(() => validate(b)).toThrow(/A03 credit/)
    const c = copies()
    c.A06.approval = { status: 'approved', receipt: 'automatic' }
    expect(() => validate(c)).toThrow(/A06 approval/)
  })

  it('rejects malformed camera poses and feedback linked to another scene', () => {
    const a = copies()
    const camera = a.A04.views[1].camera
    camera.target = [...camera.position]
    expect(() => validate(a)).toThrow(/A04-subject/)
    const b = copies()
    b.A09.reviewIssues[0].proposalId = b.A01.extensionProposals[0].id
    expect(() => validate(b)).toThrow(/A09 issue link/)
  })

  it('only accepts a complete same-scene feature pair, independently of approval', () => {
    const data = copies()
    const proposal = data.A07.extensionProposals[2]
    proposal.media = '/foundation/review/proposals/A07/addition-on.png'
    proposal.before = null
    expect(() => validate(data)).toThrow(/A07-feature stills/)
    proposal.before = '/foundation/review/proposals/A08/addition-off.png'
    expect(() => validate(data)).toThrow(/A07-feature stills/)
    proposal.before = '/foundation/review/proposals/A07/addition-off.png'
    expect(validate(data).find(d => d.sceneId === 'A07')?.approval.status).toBe('pending')
    proposal.approval = { status: 'approved', receipt: 'test-pass' }
    expect(() => validate(data)).toThrow(/A07-feature/)
  })

  it('rejects invalid crops and allows a full image or a selection touching its edge', () => {
    const full = { x: 0, y: 0, width: 1, height: 1 }
    expect(isNormalizedRect(full)).toBe(true)
    expect(isNormalizedRect({ ...full, x: 0.75, width: 0.25 })).toBe(true)
    for (const invalid of [null, {}, [], ...[
      { x: -0.01 }, { y: 0.01 }, { width: 0 }, { height: Infinity }, { x: NaN }, { width: '1' },
    ].map(change => ({ ...full, ...change }))]) {
      expect(isNormalizedRect(invalid)).toBe(false)
    }
  })
})
