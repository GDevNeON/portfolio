import { useLayoutEffect, useRef, useState } from 'react'
import { foundationContent } from '../config/content'
import { VIXIE_ANCHOR_ID } from '../runtime/anchors'
import { Button, ButtonLink } from './Button'
import { ChoiceGroup } from './ChoiceGroup'
import { CrystalMark } from './SceneAnchor'
import { ImageFrame, ReadingFrame, type ReadingFrameProps } from './ReadingFrame'
import type { FoundationLocale } from './copy'

const project = foundationContent.projects.find(item => item.id === 'vixie-mobile')
const copy = {
  vi: {
    intro: 'Một người bạn AI trên hình nền động.',
    read: 'Đọc về Vixie', fold: 'Gấp lại', close: 'Đóng bài', settings: 'Tùy chọn',
    description: 'Vixie là ứng dụng hình nền động tích hợp một nhân vật AI. Nhân vật này đồng hành cùng bạn về mặt cảm xúc và khuyến khích những thói quen tích cực.',
    source: 'Mã nguồn: Vixie', alt: 'Nhân vật đứng bên vịnh trên màn hình điện thoại.',
    caption: 'Hình nền động của Vixie.', unavailable: 'Không xem được ảnh Vixie.', style: 'Khung đọc',
    choices: [['book', 'Trang sách'], ['panel', 'Bảng'], ['plain', 'Không khung']],
  },
  en: {
    intro: 'An AI companion on your live wallpaper.',
    read: 'Read about Vixie', fold: 'Collapse', close: 'Close story', settings: 'Settings',
    description: project?.description, source: 'Source code: Vixie',
    alt: 'An illustrated figure by the bay on a phone screen.',
    caption: 'Vixie live wallpaper.', unavailable: 'Vixie image unavailable.', style: 'Reading frame',
    choices: [['book', 'Book'], ['panel', 'Panel'], ['plain', 'Plain']],
  },
} as const

type Props = {
  locale: FoundationLocale
  menuOpen: boolean
  onRead: () => void
  onLeave: () => void
  onSettings: (button: HTMLButtonElement) => void
}

// The whole document scrolls. Do not move a reader on ordinary re-renders,
// on a background recovery, or when focus has left this section.
function reveal(target: HTMLElement, edge = target) {
  target.focus({ preventScroll: true })
  if (document.activeElement !== target) return
  const box = target.getBoundingClientRect()
  const start = edge.getBoundingClientRect().top
  const inset = 16
  if (start < inset || edge.getBoundingClientRect().bottom > innerHeight - inset) {
    const top = edge !== target || start < inset ? start - inset : box.bottom + inset - innerHeight
    window.scrollBy({ top, behavior: 'instant' })
  }
}

export function ReadingPanel({ locale, menuOpen, onRead, onLeave, onSettings }: Props) {
  const t = copy[locale]
  const [open, setOpen] = useState(false)
  const [frame, setFrame] = useState<ReadingFrameProps['variant']>('book')
  const trigger = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const wasOpen = useRef(false)
  useLayoutEffect(() => {
    if (wasOpen.current === open) return
    wasOpen.current = open
    if (open && title.current) reveal(title.current, title.current.closest('section') ?? title.current)
    else if (trigger.current) reveal(trigger.current)
  }, [open])
  if (!project) return null

  function toggle() {
    setOpen(!open)
    if (open) onLeave()
    else onRead()
  }

  return <div className="readingStory" data-anchor-id={VIXIE_ANCHOR_ID} onKeyDown={event => {
    if (open && !menuOpen && event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing) {
      event.preventDefault()
      toggle()
    }
  }}>
    <div className="readingLead">
      <p data-testid="reading-intro"><strong>{project.title}{open && ':'}</strong> {t.intro}</p>
      <Button ref={trigger} id="reading-trigger" data-action="open-reading" data-anchor-id={VIXIE_ANCHOR_ID}
        aria-controls="reading-panel" aria-expanded={open} onClick={toggle}>
        {open ? t.fold : t.read}
        <span className="panelEdge" aria-hidden="true" />
      </Button>
    </div>
    <ReadingFrame as="section" id="reading-panel" hidden={!open} data-testid="reading-panel"
      data-anchor-id={VIXIE_ANCHOR_ID} variant={frame} aria-labelledby="reading-heading"
      onFocusCapture={onRead} onPointerDownCapture={onRead} onWheelCapture={onRead}>
      {open && <>
        <div className="readingTitle">
          <h2 id="reading-heading" ref={title} tabIndex={-1}>
            <span className="readingMark" data-testid="reading-marker" data-anchor-id={VIXIE_ANCHOR_ID}>
              <CrystalMark />
            </span>{project.title}
          </h2>
          <Button icon="settings" data-action="reading-settings" aria-haspopup="dialog"
            onClick={event => onSettings(event.currentTarget)}>{t.settings}</Button>
        </div>
        <div className="readingBody">
          <div>
            <p id="reading-description" data-testid="reading-description">{t.description}</p>
            <p className="studyNote" lang="en">{project.tags.join(' · ')}</p>
            {project.link && <ButtonLink variant="text" data-testid="reading-source" href={project.link}>
              {t.source}
            </ButtonLink>}
          </div>
          <ImageFrame variant="project" locale={locale} data-testid="reading-image"
            src={project.images[0]} width={1080} height={2408} alt={t.alt} caption={t.caption} fallbackText={t.unavailable} />
        </div>
        <div className="readingFooter">
          <ChoiceGroup name="reading-frame" title={t.style} value={frame}
            onSelect={setFrame} options={t.choices} />
          <Button icon="close" data-action="close-reading" onClick={toggle}>{t.close}</Button>
        </div>
      </>}
    </ReadingFrame>
  </div>
}
