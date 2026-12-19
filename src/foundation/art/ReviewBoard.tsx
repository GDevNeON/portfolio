import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import manifest from '../config/source-manifest.json'
import type { ArtDossier, NormalizedRect, ReviewIssue } from './types'
import { ComparePair, type ReviewPicture } from './ComparePair'
import { ReviewDraft } from './ReviewDraft'
import { reviewCopy, type ReviewLocale } from './reviewCopy'
import {
  fixtureRenders, fullRegion, initialReviewState, restoreIssue, selectView,
  type ReviewFixture,
} from './reviewState'

type Props = {
  dossier: ArtDossier
  picker?: React.ReactNode
  initialStudy?: boolean
  locale?: ReviewLocale
  fixture?: ReviewFixture | null
  paused?: boolean
  onRead?: () => void
}

function LabComparison({ locale, paused }: { locale: ReviewLocale; paused: boolean }) {
  const t = reviewCopy[locale]
  const [distance, setDistance] = useState<'near' | 'far'>('near')
  const [region, setRegion] = useState<NormalizedRect>(fullRegion)
  const [clips, setClips] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const videos = useRef<HTMLDivElement>(null)
  const lab = '/foundation/review/lab/'

  useEffect(() => {
    function stopWhenHidden() {
      if (paused || document.hidden) videos.current?.querySelectorAll('video').forEach(clip => clip.pause())
    }
    stopWhenHidden()
    document.addEventListener('visibilitychange', stopWhenHidden)
    return () => document.removeEventListener('visibilitychange', stopWhenHidden)
  }, [paused])

  function still(light: 'lit' | 'shaded'): ReviewPicture {
    return { label: t[light], src: lab + distance + '-' + light + '.png', aspect: 16 / 9,
      alt: [t.lab, t[distance], t[light]].join(' · ') }
  }

  return <div className="labCompare">
    <p>{t.labNote}</p>
    <div className="reviewActions" role="group" aria-label={t.distance}>
      {(['near', 'far'] as const).map(d => <button key={d} type="button" data-action={d}
        aria-pressed={distance === d} onClick={() => setDistance(d)}>{t[d]}</button>)}
      <button type="button" data-action="show-clips" aria-expanded={clips} aria-controls="lab-clips"
        onClick={() => { setClips(!clips); setErrors([]) }}>{clips ? t.hideClips : t.clips}</button>
    </div>
    <ComparePair source={still('lit')} comparison={still('shaded')} region={region} onChange={setRegion}
      locale={locale} testId="lab-pair" />
    <div id="lab-clips" ref={videos} hidden={!clips}>
      {clips && <>
        {paused && <p role="status">{t.pause}</p>}
        <div className="reviewClips">
          {(['before', 'after'] as const).map(phase => <figure key={phase}>
            <figcaption>{t.clipTitle} · {t[phase]}</figcaption>
            {errors.includes(phase) ? <p role="alert">{t.failed}</p> :
              <video aria-label={t.clipTitle + ' · ' + t[phase]} controls={!paused} muted playsInline preload="metadata"
                src={lab + phase + '.webm'} width="1296" height="720"
                onPlay={event => {
                  const clip = event.currentTarget
                  videos.current?.querySelectorAll('video').forEach(other => {
                    if (paused || document.hidden || other !== clip) other.pause()
                  })
                }}
                onError={() => setErrors(previous => [...previous, phase])} />}
          </figure>)}
        </div>
      </>}
    </div>
  </div>
}

// A new source (or fixture) must never inherit an old angle, crop or unsaved credit.
export const ReviewBoard = memo(function ReviewBoard(props: Props) {
  const { sceneId, sourceHash } = props.dossier
  return <SceneReview key={`${sceneId}:${sourceHash}:${props.fixture ?? ''}`} {...props} />
})

function SceneReview({
  dossier, locale = 'vi', fixture = null, paused = false, onRead, picker, initialStudy,
}: Props) {
  const t = reviewCopy[locale]
  const [state, setState] = useState(() => initialReviewState(dossier))
  const [labOpen, setLabOpen] = useState(false)
  const [angle, setAngle] = useState(initialStudy ? 'front' : 'proposal')
  const [studyRegion, setStudyRegion] = useState(fullRegion)
  const study = angle !== 'proposal'
  const vi = locale === 'vi'
  const labels = vi
    ? { front: 'Góc gốc', side: 'Góc bên', rear: 'Phía sau', proposal: 'Đề xuất và góp ý' }
    : { front: 'Original view', side: 'Side view', rear: 'Rear view', proposal: 'Proposals and notes' }
  const [canAttach, setCanAttach] = useState(false)
  const board = useRef<HTMLElement>(null)
  const tabList = useRef<HTMLDivElement>(null)
  const { sceneId, views, extensionProposals, reviewIssues } = dossier
  const view = views.find(v => v.id === state.viewId)!
  const proposal = extensionProposals.find(item => item.id === state.proposalId)
  const phaseLabel = state.phase === 'before' ? t.off : t.on
  const original = manifest.sources.find(file => file.sourceId === sceneId)!
  const renders = fixtureRenders(fixture)
  const renderCount = renders ? Object.keys(renders).length : views.filter(v => v.render).length

  useEffect(() => {
    // Direct links can arrive before React inserts the anchor.
    if (location.hash !== '#art-review') return
    const frame = requestAnimationFrame(() => {
      board.current?.focus({ preventScroll: true })
      board.current?.scrollIntoView()
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const source: ReviewPicture = {
    label: t.source, src: '/foundation/review/sources/' + encodeURIComponent(dossier.filename),
    alt: dossier.summary, lang: 'vi', aspect: original.width / original.height,
  }
  const comparison: ReviewPicture = {
    label: proposal ? t.proposal + ' · ' + (proposal.before ? phaseLabel : t.choices[proposal.kind]) : t.sourceOnly,
    src: proposal ? (state.phase === 'before' ? proposal.before : proposal.media) : null,
    alt: state.phase === 'before' ? t.off : proposal?.description ?? t.absent,
    lang: state.phase === 'before' || !proposal || renders ? locale : 'vi', aspect: 16 / 9,
  }
  if (renders) {
    comparison.src = renders[view.kind] ?? null
    comparison.label = t.sample
    comparison.alt = t.labNote
  }
  if (fixture === 'missing') comparison.src = null
  if (fixture === 'corrupt') comparison.src = 'data:image/png;base64,AA=='

  function changeTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = { ArrowRight: (index + 1) % views.length, ArrowLeft: (index + views.length - 1) % views.length,
      Home: 0, End: views.length - 1 }
    if (event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(next, event.key)) return
    event.preventDefault()
    const target = next[event.key as keyof typeof next]
    setState(selectView(dossier, views[target]))
    tabList.current?.querySelectorAll('button')[target].focus()
  }

  function showIssue(issue: ReviewIssue, focus: boolean) {
    setState(restoreIssue(issue))
    if (focus) {
      const pair = board.current?.querySelector<HTMLElement>('[data-testid="compare-pair"]')
      pair?.focus({ preventScroll: true })
      pair?.scrollIntoView({ block: 'start' })
    }
  }

  return <section className="reviewBoard" id="art-review" ref={board} tabIndex={-1} lang={locale}
    aria-labelledby="review-heading" onFocusCapture={onRead} data-testid="review-board"
    data-scene-id={sceneId} data-view-kind={view.kind} data-proposal-id={state.proposalId ?? ''}
    data-phase-view={state.phase} data-render-count={renderCount}>
    <div className="reviewHeading">
      <h2 id="review-heading">{t.compare} {sceneId}</h2>
      <a href="#art-registry">{t.registry}</a>
    </div>
    {fixture && <p className="reviewMessage" data-testid="simulation-label">
      <strong>{t.fixture}: {fixture}</strong> · {t.renderCount}: {renderCount}
    </p>}
    {renders && !renderCount && <p><strong>{t.noRenders}.</strong> {t.emptyBody}</p>}
    <p className="reviewQuestion" data-issue-id={reviewIssues[0].id}>
      <strong>{t.question}: </strong><span lang="vi">{reviewIssues[0].comment}</span>
    </p>
    {picker && <div className="reviewNavigation">
      {picker}
      <div className="reviewActions" role="group" aria-label={vi ? 'Góc dựng' : 'Study view'}>
        {Object.entries(labels).map(([key, label]) => <button type="button" key={key}
          data-study={key} aria-pressed={angle === key} onClick={() => {
            if (angle !== key) setStudyRegion(fullRegion)
            setAngle(key)
          }}>{label}</button>)}
      </div>
    </div>}
    {study && <>
      <p className="reviewHint">{vi
        ? 'Ảnh render từ cùng một cảnh Blender. Chi tiết đang chờ duyệt. Chọn góc gốc để so cùng vùng.'
        : 'Rendered from one Blender scene. Details await review. Use Original view to compare matching regions.'}</p>
      <ComparePair key={angle} testId="study-pair" locale={locale} region={studyRegion} onChange={setStudyRegion}
        source={{ ...source, label: sceneId + ' · ' + t.source }}
        comparison={{ label: sceneId + ' · Blender · ' + labels[angle as keyof typeof labels] + ' · ' + t.pending,
          alt: dossier.summary, lang: 'vi', aspect: angle === 'front' ? source.aspect : 1.6,
          src: '/foundation/review/studies/' + sceneId + (angle === 'front' ? '' : '-' + angle) + '.png' }} />
      {location.hostname === '127.0.0.1' && <div className="reviewActions">
        <a href={'http://127.0.0.1:4189/?scene=' + sceneId} target="_blank" rel="noopener">
          {vi ? 'Xoay mô hình 3D' : 'Orbit the 3D model'}
        </a>
        <a href={'http://127.0.0.1:4189/detail/' + sceneId + '.png'} target="_blank" rel="noopener">
          {vi ? 'So chi tiết ở 2×' : 'Compare details at 2×'}
        </a>
        <span className="reviewHint">{vi ? 'Cần mở trình xem cục bộ ở cổng 4189.' : 'Requires the local viewer on port 4189.'}</span>
      </div>}
    </>}
    <div hidden={study}>
    <p className="reviewHint">{!renders && t.disclosure} {t.langNote}</p>
    <div className="reviewNavigation">
      <div className="viewTabs" ref={tabList} role="tablist" aria-label={t.tabs}>
        {views.map((option, index) => <button key={option.id} type="button" role="tab" id={'tab-' + option.id}
          data-view-kind={option.kind} aria-selected={view.id === option.id} aria-controls="review-panel"
          tabIndex={view.id === option.id ? 0 : -1} onClick={() => setState(selectView(dossier, option))}
          onKeyDown={event => changeTab(event, index)}>{t.views[option.kind]}</button>)}
      </div>
      {!renders && <label>{t.select}
        <select name="proposalId" value={state.proposalId ?? ''}
          onChange={event => setState({ ...state, proposalId: event.target.value || null, phase: 'after' })}>
          {extensionProposals.map(item => <option key={item.id} value={item.id}>{t.choices[item.kind]}</option>)}
          <option value="">{t.sourceOnly}</option>
        </select>
      </label>}
    </div>
    <div role="tabpanel" id="review-panel" aria-labelledby={'tab-' + view.id}>
      {!renders && proposal?.before && <div className="reviewActions featureActions" role="group" aria-label={t.choices.feature}>
        {(['before', 'after'] as const).map(phase => <button key={phase} type="button" data-action={phase}
          aria-pressed={state.phase === phase} onClick={() => setState({ ...state, phase })}>{t[phase]}</button>)}
      </div>}
      <ComparePair source={source} comparison={comparison} region={state.region} onVisibleChange={setCanAttach}
        sourceOnly={!proposal && !renders && fixture !== 'missing' && fixture !== 'corrupt'}
        onChange={region => setState(previous => ({ ...previous, region }))} locale={locale} />
      <div className="reviewContext">
        <p lang="vi">{view.label}</p>
        {!renders && proposal && <p><strong>{t.pending} · </strong><span lang="vi">{proposal.description}</span></p>}
      </div>
    </div>
    </div>
    <details className="reviewChecklist">
      <summary>{t.checklist} · {sceneId}</summary>
      <ol lang="vi">{dossier.checklist.map(item => <li key={item}>{item}</li>)}</ol>
    </details>
    <div hidden={study}>
    <ReviewDraft locale={locale} dossier={dossier} state={state} canAttach={canAttach}
      onRestore={showIssue} longUrl={fixture === 'long-url'} />
    </div>
    <details className="reviewLab" data-testid="review-lab" onToggle={event => setLabOpen(event.currentTarget.open)}>
      <summary>{t.lab}</summary>
      {labOpen && <LabComparison locale={locale} paused={paused} />}
    </details>
  </section>
}
