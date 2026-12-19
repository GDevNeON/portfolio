import { useState } from 'react'
import { reviewCopy } from '../art/reviewCopy'
import { artDossiers } from '../art/registry'
import { sessionNotice } from '../state/preferences'
import { Button, ButtonLink } from '../ui/Button'
import { foundationCopy, type FoundationLocale } from '../ui/copy'
import { LoadingAnnouncement } from '../ui/LoadingScreen'
import { ImageFrame } from '../ui/ReadingFrame'
import { runtimeCopy, loadingCopy, hintCopy } from '../ui/statusCopy'
import { states, transferSample, type Sample } from './stateFixtures'

export function StateCatalog({ locale }: { locale: FoundationLocale }) {
  const [sample, select] = useState<Sample>('initial')
  const vi = locale === 'vi'
  const names = states[locale]
  const t = foundationCopy[locale]
  const art = reviewCopy[locale]
  const notice = runtimeCopy[locale]
  const hint = hintCopy[locale]
  const load = transferSample(sample)
  const title = vi ? 'Vixie Mobile — Tùy chỉnh hình nền và quản lý bộ sưu tập trên điện thoại' :
    'Vixie Mobile — Customising wallpapers and managing collections on your phone'

  function message() {
    switch (sample) {
      case 'initial': case 'slow': case 'preparing':
        return <>
          {sample === 'initial' && <p>{loadingCopy[locale].hello}</p>}
          <p><LoadingAnnouncement locale={locale} state={{ loading: load,
            loadPhase: sample === 'preparing' ? 'preparing' : 'transfer' }} />
            {sample === 'initial' && ' — ' + load.percent + '%'}</p>
          <progress max={100} value={load.percent} aria-label={loadingCopy[locale].loading} />
        </>
      case 'hold': return <p>{t.menuWaiting} — 64%</p>
      case 'offline': case 'resuming': return <p>{notice[sample].join(' ')}</p>
      case 'partial': return <p>{notice.partial} {vi ? 'Bạn có thể tiếp tục xem cảnh.' : 'You can keep exploring the scene.'}</p>
      case 'failed': case 'again': return <>
        <p>{notice[sample].join(' ')}</p>
        <Button icon="retry" onClick={() => select(sample === 'failed' ? 'again' : 'preparing')}>{notice.retry}</Button>
      </>
      case 'storage': return <p>{sessionNotice[locale]}</p>
      case 'hint': return <>
        <p>{hint.message}</p>
        <ButtonLink href="#study-heading">{hint.settings}</ButtonLink>
        <Button onClick={() => select('initial')}>{hint.dismiss}</Button>
      </>
      case 'empty': return <p>{t.unavailable}</p>
      case 'one': case 'many': case 'disabled': case 'long': return <>
        <ButtonLink href="#projects">{sample === 'long' ? title : t.projects}</ButtonLink>
        {sample === 'many' && <ButtonLink href="#contact">{t.contact}</ButtonLink>}
        {sample === 'disabled' && <Button disabled disabledReason={t.unavailable}>{t.map}</Button>}
      </>
      case 'overflow': return <>
        <p>{t.scroll}</p>
        <nav aria-label={t.registry}>
          {artDossiers.map(row => <ButtonLink key={row.sceneId} variant="text"
            href={'?scene=' + row.sceneId + '#art-review'}>{art.compare} {row.sceneId}</ButtonLink>)}
        </nav>
      </>
      case 'missing': case 'error': return <ImageFrame variant="project" locale={locale} alt={title}
        src={sample === 'missing' ? null : 'data:image/png;base64,AA=='} width={800} height={450}
        caption={title} />
      case 'loading': return <figure><div className="imageMat" style={{ aspectRatio: '16 / 9' }}>{art.loading}</div>
        <figcaption>{title}</figcaption></figure>
      case 'review': return <p>{art.noRenders}. {art.emptyBody}</p>
      case 'media': return <p>{art.failed}</p>
    }
  }
  return <section className="stateCatalog" data-testid="state-catalog" aria-labelledby="catalog-title">
    <h2 id="catalog-title">{vi ? 'Mẫu trạng thái' : 'Status examples'}</h2>
    <p>{vi ? 'Mô phỏng bằng dữ liệu mẫu. Cảnh đang chạy giữ nguyên.' :
      'Simulated with sample data. The live scene stays unchanged.'}</p>
    <label>{vi ? 'Trạng thái' : 'Status'}
      <span className="catalogChoice">
        <span aria-hidden="true">{names[sample]}</span>
        <svg width="16" height="10" viewBox="0 0 16 10" aria-hidden="true">
          <path d="M1 1l7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
        <select name="sample" value={sample} onChange={event => select(event.target.value as Sample)}>
          {Object.entries(names).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select>
      </span>
    </label>
    <div className="catalogPreview" data-sample={sample} aria-live="polite">{message()}</div>
    <ButtonLink variant="text" href="#study-heading">{t.back}</ButtonLink>
  </section>
}
