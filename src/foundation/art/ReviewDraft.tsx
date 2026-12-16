import { useRef, useState, type ChangeEvent } from 'react'
import type { ArtDossier, NormalizedRect, ReviewIssue } from './types'
import { minimumCrop, type ReviewState } from './reviewState'
import { reviewCopy, type ReviewLocale } from './reviewCopy'
import { isNormalizedRect } from './validation'
import {
  createReviewRecord, exportReviewRecord, importReviewRecord, isSafeSourceUrl,
  reviewLimits, ReviewRecordError,
} from './reviewRecords'

type Props = {
  dossier: ArtDossier
  state: ReviewState
  locale: ReviewLocale
  longUrl: boolean
  canAttach: boolean
  onRestore: (issue: ReviewIssue, focus: boolean) => void
}

const axes = ['x', 'y', 'width', 'height'] as const
const credits = ['title', 'creditedArtist', 'sourceUrl'] as const
const strings = (r: NormalizedRect) => ({ x: String(r.x), y: String(r.y), width: String(r.width), height: String(r.height) })
const number = (text: string) => text.trim() ? Number(text) : NaN

export function ReviewDraft({ dossier, state, locale, longUrl, canAttach, onRestore }: Props) {
  const t = reviewCopy[locale]
  const [record, setRecord] = useState(() => {
    const initial = createReviewRecord(dossier)
    if (longUrl) initial.credit.sourceUrl = 'https://example.invalid/' + 'source'.repeat(200)
    return initial
  })
  const [fields, setFields] = useState(() => strings(record.issue.region))
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const [reading, setReading] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const region = { x: number(fields.x), y: number(fields.y), width: number(fields.width), height: number(fields.height) }
  const valid = isNormalizedRect(region)
  const url = record.credit.sourceUrl
  const safeUrl = isSafeSourceUrl(url)
  const badUrl = !!url?.trim() && !safeUrl
  const empty = !record.issue.comment.trim()
  const targetView = dossier.views.find(view => view.id === record.issue.viewId)!
  const targetProposal = dossier.extensionProposals.find(item => item.id === record.issue.proposalId)
  const mismatch = record.issue.viewId !== state.viewId || record.issue.proposalId !== state.proposalId

  // Browsing a different angle must not silently retarget the only note.
  function attach() {
    setFields(strings(state.region))
    setRecord({ ...record, issue: {
      ...record.issue, viewId: state.viewId, proposalId: state.proposalId, region: { ...state.region },
    } })
    setNotice({ text: t.captured })
  }

  function download() {
    try {
      const json = exportReviewRecord({ ...record, issue: { ...record.issue, region } }, dossier)
      const href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      try {
        const anchor = document.createElement('a')
        anchor.download = dossier.sceneId + '-review.json'
        anchor.href = href
        anchor.click()
        setNotice({ text: t.exported })
      } finally { URL.revokeObjectURL(href) }
    } catch { setNotice({ text: t.exportError, error: true }) }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!selected) return
    setReading(true)
    try {
      if (selected.size > reviewLimits.jsonBytes) throw new ReviewRecordError('jsonBytes')
      const bytes = await selected.arrayBuffer()
      const next = importReviewRecord(new TextDecoder('utf-8', { fatal: true }).decode(bytes), dossier)
      setRecord(next)
      setFields(strings(next.issue.region))
      onRestore(next.issue, false)
      setNotice({ text: t.imported })
    } catch (error) {
      const large = error instanceof ReviewRecordError && error.field === 'jsonBytes'
      setNotice({ text: large ? t.large : t.invalid, error: true })
    } finally { setReading(false) }
  }

  return <section aria-labelledby="draft-title" className="reviewDraft" data-testid="review-draft">
    <h3 id="draft-title">{t.notes}</h3>
    <div className="draftColumns">
      <div>
        <p className="reviewHint" data-testid="review-target"
          data-view-id={record.issue.viewId} data-proposal-id={record.issue.proposalId ?? ''}>
          {t.attached}: <strong>{t.views[targetView.kind]}</strong> · {targetProposal ? t.choices[targetProposal.kind] : t.sourceOnly}
        </p>
        {mismatch && <p className="reviewMessage">{t.changed}</p>}
        <div className="reviewActions">
          <button type="button" data-action="use-region" disabled={reading || !canAttach}
            aria-describedby={canAttach ? undefined : 'draft-waiting'} onClick={attach}>{t.take}</button>
          <button type="button" data-action="show-region" disabled={!valid || reading}
            onClick={() => onRestore({ ...record.issue, region }, true)}>{t.show}</button>
        </div>
        {!canAttach && <p className="reviewHint" id="draft-waiting">{t.unavailable}</p>}
        <p id="draft-units" className="reviewHint">{t.origin}</p>
        <div className="reviewFields">
          {axes.map(key => <label key={key}>{t.field[key]}
            <input type="number" inputMode="decimal" min="0" max="1" step="any" name={key} disabled={reading}
              value={fields[key]} aria-invalid={!valid} aria-describedby={valid ? 'draft-units' : 'draft-invalid-region'}
              onChange={event => { setNotice(null); setFields({ ...fields, [key]: event.target.value }) }} />
          </label>)}
        </div>
        {valid && Math.min(region.width, region.height) < minimumCrop && <p className="reviewHint">{t.small}</p>}
        {!valid && <p role="alert" id="draft-invalid-region">{t.badRegion}</p>}
        <label>{t.comment}
          <textarea rows={4} name="comment" required disabled={reading} maxLength={reviewLimits.comment}
            aria-invalid={empty} aria-describedby={empty ? 'draft-empty' : undefined} value={record.issue.comment}
            onChange={event => {
              setNotice(null)
              setRecord({ ...record, issue: { ...record.issue, comment: event.target.value } })
            }} />
        </label>
        {empty && <p role="alert" id="draft-empty">{t.needComment}</p>}
      </div>
      <div>
        <h4>{t.credit}</h4>
        <p className="reviewHint">{t.creditHelp}</p>
        {credits.map(key => <div className="creditEntry" key={key}>
          <label>{t.creditLabels[key]}
            <input name={key} maxLength={reviewLimits[key]} autoComplete="off" disabled={reading}
              type="text" inputMode={key === 'sourceUrl' ? 'url' : 'text'}
              aria-invalid={key === 'sourceUrl' && badUrl}
              aria-describedby={!record.credit[key]?.trim() || (key === 'sourceUrl' && badUrl) ? 'hint-' + key : undefined}
              value={record.credit[key] ?? ''}
              onChange={event => {
                setNotice(null)
                setRecord({ ...record, credit: { ...record.credit, [key]: event.target.value || null } })
              }} />
          </label>
          {!record.credit[key]?.trim() && <span id={'hint-' + key} className="reviewHint">{t.missing[key]}</span>}
        </div>)}
        {badUrl && <p role="alert" id="hint-sourceUrl">{t.badUrl}</p>}
        {safeUrl && <a className="reviewUrl" href={url} target="_blank" rel="noopener noreferrer">
          {t.openSource} · <bdi>{new URL(url).host}</bdi>
        </a>}
      </div>
    </div>
    <div className="reviewActions draftActions">
      <button type="button" data-action="export" className="reviewPrimary"
        disabled={reading || !valid || empty || badUrl} onClick={download}>{t.export}</button>
      <button type="button" data-action="import" disabled={reading} onClick={() => file.current?.click()}>{t.import}</button>
      <input type="file" accept=".json,application/json" ref={file} hidden data-testid="review-import" onChange={upload} />
      <span className="reviewHint">{t.saveHint}</span>
    </div>
    <div data-testid="review-notice" role={notice?.error ? 'alert' : 'status'}>{notice?.text}</div>
  </section>
}
