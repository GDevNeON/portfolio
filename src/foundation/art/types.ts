import type { SceneId } from '../config/types'

// Fractions of the full indicated image, measured from its top-left corner.
export type NormalizedRect = { x: number; y: number; width: number; height: number }
export type ArtCredit = {
  title: string | null
  creditedArtist: string | null
  sourceUrl: string | null
  permission: string | null
}

// An exported draft or a newly available still is never an approval receipt.
export type ApprovalRecord =
  | { status: 'pending'; receipt: null }
  | { status: 'approved' | 'changes-requested'; receipt: string }

export type ArtView = {
  id: string
  kind: 'overall' | 'subject' | 'addition'
  label: string
  sourceCrop: NormalizedRect
  // Scene-local proposal, +Y up. Vertical FOV in degrees, not a measured lens.
  camera: { position: [number, number, number]; target: [number, number, number]; fov: number }
  status: 'proposed' | 'verified'
  render: string | null
  clip: string | null
}

export type ExtensionProposal = {
  id: string
  kind: 'side' | 'wide' | 'feature'
  region: NormalizedRect
  description: string
  rationale: string
  visibility: string
  // Review-only still. For a toggled addition, media = on and before = off.
  media: string | null
  before: string | null
  approval: ApprovalRecord
}

export type ReviewIssue = {
  id: string
  viewId: string
  proposalId: string | null
  region: NormalizedRect
  comment: string
}

export type ArtDossier = {
  sceneId: SceneId
  filename: string
  sourceHash: string
  summary: string
  checklist: string[]
  exceptions: string[]
  textSafeRegion: NormalizedRect
  views: ArtView[]
  extensionProposals: ExtensionProposal[]
  reviewIssues: ReviewIssue[]
  credit: ArtCredit
  approval: ApprovalRecord
}
