import { useEffect, useRef } from 'react'
import { Button } from './Button'
import type { RuntimeController } from '../runtime/RuntimeController'
import type { RuntimeSnapshot } from '../runtime/types'
import { LoadingAnnouncement } from './LoadingScreen'

const copy = {
  vi: {
    paused: 'Đang tạm dừng.', reduced: 'Đang giảm chuyển động.',
    ready: 'Mẫu sẵn sàng', sectionRetry: 'Thử lại chặng chưa thành công',
    offline: ['Mất kết nối.', 'Bạn vẫn xem được phần đã tải.'],
    resuming: ['Đã kết nối lại.', 'Đang tải tiếp.'],
    resumed: ['Đã kết nối lại.', ''],
    partial: 'Một chi tiết chưa tải được.',
    menu: 'Góc nhìn được giữ khi mở menu.', reading: 'Đang giữ góc khi đọc.',
    hold: 'Đang giữ góc nhìn. Hãy chờ mẫu sẵn sàng.',
    failed: ['Cảnh gặp sự cố khi mở.', 'Thử tải lại cảnh hoặc đọc nội dung bên dưới.'],
    again: ['Lần thử này chưa mở được cảnh.', 'Bạn vẫn có thể đọc nội dung bên dưới.'],
    restoring: ['Đang mở lại cảnh.', 'Bạn vẫn có thể đọc nội dung bên dưới.'],
    retry: 'Thử lại cảnh',
  },
  en: {
    paused: 'Paused.', reduced: 'Reduced motion is on.',
    ready: 'Study ready', sectionRetry: 'Section retry unsuccessful',
    offline: ['You’re offline.', 'Loaded content is still available.'],
    resuming: ['Connection restored.', 'Loading resumed.'],
    resumed: ['Connection restored.', ''],
    partial: 'One detail couldn’t load.',
    menu: 'The view stays still while the menu is open.', reading: 'Holding your view while you read.',
    hold: 'Holding the current view. Wait until the study is ready.',
    failed: ['This scene couldn’t open.', 'Retry the scene or read the content below.'],
    again: ['The retry couldn’t open the scene.', 'You can still read the content below.'],
    restoring: ['Reopening the scene.', 'You can still read the content below.'],
    retry: 'Retry scene',
  },
} as const

type Props = { state: RuntimeSnapshot; runtime: RuntimeController; locale: keyof typeof copy; journeyMessage?: string }

function revealRetry(button: HTMLButtonElement) {
  const strip = button.parentElement
  if (!strip || !button.matches(':focus-visible')) return
  const box = strip.getBoundingClientRect()
  if (box.height <= innerHeight && (box.top < 0 || box.bottom > innerHeight)) {
    strip.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
}

// Pin a visible retry action to the nearest safe edge after reflow only.
// Scrolling it away intentionally, focusing another link or opening a dialog
// relinquishes that intent. Never interfere with ordinary document scrolling.
function useRetryReflow(present: boolean) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const target = button.current
    const study = target?.closest('.study')
    if (!present || !target || !study || typeof ResizeObserver !== 'function') return
    const available = () => target === document.activeElement && !document.hidden
    let visible = false
    let lastSize = ''
    const size = () => [innerWidth, innerHeight, getComputedStyle(target).fontSize].join(':')
    const remember = () => {
      if (!available()) { visible = false; return }
      const { top, bottom } = target.getBoundingClientRect()
      visible = top >= -1 && bottom <= innerHeight + 1
      lastSize = size()
    }
    const scrolled = () => {
      if (!available() || size() === lastSize) remember()
    }
    const reveal = () => {
      if (!available() || !visible) { remember(); return }
      const { top, bottom, height } = target.getBoundingClientRect()
      const edge = Math.min(12, Math.max(0, (innerHeight - height) / 2))
      const shift = top < edge ? top - edge : Math.max(0, bottom + edge - innerHeight)
      if (Math.abs(shift) > .5) window.scrollBy({ top: shift, behavior: 'instant' })
      remember()
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(study)
    observer.observe(target)
    remember()
    target.addEventListener('focus', remember)
    window.addEventListener('resize', reveal)
    window.addEventListener('scroll', scrolled, { passive: true })
    return () => {
      observer.disconnect()
      target.removeEventListener('focus', remember)
      window.removeEventListener('resize', reveal)
      window.removeEventListener('scroll', scrolled)
    }
  }, [present])
  return button
}

export function RuntimeStatus({ state, runtime, locale, journeyMessage }: Props) {
  const t = copy[locale]
  const phase = state.loadPhase
  const pending = state.lifecycle === 'recovering'
  const recovery = pending ? 'recovering' : phase !== 'error' ? null :
    state.retryFailed ? 'retry-failed' : state.lifecycle === 'context-lost' ? 'context-lost' : 'failed'
  const retry = useRetryReflow(!!recovery)
  const notice = pending ? t.restoring : state.retryFailed ? t.again : t.failed
  const loading = phase !== 'ready' && !recovery
  const { network, journey } = state
  const connection = network.offline ? 'offline' : network.resuming ? 'resuming' : network.resumed ? 'resumed' : 'online'
  const hint = connection === 'online' ? null : t[connection]
  const sectionRetry = journey?.status === 'error' && journey.retryFailed && !journey.busy && !state.pendingQuality
  const milestone = sectionRetry ? t.sectionRetry : journeyMessage ?? t.ready
  const message = state.hold ? t.hold : state.mode === 'reading' ? milestone + '. ' + t.reading :
    state.mode === 'menu' ? milestone + '. ' + t.menu : milestone

  // The contextual warning is visible beside the affected study. Only its
  // first sentence enters this live region, never transfer numbers.
  const partial = !recovery && !loading && !!journey?.warningIds.length
  const showState = !hint || loading || !!journeyMessage || state.hold || state.mode !== 'explore' ||
    state.paused || state.reducedMotion

  // Keep one live region. A retry isn't a new visit and mustn't announce the introduction twice.
  return <div className="runtimeStatus" data-testid={recovery ? 'runtime-recovery' : undefined}
    data-state={recovery ?? undefined} data-reason={state.failureReason ?? undefined}>
    <div>
      <p className="studyStatus" id="study-status" role="status" aria-atomic="true" data-phase={phase}
        data-network={connection}>
        {recovery ? <><strong>{notice[0]}</strong> {notice[1]}</> : showState && <>
          {state.paused && <strong>{t.paused} </strong>}
          {loading ? <LoadingAnnouncement state={state} locale={locale}
            followedByNotice={state.reducedMotion || !!hint} /> : message}
          {!loading && !message.endsWith('.') && (state.reducedMotion || partial || !!hint) && '.'}
          {state.reducedMotion && <> {t.reduced}</>}
        </>}
        {partial && <span className="loadingAccessible"> {t.partial}</span>}
        {hint && <>
          {(recovery || showState) && ' '}
          <span className="networkNotice" data-testid="network-status">
            <strong>{hint[0]}</strong>{hint[1] && ' ' + hint[1]}
          </span>
        </>}
      </p>
      {recovery && (state.paused || state.reducedMotion) &&
        <p className="studyNote">{[state.paused && t.paused, state.reducedMotion && t.reduced].filter(Boolean).join(' ')}</p>}
    </div>
    {recovery && <Button ref={retry} variant="primary" icon="retry" data-action="retry-runtime" aria-describedby="study-status"
      aria-disabled={pending} onFocus={event => revealRetry(event.currentTarget)}
      onClick={() => { if (!pending) void runtime.retry() }}>
      {t.retry}
    </Button>}
  </div>
}
