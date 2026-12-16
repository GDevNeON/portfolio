import type { ArtDossier, ArtView, ExtensionProposal, NormalizedRect, ReviewIssue } from './types'

export type ViewKind = ArtView['kind']
export type ReviewState = {
  viewId: string
  proposalId: string | null
  phase: 'before' | 'after'
  region: NormalizedRect
}

const fixtures = ['zero', 'one', 'many', 'missing', 'corrupt', 'long-url'] as const
export type ReviewFixture = typeof fixtures[number]
export const parseReviewFixture = (raw: string | null) => fixtures.find(name => name === raw) ?? null

export const fullRegion: NormalizedRect = { x: 0, y: 0, width: 1, height: 1 }
const preferred: Record<ViewKind, ExtensionProposal['kind']> = {
  overall: 'wide', subject: 'side', addition: 'feature',
}

// A source crop and an authored addition are different rectangles. Start with
// both in view; later panning, manual coordinates and imports never use this fit.
function additionArea(a: NormalizedRect, b: NormalizedRect): NormalizedRect {
  const margin = 0.01
  const x = Math.max(0, round(Math.min(a.x, b.x) - margin))
  const y = Math.max(0, round(Math.min(a.y, b.y) - margin))
  const right = Math.max(a.x + a.width, b.x + b.width) + margin
  const bottom = Math.max(a.y + a.height, b.y + b.height) + margin
  return { x, y, width: Math.min(1 - x, round(right - x)), height: Math.min(1 - y, round(bottom - y)) }
}

// View defaults are suggestions only. A saved proposal overrides them, including explicit null.
export function selectView(dossier: ArtDossier, view: ArtView): ReviewState {
  const proposal = dossier.extensionProposals.find(item => item.kind === preferred[view.kind])
  const region = view.kind === 'addition' && proposal ?
    additionArea(view.sourceCrop, proposal.region) : { ...view.sourceCrop }
  return { viewId: view.id, proposalId: proposal?.id ?? null, phase: 'after', region }
}

export function initialReviewState(dossier: ArtDossier): ReviewState {
  const overall = dossier.views.find(view => view.kind === 'overall')!
  return selectView(dossier, overall)
}

const round = (n: number) => Math.round(n * 1e6) / 1e6
const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n))
export const minimumCrop = 1 / 8

function frame(x: number, y: number, width: number, height: number): NormalizedRect {
  return {
    x: clamp(round(x), 1 - width),
    y: clamp(round(y), 1 - height),
    width, height,
  }
}

// Bound the display zoom, never the saved annotation. Even a one-pixel note stays precise in JSON.
export function restoreIssue(issue: ReviewIssue): ReviewState {
  const { x, y, width, height } = issue.region
  const w = Math.max(minimumCrop, width)
  const h = Math.max(minimumCrop, height)
  return {
    viewId: issue.viewId, proposalId: issue.proposalId, phase: 'after',
    region: w === width && h === height ? { ...issue.region } :
      frame(x - (w - width) / 2, y - (h - height) / 2, w, h),
  }
}

export function zoomRegion(rect: NormalizedRect, scale: number): NormalizedRect {
  if (!Number.isFinite(scale) || scale <= 0) return rect
  const resize = (n: number) => Math.max(minimumCrop, Math.min(1, round(n / scale)))
  const width = resize(rect.width), height = resize(rect.height)
  return frame(rect.x + (rect.width - width) / 2, rect.y + (rect.height - height) / 2, width, height)
}

export function panRegion(rect: NormalizedRect, dx: number, dy: number): NormalizedRect {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return rect
  return frame(rect.x + dx, rect.y + dy, rect.width, rect.height)
}

export function regionKey(r: NormalizedRect) {
  return [r.x, r.y, r.width, r.height].join(',')
}

export function atLimit(rect: NormalizedRect) {
  return rect.width <= minimumCrop && rect.height <= minimumCrop
}

// Only QA URLs supply stand-ins. Never write render availability back to the registry.
export function fixtureRenders(fixture: ReviewFixture | null): Partial<Record<ViewKind, string>> | null {
  const base = '/foundation/review/lab/'
  if (fixture === 'zero') return {}
  if (fixture === 'one') return { overall: base + 'far-lit.png' }
  if (fixture === 'many') return { overall: base + 'far-lit.png', subject: base + 'near-lit.png', addition: base + 'near-shaded.png' }
  return null
}
