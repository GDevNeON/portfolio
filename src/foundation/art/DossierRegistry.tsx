import { memo, useRef, type KeyboardEvent } from 'react'
import type { SceneId } from '../config/types'
import { artDossiers } from './registry'
import type { ArtDossier, NormalizedRect } from './types'

// Subject descriptions for navigation only. Never populate credit.title from these.
const subjects: Record<SceneId, [string, string]> = {
  A01: ['Núi, sông và lâu đài', 'Mountains, rivers and castle'],
  A02: ['Pha lê trong hang đá', 'Crystals in the cave'],
  A03: ['Vách núi và thác nước', 'Cliff and waterfall'],
  A04: ['Mèo đen trên bờ kè', 'Black cat on the sea wall'],
  A05: ['Sinh vật trắng trên thung lũng', 'White creature over the valley'],
  A06: ['Rồng trắng và người lữ hành', 'White dragon and traveler'],
  A07: ['Thành phố trên mây và người cưỡi', 'Floating city and rider'],
  A08: ['Quả cầu giữa hai vành vàng', 'Orb between golden rings'],
  A09: ['Tháp trắng và đá lơ lửng', 'White tower and floating rocks'],
}

const words = {
  vi: {
    heading: 'Sổ duyệt art', noRender: 'Chưa có bản dựng để đối chiếu',
    intro: 'Mở từng cảnh để xem checklist, góc máy và phần bổ sung đề xuất.',
    arrows: 'Lên, xuống để chọn dòng', escape: 'Thu gọn', all: 'Cả ba góc',
    reference: 'Chuẩn đồ họa', focus: 'Cần đối chiếu', checklist: 'Checklist ảnh gốc',
    exception: 'Ngoại lệ đã thống nhất', safe: 'Vùng dành cho chữ', source: 'Tệp gốc',
    title: 'Tên art chưa có', artist: 'Tác giả chưa xác nhận', url: 'URL nguồn chưa có',
    camera: 'Góc máy', crop: 'Vùng ảnh gốc', position: 'Vị trí', target: 'Hướng tới',
    details: 'Thông số máy và vùng ảnh', units: 'Từ góc trên trái: x, y, rộng × cao.',
    proposed: 'Góc đề xuất, chưa đo', verified: 'Góc đã kiểm chứng', render: 'Xem bản dựng',
    missing: 'Thiếu bản dựng', clip: 'Xem đoạn phim', later: 'Chờ video ở giai đoạn 2',
    views: { overall: 'Tổng thể', subject: 'Chủ thể', addition: 'Phần bổ sung' },
    proposals: 'Đề xuất ngoài ảnh gốc', region: 'Vùng liên quan', why: 'Lý do', visible: 'Khi quan sát',
    kinds: { side: 'Mặt khuất', wide: 'Khung ngang', feature: 'Chi tiết mới' },
    approvals: { pending: 'Chưa duyệt', approved: 'Đã duyệt', 'changes-requested': 'Cần chỉnh sửa' },
    open: 'Xem ảnh đề xuất', off: 'Không có chi tiết', on: 'Có chi tiết', waiting: 'Chưa có ảnh đề xuất',
    close: 'Thu gọn', scene: 'Cảnh', top: 'Về đầu sổ',
  },
  en: {
    heading: 'Art review', noRender: 'No render to compare yet',
    intro: 'Open a scene to review its checklist, camera angles and proposals. The original notes are in Vietnamese.',
    arrows: 'Up or down to select a row', escape: 'Collapse', all: 'All three views',
    reference: 'Visual reference', focus: 'Review question', checklist: 'Source checklist',
    exception: 'Agreed exception', safe: 'Text-safe area', source: 'Original file',
    title: 'Artwork title pending', artist: 'Artist unconfirmed', url: 'Source URL pending',
    camera: 'Camera views', crop: 'Source crop', position: 'Position', target: 'Target',
    details: 'Camera and crop settings', units: 'From the top left: x, y, width × height.',
    proposed: 'Proposed, not measured', verified: 'Verified angle', render: 'View render',
    missing: 'Render missing', clip: 'View clip', later: 'Video pending Phase 2',
    views: { overall: 'Overall', subject: 'Subject', addition: 'Addition' },
    proposals: 'Proposed additions', region: 'Relevant area', why: 'Why', visible: 'What to look for',
    kinds: { side: 'Hidden side', wide: 'Landscape extension', feature: 'New feature' },
    approvals: { pending: 'Pending approval', approved: 'Approved', 'changes-requested': 'Changes requested' },
    open: 'View proposal', off: 'Without feature', on: 'With feature', waiting: 'Proposal image pending',
    close: 'Collapse', scene: 'Scene', top: 'Back to index',
  },
}

type Locale = keyof typeof words

const percent = (n: number) => Math.round(n * 10000) / 100 + '%'

function dimensions({ x, y, width, height }: NormalizedRect) {
  return `${percent(x)}, ${percent(y)}, ${percent(width)} × ${percent(height)}`
}

function describeRegion({ x, y, width, height }: NormalizedRect, locale: Locale) {
  return locale === 'vi'
    ? `từ trái ${percent(x)}, từ trên ${percent(y)} · rộng ${percent(width)} × cao ${percent(height)}`
    : `${percent(x)} from left, ${percent(y)} from top · ${percent(width)} wide × ${percent(height)} high`
}

function jumpToRow(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const rows = Array.from(event.currentTarget.closest('ol')!.querySelectorAll<HTMLElement>('.sceneTitle'))
  const index = rows.indexOf(event.currentTarget)
  const destination = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: rows.length - 1 }
  if (!Object.hasOwn(destination, event.key)) return
  event.preventDefault()
  rows[destination[event.key as keyof typeof destination]]?.focus()
}

function DossierRow({ item, locale }: { item: ArtDossier; locale: Locale }) {
  const { sceneId, credit, approval, views, extensionProposals, reviewIssues } = item
  const row = useRef<HTMLDetailsElement>(null)
  const title = useRef<HTMLElement>(null)
  const t = words[locale]
  const sharedStatus = views.every(view => view.status === views[0].status && !view.render && !view.clip)
    ? `availability-${sceneId}` : null

  function close() {
    if (!row.current?.open) return
    row.current.open = false
    title.current?.focus()
  }

  return <li>
    <details ref={row} data-scene-id={sceneId} data-source-hash={item.sourceHash}
      data-approval={approval.status} onKeyDown={event => {
        if (event.key === 'Escape' && !event.defaultPrevented) close()
      }}>
      <summary className="sceneTitle" ref={title} onKeyDown={jumpToRow} aria-keyshortcuts="ArrowUp ArrowDown Home End Escape">
        <span className="sceneCode">{sceneId}</span>
        <span>{subjects[sceneId][locale === 'vi' ? 0 : 1]}
          {sceneId === 'A01' && <small className="artReference">{t.reference}</small>}
        </span>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="m5 9 7 7 7-7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="sceneReading">
        <div className="sceneLead">
          <div>
            <span className="artCaption">{t.scene} {sceneId} · {t.approvals[approval.status]}</span>
            <p lang="vi">{item.summary}</p>
          </div>
          <div>
            <strong>{t.focus}</strong>
            <p lang="vi">{reviewIssues[0].comment}</p>
          </div>
        </div>
        <div className="sceneColumns">
          <div>
            <h3>{t.checklist}</h3>
            {item.exceptions.map(note => <p key={note}><strong>{t.exception}: </strong><span lang="vi">{note}</span></p>)}
            <div className="artChecks" role="list" lang="vi">
              {item.checklist.map(check => <p role="listitem" key={check}>{check}</p>)}
            </div>
            <h3>{t.source}</h3>
            <p>{item.filename}</p>
            <p className="artCaption">{credit.title ?? t.title} · {credit.creditedArtist ?? t.artist} · {credit.sourceUrl ?? t.url}</p>
            <p className="artCaption">SHA-256 <code>{item.sourceHash}</code></p>
          </div>
          <div>
            <h3>{t.camera}</h3>
            {sharedStatus && <p className="artCaption" id={sharedStatus}>
              {t.all}: {views[0].status === 'proposed' ? t.proposed : t.verified} · {t.missing} · {t.later}
            </p>}
            {views.map(view => <div key={view.id} role="group" data-view-kind={view.kind}
              aria-labelledby={`label-${view.id}`} aria-describedby={sharedStatus ?? `availability-${view.id}`}>
              <strong id={`label-${view.id}`}>{t.views[view.kind]}</strong> · <span lang="vi">{view.label}</span>
              {!sharedStatus && <p className="artCaption" id={`availability-${view.id}`}>
                {view.status === 'proposed' ? t.proposed : t.verified} · {view.render ? <a href={view.render}>{t.render}</a> : t.missing}
                {' · '}{view.clip ? <a href={view.clip}>{t.clip}</a> : t.later}
              </p>}
            </div>)}
            <details className="artCamera">
              <summary aria-label={`${t.details} · ${sceneId}`}>{t.details}</summary>
              <p>{t.units}</p>
              <p>{t.safe}: {dimensions(item.textSafeRegion)}</p>
              {views.map(({ id, kind, sourceCrop, camera }) => <p key={id}>
                <strong>{t.views[kind]}</strong> · {t.crop}: {dimensions(sourceCrop)}<br />
                {t.position}: ({camera.position.join(', ')}) · {t.target}: ({camera.target.join(', ')}) · FOV: {camera.fov}°
              </p>)}
            </details>
            <h3>{t.proposals}</h3>
            {extensionProposals.map(p => <div key={p.id} data-proposal-kind={p.kind} data-proposal-id={p.id} data-approval={p.approval.status}>
              <strong>{t.kinds[p.kind]}</strong> · <span className="artCaption">{t.approvals[p.approval.status]}</span>
              <p lang="vi">{p.description}</p>
              <p className="artCaption">{t.why}: <span lang="vi">{p.rationale}</span><br />
                {t.visible}: <span lang="vi">{p.visibility}</span><br />
                {t.region}: {describeRegion(p.region, locale)}</p>
              <div className="artLinks">
                {p.before && <a href={p.before} aria-label={`${t.off} · ${sceneId}`}>{t.off}</a>}
                {p.media ? <a href={p.media} aria-label={`${p.before ? t.on : t.open} · ${t.kinds[p.kind]} · ${sceneId}`}>{p.before ? t.on : t.open}</a> : <span className="artCaption">{t.waiting}</span>}
              </div>
            </div>)}
          </div>
        </div>
        <div className="artLinks">
          <button type="button" onClick={close}>{t.close} {sceneId}</button>
          <a href="#art-registry">{t.top}</a>
        </div>
      </div>
    </details>
  </li>
}

export const DossierRegistry = memo(function DossierRegistry({ locale = 'vi', onRead }: { locale?: Locale; onRead: () => void }) {
  const t = words[locale]
  const anyRender = artDossiers.some(dossier => dossier.views.some(view => view.render))
  return <section className="artRegistry" id="art-registry" tabIndex={-1} onFocusCapture={onRead} data-testid="art-registry"
    lang={locale} aria-label={locale === 'vi' ? 'Chín nguồn art' : 'Nine source artworks'}>
    <svg className="artDivider" aria-hidden="true" width="128" height="16" viewBox="0 0 128 16" fill="none">
      <path d="M1 12C42 12 43 1 77 5S111 12 127 3M58 11C75 7 83 15 98 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
    <h2>{t.heading}</h2>
    <p>{!anyRender && <strong>{t.noRender}. </strong>}{t.intro}
      <span className="artKeys artCaption" id="art-keys">
        <kbd aria-hidden="true">↑↓</kbd> {t.arrows} · <kbd>Esc</kbd> {t.escape}
      </span>
    </p>
    <ol role="list" aria-describedby="art-keys">
      {artDossiers.map(item => <DossierRow key={item.sceneId} item={item} locale={locale} />)}
    </ol>
  </section>
})
