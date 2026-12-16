import type { ArtCredit, ArtDossier, ReviewIssue } from './types'
import { isNormalizedRect } from './validation'

// Character limits match HTML maxLength; the file limit is measured in UTF-8.
export const reviewLimits = Object.freeze({
  jsonBytes: 128 * 1024,
  comment: 4000,
  title: 512,
  creditedArtist: 512,
  sourceUrl: 8192,
})

type DraftCredit = Pick<ArtCredit, 'title' | 'creditedArtist' | 'sourceUrl'>

// One local draft, not a patch to the dossier or an attribution/approval receipt.
export type ReviewRecord = {
  version: 1
  sceneId: ArtDossier['sceneId']
  sourceHash: string
  issue: ReviewIssue
  credit: DraftCredit
}

type Field = 'json' | 'jsonBytes' | 'version' | 'sceneId' | 'sourceHash' | 'issue' |
  'issue.id' | 'issue.viewId' | 'issue.proposalId' | 'issue.region' | 'issue.comment' |
  'credit' | keyof DraftCredit

export class ReviewRecordError extends Error {
  readonly field: Field

  constructor(field: Field) {
    super('Invalid review record: ' + field)
    this.name = 'ReviewRecordError'
    this.field = field
  }
}

function check(ok: unknown, field: Field): asserts ok {
  if (!ok) throw new ReviewRecordError(field)
}

// Reject unknown fields at every level, including fabricated status/permission.
function fields(value: unknown, keys: string[], field: Field): asserts value is Record<string, unknown> {
  check(typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)), field)
}

export function isSafeSourceUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > reviewLimits.sourceUrl ||
    /[\s\\\p{Cc}\p{Cf}\p{Cs}]/u.test(value)) return false
  // URL alone would repair missing slashes, strip control characters and allow userinfo.
  const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1]
  if (!authority || authority.includes('@')) return false
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') &&
      !!url.hostname && !url.username && !url.password
  } catch {
    return false
  }
}

function creditValue(value: unknown, key: keyof DraftCredit): string | null {
  if (value === null) return null
  check(typeof value === 'string' && value.length <= reviewLimits[key], key)
  if (!value.trim()) return null
  check(key === 'sourceUrl' ? isSafeSourceUrl(value) : !/[\p{Cc}\p{Cs}]/u.test(value), key)
  // Preserve spelling, spaces, Unicode and the exact URL, not URL.href.
  return value
}

function readIssue(value: unknown, dossier: ArtDossier): ReviewIssue {
  fields(value, ['id', 'viewId', 'proposalId', 'region', 'comment'], 'issue')
  const { id, viewId, proposalId, region, comment } = value
  check(typeof id === 'string' && dossier.reviewIssues.some(item => item.id === id), 'issue.id')
  check(typeof viewId === 'string' && dossier.views.some(view => view.id === viewId), 'issue.viewId')
  check(proposalId === null || (typeof proposalId === 'string' &&
    dossier.extensionProposals.some(item => item.id === proposalId)), 'issue.proposalId')
  fields(region, ['x', 'y', 'width', 'height'], 'issue.region')
  check(isNormalizedRect(region), 'issue.region')
  check(typeof comment === 'string' && comment.length <= reviewLimits.comment && comment.trim() &&
    !/[\p{Cc}\p{Cs}]/u.test(comment.replace(/[\t\r\n]/g, '')), 'issue.comment')
  return { id, viewId, proposalId, region: { ...region }, comment }
}

function readRecord(value: unknown, dossier: ArtDossier): ReviewRecord {
  fields(value, ['version', 'sceneId', 'sourceHash', 'issue', 'credit'], 'json')
  const { version, sceneId, sourceHash, issue, credit } = value
  check(version === 1, 'version')
  check(sceneId === dossier.sceneId, 'sceneId')
  check(sourceHash === dossier.sourceHash, 'sourceHash')
  fields(credit, ['title', 'creditedArtist', 'sourceUrl'], 'credit')
  return {
    version,
    sceneId: dossier.sceneId,
    sourceHash,
    issue: readIssue(issue, dossier),
    credit: {
      title: creditValue(credit.title, 'title'),
      creditedArtist: creditValue(credit.creditedArtist, 'creditedArtist'),
      sourceUrl: creditValue(credit.sourceUrl, 'sourceUrl'),
    },
  }
}

export function createReviewRecord(dossier: ArtDossier): ReviewRecord {
  const { title, creditedArtist, sourceUrl } = dossier.credit
  return readRecord({
    version: 1,
    sceneId: dossier.sceneId,
    sourceHash: dossier.sourceHash,
    issue: dossier.reviewIssues[0],
    credit: { title, creditedArtist, sourceUrl },
  }, dossier)
}

function checkSize(json: string) {
  check(json.length <= reviewLimits.jsonBytes &&
    new TextEncoder().encode(json).byteLength <= reviewLimits.jsonBytes, 'jsonBytes')
}

export function exportReviewRecord(record: ReviewRecord, dossier: ArtDossier): string {
  const json = JSON.stringify(readRecord(record, dossier), null, 2) + '\n'
  checkSize(json)
  return json
}

export function importReviewRecord(json: string, dossier: ArtDossier): ReviewRecord {
  check(typeof json === 'string', 'json')
  checkSize(json)
  let parsed: unknown
  try {
    parsed = JSON.parse(json.replace(/^\uFEFF/, ''))
  } catch {
    // Never echo fragments of a private draft in a syntax error.
    throw new ReviewRecordError('json')
  }
  return readRecord(parsed, dossier)
}
