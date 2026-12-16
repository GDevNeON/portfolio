// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { artDossiers, getArtDossier } from '../../src/foundation/art/registry'
import {
  createReviewRecord, exportReviewRecord, importReviewRecord, isSafeSourceUrl,
  ReviewRecordError, reviewLimits, type ReviewRecord,
} from '../../src/foundation/art/reviewRecords'

const dossier = getArtDossier('A02')
const other = getArtDossier('A01')

function roundTrip(record: ReviewRecord) {
  return importReviewRecord(exportReviewRecord(record, dossier), dossier)
}

function rejectBoth(value: unknown, field: ReviewRecordError['field']) {
  const error = new ReviewRecordError(field)
  expect(() => exportReviewRecord(value as ReviewRecord, dossier)).toThrow(error)
  expect(() => importReviewRecord(JSON.stringify(value), dossier)).toThrow(error)
}

describe('local art review drafts', () => {
  it('creates a detached snapshot for each scene without approvals, permissions or media', () => {
    for (const scene of artDossiers) {
      const before = structuredClone(scene)
      const record = createReviewRecord(scene)
      expect(record).toStrictEqual({
        version: 1,
        sceneId: scene.sceneId,
        sourceHash: scene.sourceHash,
        issue: scene.reviewIssues[0],
        credit: { title: null, creditedArtist: null, sourceUrl: null },
      })
      expect(importReviewRecord(exportReviewRecord(record, scene), scene)).toStrictEqual(record)
      record.issue.region.x = 0.91
      record.issue.comment = 'Edited only in the draft'
      record.credit.title = 'Local study'
      expect(scene).toStrictEqual(before)
    }
  })

  it('keeps each view independent of the selected comparison, including source-only mode', () => {
    for (const scene of artDossiers) {
      const choices = [...scene.extensionProposals.map(item => item.id), null]
      for (const view of scene.views) {
        for (const proposalId of choices) {
          const draft = createReviewRecord(scene)
          draft.issue.viewId = view.id
          draft.issue.proposalId = proposalId
          draft.issue.region = { x: 0.125, y: 0.2, width: 0.8, height: 0.6 }
          const json = exportReviewRecord(draft, scene)
          expect(importReviewRecord(json, scene)).toStrictEqual(draft)
        }
      }
    }
  })

  it('preserves feedback and exact credit text across view, addition and original-only reviews', () => {
    const record = createReviewRecord(dossier)
    record.issue = {
      id: dossier.reviewIssues[0].id,
      viewId: dossier.views[2].id,
      proposalId: dossier.extensionProposals[2].id,
      region: { x: 0.1875, y: 0.35, width: 0.8125, height: 0.65 },
      comment: '  Cạnh muối gần vách trái\n\tCheck the shadow. 🪨  ',
    }
    record.credit = {
      title: '  Đá & muối • 01  ',
      creditedArtist: 'Bút danh “Mây”',
      sourceUrl: 'HTTPS://example.test/ảnh?q=' + 'a'.repeat(5000) + '&hash=%2F#1',
    }
    const draft = roundTrip(record)
    expect(draft).toStrictEqual(record)
    expect(exportReviewRecord(draft, dossier)).toBe(exportReviewRecord(record, dossier))
    draft.issue.viewId = dossier.views[1].id
    draft.issue.proposalId = null
    expect(roundTrip(draft)).toStrictEqual(draft)
    expect(record.issue.proposalId).toBe('A02-feature')
    expect(dossier.approval).toEqual({ status: 'pending', receipt: null })
    expect(dossier.credit).toEqual({ title: null, creditedArtist: null, sourceUrl: null, permission: null })
  })

  it('normalizes blank credit fields independently without changing the form values', () => {
    const record = createReviewRecord(dossier)
    record.credit = { title: '  ', creditedArtist: 'A', sourceUrl: '' }
    expect(roundTrip(record).credit).toStrictEqual({ title: null, creditedArtist: 'A', sourceUrl: null })
    expect(record.credit.title).toBe('  ')
    record.credit = { title: 'T', creditedArtist: null, sourceUrl: 'http://example.test' }
    expect(roundTrip(record).credit).toStrictEqual(record.credit)
  })

  it('rejects stale sources, wrong scenes and unknown or cross-scene issue links', () => {
    const record = createReviewRecord(dossier)
    const { issue } = record
    rejectBoth({ ...record, version: 2 }, 'version')
    rejectBoth({ ...record, sceneId: other.sceneId }, 'sceneId')
    rejectBoth({ ...record, sourceHash: other.sourceHash }, 'sourceHash')
    rejectBoth({ ...record, issue: { ...issue, id: 'A02-absent' } }, 'issue.id')
    rejectBoth({ ...record, issue: { ...issue, id: other.reviewIssues[0].id } }, 'issue.id')
    rejectBoth({ ...record, issue: { ...issue, viewId: 'A02-unknown' } }, 'issue.viewId')
    rejectBoth({ ...record, issue: { ...issue, viewId: other.views[0].id } }, 'issue.viewId')
    rejectBoth({ ...record, issue: { ...issue, proposalId: other.extensionProposals[1].id } }, 'issue.proposalId')
    rejectBoth({ ...record, issue: { ...issue, proposalId: 'A02-subject' } }, 'issue.proposalId')
    expect(() => importReviewRecord(exportReviewRecord(record, dossier), other)).toThrow(/sceneId/)
  })

  it('rejects invalid selections, empty feedback and wrong credit types', () => {
    const record = createReviewRecord(dossier)
    const { issue, credit } = record
    const full = { x: 0, y: 0, width: 1, height: 1 }
    for (const region of [null, [], {}, { ...full, x: -0.1 }, { ...full, y: '0' },
      { ...full, width: 0 }, { ...full, width: NaN }, { ...full, height: Infinity },
      { ...full, y: 0.0001 }, { ...full, hidden: true }]) {
      rejectBoth({ ...record, issue: { ...issue, region } }, 'issue.region')
    }
    for (const comment of [null, 0, [], '\t \r\n', 'x\u0000', '\uD800', 'x'.repeat(reviewLimits.comment + 1)]) {
      rejectBoth({ ...record, issue: { ...issue, comment } }, 'issue.comment')
    }
    rejectBoth({ ...record, credit: { ...credit, creditedArtist: true } }, 'creditedArtist')
    rejectBoth({ ...record, credit: { ...credit, title: ['a'] } }, 'title')
    rejectBoth({ ...record, credit: { ...credit, sourceUrl: {} } }, 'sourceUrl')
    rejectBoth({ ...record, credit: { ...credit, title: 'x'.repeat(reviewLimits.title + 1) } }, 'title')
  })

  it('refuses missing or extra fields, even if they purport to confirm a review', () => {
    const record = createReviewRecord(dossier)
    rejectBoth({ ...record, approval: { status: 'approved', receipt: 'fake' } }, 'json')
    rejectBoth({ ...record, issue: { ...record.issue, verified: true } }, 'issue')
    rejectBoth({ ...record, issue: { ...record.issue, media: '/review.png' } }, 'issue')
    rejectBoth({ ...record, credit: { ...record.credit, permission: 'yes' } }, 'credit')
    rejectBoth({ ...record, credit: { title: null, sourceUrl: null } }, 'credit')
    rejectBoth({ ...record, issue: null }, 'issue')
    rejectBoth({ ...record, credit: [] }, 'credit')
    expect(() => importReviewRecord('{"__proto__":{}}', dossier)).toThrow(ReviewRecordError)
  })

  it('only allows absolute HTTP(S) links without credentials or input repaired by the browser', () => {
    const record = createReviewRecord(dossier)
    for (const url of ['https://art.example/@a?q=1#detail', 'http://localhost:4175/',
      'HTTPS://example.test/ảnh%20gốc', 'https://[::1]:8080/']) {
      expect(isSafeSourceUrl(url)).toBe(true)
    }
    for (const url of ['javascript:alert(1)', 'data:text/plain,ok', 'blob:https://example.test/a',
      'ftp://example.test', 'file:///tmp/a', '/local', '//example.test', 'http:example.test',
      'https:///example.test', 'https://', 'https://bad:99999/', 'https://@example.test/',
      'https://user:pass@example.test', 'https://site.test\\@example.test/', ' https://example.test',
      'https://example.test/a b', 'http:\n//example.test', 'https://a.test/\u202E',
      'https://example.test/' + 'x'.repeat(reviewLimits.sourceUrl)]) {
      expect(isSafeSourceUrl(url)).toBe(false)
      rejectBoth({ ...record, credit: { ...record.credit, sourceUrl: url } }, 'sourceUrl')
    }
  })

  it('accepts the input boundaries and an optional Windows BOM; measures the file limit in bytes', () => {
    const record = createReviewRecord(dossier)
    record.issue.comment = 'ể'.repeat(reviewLimits.comment)
    record.credit.title = 'T'.repeat(reviewLimits.title)
    record.credit.creditedArtist = 'A'.repeat(reviewLimits.creditedArtist)
    record.credit.sourceUrl = 'https://example.test/'.padEnd(reviewLimits.sourceUrl, 'z')
    const json = '\uFEFF' + exportReviewRecord(record, dossier)
    const boundary = json + ' '.repeat(reviewLimits.jsonBytes - new TextEncoder().encode(json).byteLength)
    expect(importReviewRecord(boundary, dossier)).toStrictEqual(record)
    expect(() => importReviewRecord(boundary + ' ', dossier)).toThrow(/jsonBytes/)
    expect(() => importReviewRecord(' '.repeat(reviewLimits.jsonBytes + 1), dossier)).toThrow(/jsonBytes/)
  })

  it('fails without leaking malformed input into error messages or changing the source', () => {
    const before = structuredClone(dossier)
    for (const malformed of ['', 'null', '[1,2]', '"detached"', '{"private-draft":']) {
      expect(() => importReviewRecord(malformed, dossier)).toThrow(new ReviewRecordError('json'))
    }
    expect(dossier).toStrictEqual(before)
  })
})
