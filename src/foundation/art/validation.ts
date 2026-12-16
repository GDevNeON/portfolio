import type { SceneId } from '../config/types'
import type { ArtDossier, NormalizedRect } from './types'

type Source = { sourceId: string; filename: string; sha256: string }
type Row = Record<string, unknown>

// Five exceptions only. New proposals are not permission to redesign source art.
const exceptions: Partial<Record<SceneId, string>> = {
  A01: 'Bỏ cờ; giữ tương quan núi, nước và lâu đài.',
  A03: 'Chuyển nét vẽ theo A01; giữ bố cục và bảng màu của A03.',
  A04: 'Fantasy hóa bờ kè; giữ mèo và bố cục gốc.',
  A08: 'Điều chỉnh ánh sáng và mật độ chi tiết theo A01.',
  A09: 'Dùng chất liệu theo A01; giữ đường nét tháp trắng.',
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function vector(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)
}

export function isNormalizedRect(value: unknown): value is NormalizedRect {
  if (!isRow(value)) return false
  const { x, y, width, height } = value
  return typeof x === 'number' && x >= 0 && x < 1 &&
    typeof y === 'number' && y >= 0 && y < 1 &&
    typeof width === 'number' && width > 0 && x + width <= 1 &&
    typeof height === 'number' && height > 0 && y + height <= 1
}

function validCamera(camera: unknown) {
  if (!isRow(camera)) return false
  const { position, target, fov } = camera
  return vector(position) && vector(target) && position.some((n, i) => n !== target[i]) &&
    typeof fov === 'number' && fov > 0 && fov < 180
}

function pending(approval: unknown) {
  return isRow(approval) && approval.status === 'pending' && approval.receipt === null
}

function check(condition: unknown, field: string): asserts condition {
  if (!condition) throw new Error(`Invalid art dossier: ${field}`)
}

function validateDossier(value: unknown, id: SceneId, source: Source): asserts value is ArtDossier {
  check(isRow(value) && value.sceneId === id, `${id} identity`)
  check(value.filename === source.filename && value.sourceHash === source.sha256 &&
    /^[0-9a-f]{64}$/.test(source.sha256), `${id} source`)
  check(text(value.summary) && isNormalizedRect(value.textSafeRegion), `${id} summary/reading area`)
  const { checklist, credit, views, reviewIssues, extensionProposals: proposals } = value
  check(Array.isArray(checklist) && checklist.length >= 7 && checklist.every(text) &&
    new Set(checklist).size === checklist.length, `${id} checklist`)
  const exception = exceptions[id]
  check(Array.isArray(value.exceptions) && (exception
    ? value.exceptions.length === 1 && value.exceptions[0] === exception
    : value.exceptions.length === 0), `${id} exceptions`)

  // Canonical Phase 1 records only. User-entered credit/feedback belongs in drafts.
  check(isRow(credit) && credit.title === null && credit.creditedArtist === null &&
    credit.sourceUrl === null && credit.permission === null, `${id} credit`)
  check(pending(value.approval), `${id} approval`)
  check(Array.isArray(views) && views.length === 3, `${id} views`)
  const viewIds = ['overall', 'subject', 'addition'].map((kind, i) => {
    const view: unknown = views[i]
    const viewId = `${id}-${kind}`
    check(isRow(view) && view.id === viewId && view.kind === kind && text(view.label) &&
      isNormalizedRect(view.sourceCrop) && validCamera(view.camera), viewId)
    check(view.status === 'proposed' && view.render === null && view.clip === null,
      `${viewId} production slots`)
    return viewId
  })

  check(Array.isArray(proposals) && proposals.length === 3, `${id} proposals`)
  const base = `/foundation/review/proposals/${id}/`
  const proposalIds = ['side', 'wide', 'feature'].map((kind, i) => {
    const proposal: unknown = proposals[i]
    const proposalId = `${id}-${kind}`
    check(isRow(proposal) && proposal.id === proposalId && proposal.kind === kind &&
      isNormalizedRect(proposal.region) && text(proposal.description) && text(proposal.rationale) &&
      text(proposal.visibility) && pending(proposal.approval), proposalId)
    const image = base + (kind === 'feature' ? 'addition-on.png' : `${kind}.png`)
    const before = kind === 'feature' ? base + 'addition-off.png' : null
    check((proposal.media === null && proposal.before === null) ||
      (proposal.media === image && proposal.before === before), `${proposalId} stills`)
    return proposalId
  })

  check(Array.isArray(reviewIssues) && reviewIssues.length > 0, `${id} review issues`)
  const seen = new Set<string>()
  for (const issue of reviewIssues as unknown[]) {
    check(isRow(issue) && text(issue.id) && issue.id.startsWith(`${id}-`) && !seen.has(issue.id) &&
      text(issue.viewId) && viewIds.includes(issue.viewId) && text(issue.comment) &&
      (issue.proposalId === null || text(issue.proposalId) && proposalIds.includes(issue.proposalId)) &&
      isNormalizedRect(issue.region), `${id} issue link`)
    seen.add(issue.id)
  }
}

// Never let filename order, duplicate IDs or an extra dossier change the journey.
export function validateArtDossiers(records: Row, sources: readonly Source[], route: readonly SceneId[]): ArtDossier[] {
  check(Object.keys(records).length === 9 && sources.length === 9 && route.length === 9 &&
    new Set(route).size === 9 && new Set(sources.map(s => s.sha256)).size === 9, 'nine unique sources')
  return route.map((id, index) => {
    const source = sources[index]
    check(source.sourceId === id, `${id} route`)
    const dossier = records[id]
    validateDossier(dossier, id, source)
    return dossier
  })
}
