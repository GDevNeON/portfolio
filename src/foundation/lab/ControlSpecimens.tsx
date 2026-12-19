import { useRef, useState } from 'react'
import { siteConfig } from '../../siteConfig'
import { DesignShowcase } from '../preview/DesignShowcase'
import { foundationContent as content } from '../config/content'
import { Button, ButtonLink } from '../ui/Button'
import { ChoiceGroup } from '../ui/ChoiceGroup'
import { ImageFrame, ReadingFrame } from '../ui/ReadingFrame'
import type { FoundationLocale } from '../ui/copy'

const labels = {
  vi: {
    open: 'So chữ và khung đọc', close: 'Đóng mẫu chữ và khung đọc',
    size: 'Chọn cỡ chữ', label: 'Chú thích', body: 'Đoạn văn', heading: 'Tiêu đề', display: 'Chữ lớn',
    selected: 'Mặc định bản thử', trial: 'Mẫu đối chiếu', source: 'Mã nguồn',
    booking: 'Màn hình chi tiết đặt xe', bookingAlt: 'Trang quản lý hiển thị thông tin chuyến đi và vé đã đặt.',
    portrait: 'Khung chân dung', fixture: 'Hình nền Vixie dùng để thử khung dọc, không phải ảnh chân dung.',
    mobileAlt: 'Hình nền Vixie trên màn hình điện thoại với nhân vật đứng bên vịnh.',
  },
  en: {
    open: 'Compare type and reading frames', close: 'Close type and reading frames',
    size: 'Choose a type size', label: 'Label', body: 'Body', heading: 'Heading', display: 'Display',
    selected: 'Preview default', trial: 'Comparison', source: 'Source code',
    booking: 'Booking details screen', bookingAlt: 'The dashboard shows the trip details and the booked ticket.',
    portrait: 'Portrait frame', fixture: 'Vixie wallpaper for a vertical frame test, not a portrait.',
    mobileAlt: 'Vixie wallpaper on a phone, showing an illustrated figure by the bay.',
  },
} as const

const roles = ['label', 'body', 'heading', 'display'] as const
type TextRole = typeof roles[number]

function TypeComparison({ locale }: { locale: FoundationLocale }) {
  const t = labels[locale]
  const [role, setRole] = useState<TextRole>('body')
  return <div className="typeComparison" data-testid="type-comparison">
    <ChoiceGroup<TextRole> name="type-role" title={t.size} value={role} onSelect={setRole}
      options={roles.map(key => [key, t[key]])} />
    <div className="typeSpread">
      {(['spectral', 'crimson'] as const).map(font =>
        <section key={font} aria-labelledby={'type-' + font}>
          <h2 id={'type-' + font}>
            <span lang="en">{font === 'spectral' ? 'Spectral' : 'Crimson Text'}</span>
            <span>{font === 'spectral' ? t.selected : t.trial}</span>
          </h2>
          <div className="typeSpecimen" data-font={font} data-role={role}
            data-weight={role === 'label' || role === 'body' ? 400 : 600}>
            <p lang="vi">{content.name} · {content.signature}</p>
            <p lang="vi">Bên vách núi, ánh sáng đổi nhẹ khi người lữ hành bước tới.</p>
            <p lang="en">By the cliff, the light shifts as the traveler approaches.</p>
            <p data-percent="">0% · 50% · 100%</p>
          </div>
        </section>)}
    </div>
  </div>
}

// Real project records only. A development fixture tests a tall illustration
// without substituting a project screenshot for the owner's portrait.
function ReadingSamples({ locale }: { locale: FoundationLocale }) {
  const t = labels[locale]
  const mobile = content.projects.find(project => project.id === 'vixie-mobile')
  const web = content.projects.find(project => project.id === 'booking-web')
  const portraitTest = import.meta.env.DEV && new URLSearchParams(location.search).get('frameFixture') === 'portrait'
  return <div className="readingSamples" data-testid="reading-frames">
    <ReadingFrame variant="plain">
      <h2><span lang="vi">{content.name}</span> <span lang="en">{siteConfig.title}</span></h2>
      <svg width="144" height="12" viewBox="0 0 144 12" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="M1 9C31 -4 67 19 143 2" />
      </svg>
    </ReadingFrame>
    <div className="readingSpread" data-testid="picture-frames">
      {mobile && <ReadingFrame variant="book">
        <h3 lang="en">{mobile.title}</h3>
        <p lang="en">{mobile.description}</p>
        <p className="studyNote" lang="en">{mobile.tags.join(' · ')}</p>
        {mobile.link && <ButtonLink variant="text" href={mobile.link}>
          <span>{t.source}: <span lang="en">{mobile.title}</span></span>
        </ButtonLink>}
      </ReadingFrame>}
      {portraitTest && mobile ? <ImageFrame variant="portrait" locale={locale} src={mobile.images[0]}
        width={1080} height={2408} alt={t.mobileAlt} caption={t.fixture} /> :
        <ImageFrame variant="portrait" locale={locale} alt={t.portrait} />}
      {web && <ReadingFrame variant="panel">
        <h3 lang="en">{web.title}</h3>
        <ImageFrame variant="project" locale={locale} src={web.images[0]}
          width={1429} height={734} alt={t.bookingAlt} caption={t.booking} />
        <p lang="en">{web.description}</p>
        {web.link && <ButtonLink variant="text" href={web.link}>
          <span>{t.source}: <span lang="en">{web.title}</span></span>
        </ButtonLink>}
      </ReadingFrame>}
    </div>
  </div>
}

type Props = {
  locale: FoundationLocale
  onRead: () => void
  onClose: () => void
  menuOpen: boolean
}

export function ControlSpecimens({ locale, menuOpen, onRead, onClose }: Props) {
  const [expanded, setExpanded] = useState(false)
  const summary = useRef<HTMLElement>(null)
  const t = labels[locale]

  function close() {
    const opener = summary.current
    const panel = opener?.closest('details')
    if (!panel || !opener) return
    panel.open = false
    opener.focus({ preventScroll: true })
    opener.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }

  return <details id="study-specimens" className="controlSpecimens" lang={locale}
    onToggle={event => {
      const open = event.currentTarget.open
      setExpanded(open)
      if (open) onRead()
      else onClose()
      // The study's return link can change the height above this disclosure.
      // Keep its opener visible, but never pull back someone who has moved on.
      requestAnimationFrame(() => {
        const opener = summary.current
        if (opener && document.activeElement === opener) {
          const box = opener.getBoundingClientRect()
          if (box.top < 12 || box.bottom > innerHeight - 12) {
            opener.scrollIntoView({ block: 'nearest', behavior: 'instant' })
          }
        }
      })
    }}
    onKeyDown={event => {
      if (!expanded || menuOpen || event.defaultPrevented || event.key !== 'Escape') return
      event.preventDefault()
      close()
    }}>
    <summary ref={summary}>{t.open}</summary>
    {expanded && <div onFocusCapture={onRead} onPointerDownCapture={onRead} onWheelCapture={onRead}>
      <DesignShowcase locale={locale}>
        <TypeComparison locale={locale} />
        <ReadingSamples locale={locale} />
      </DesignShowcase>
      <Button icon="up" data-action="close-specimens" onClick={close}>{t.close}</Button>
    </div>}
  </details>
}
