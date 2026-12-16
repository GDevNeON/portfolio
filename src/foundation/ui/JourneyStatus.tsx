import { Button } from './Button'
import { useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import type { JourneyState, RuntimeSnapshot } from '../runtime/types'

const messages = {
  vi: {
    changing: 'Đang đổi mức chi tiết.', section: 'Chặng', waiting: <>Chờ một chút để tiếp tục <span>hành trình</span></>,
    preparing: 'Sắp sẵn sàng, vui lòng chờ thêm một chút',
    slow: 'Việc tải đang chậm hơn dự kiến.',
    queue: 'Đang xếp lượt tải.', transfer: 'Đang nhận dữ liệu cảnh.', verify: 'Đang kiểm tra tệp.',
    decode: 'Đang giải mã mô hình.', compile: 'Đang chuẩn bị vật liệu.', draw: 'Đang vẽ khung hình đầu tiên.',
    bytes: 'Theo số byte đã nhận.', items: 'Theo số mục đã tải.',
    fetched: ['Đã nhận dữ liệu chặng 2', 'Đã nhận dữ liệu chặng 1'],
    fetching: ['Đang tải trước chặng 2', 'Đang tải lại chặng 1'],
    progress: ['Tiến độ chặng 2', 'Tiến độ chặng 1'],
    available: ['Chặng 2 đã sẵn sàng.', 'Đã có thể trở lại chặng 1.'],
    choose: ['Chọn mốc 3, 4 hoặc 5 để đi tiếp.', 'Chọn mốc 1 hoặc 2 để quay lại.'],
    retreat: ['Bạn vẫn có thể về mốc 1.', 'Bạn vẫn có thể tới mốc 5.'],
    failed: ['Chưa mở được chặng 2.', 'Chưa mở lại được chặng 1.'],
    again: ['Lần thử này chưa mở được chặng 2.', 'Lần thử này chưa mở được chặng 1.'],
    retry: ['Thử lại chặng 2', 'Thử lại chặng 1'],
    warning: ['Một chi tiết chưa tải được.', 'Bạn có thể tiếp tục xem cảnh.'],
    restoring: 'Đang mở lại mẫu ban đầu', still: 'Góc nhìn hiện tại được giữ nguyên.',
    paused: 'Tiếp tục chuyển động để chọn mốc.',
  },
  en: {
    changing: 'Changing the detail level.', section: 'Section', waiting: 'A moment before the journey continues',
    preparing: 'Almost ready. Please wait a little longer.',
    slow: 'Loading is taking longer than expected.',
    queue: 'Waiting for the transfer.', transfer: 'Receiving scene data.', verify: 'Checking the file.',
    decode: 'Decoding the model.', compile: 'Preparing materials.', draw: 'Drawing the first frame.',
    bytes: 'Based on bytes received.', items: 'Based on items loaded.',
    fetched: ['Section 2 data received', 'Section 1 data received'],
    fetching: ['Loading section 2 ahead', 'Reloading section 1'],
    progress: ['Section 2 progress', 'Section 1 progress'],
    available: ['Section 2 is ready.', 'You can return to section 1.'],
    choose: ['Choose stop 3, 4 or 5 to continue.', 'Choose stop 1 or 2 to go back.'],
    retreat: ['You can still return to stop 1.', 'You can still move to stop 5.'],
    failed: ['Section 2 couldn’t open.', 'Section 1 couldn’t reopen.'],
    again: ['This attempt couldn’t open section 2.', 'This attempt couldn’t open section 1.'],
    retry: ['Retry section 2', 'Retry section 1'],
    warning: ['One detail couldn’t load.', 'You can keep exploring the scene.'],
    restoring: 'Reopening the original study', still: 'Your current view stays in place.',
    paused: 'Resume motion to choose a stop.',
  },
} as const

type CommandProps = ComponentPropsWithoutRef<'button'> & {
  children: ReactNode
  state: Pick<RuntimeSnapshot, 'cameraProgress' | 'journey'>
  destination: number
}

// A click can arrive long after its pointer or Space key went down. Do not
// reinterpret a press made at the closed boundary as a fresh command.
export function JourneyCommand({ state, destination, onClick, ...props }: CommandProps) {
  const held = useRef(false)
  const route = state.journey
  if (!route) return <Button {...props} onClick={onClick} />

  const barred = route.blocked && (route.status === 'waiting' || route.status === 'error') &&
    Math.sign(destination - state.cameraProgress) === route.direction
  return <Button {...props}
    aria-disabled={barred || props['aria-disabled']}
    aria-describedby={barred ? 'journey-detail' : props['aria-describedby']}
    onClickCapture={event => {
      // Button suppresses the bubbling action while aria-disabled. Release a
      // press that actually ended here, not one still down when loading ends.
      if (barred) held.current = false
      props.onClickCapture?.(event)
    }}
    onPointerDown={() => { held.current = barred }}
    onPointerCancel={() => { held.current = false }}
    onKeyDown={event => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      if (event.repeat) event.preventDefault()
      else held.current = barred
    }}
    onClick={event => {
      const stale = held.current
      held.current = false
      if (!stale && !barred) onClick?.(event)
    }} />
}

function RouteMark({ returning }: { returning: boolean }) {
  return <svg className="routeMark" aria-hidden="true" focusable="false" width="60" height="28"
    viewBox="0 0 60 28" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round">
    <g transform={returning ? 'translate(60 0) scale(-1 1)' : undefined}>
      <path d="M1 20q8-5 14-3c7 2 11-6 15-14l4 6 3 1 4 7 7 2 10-2M4 24q8-4 16-2t15-2q7-2 12 3M30 4l-2 9 3 2-4 3" />
      <circle cx="47" cy="7" r="3" />
    </g>
  </svg>
}

type StatusProps = {
  journey: JourneyState
  locale: keyof typeof messages
  paused: boolean
  locked: boolean
  changing?: boolean
  canRetry: boolean
  onRetry: () => void
}

export function JourneyStatus({ journey, locale, paused, locked, changing = false, canRetry, onRetry }: StatusProps) {
  const t = messages[locale]
  const panel = useRef<HTMLDivElement>(null)
  const { direction, status, busy } = journey
  const loading = changing ? null : journey.loading
  const way = direction === 1 ? 0 : 1
  const waiting = status === 'waiting'
  const failed = status === 'error' && !busy
  const pending = busy || waiting || status === 'prefetching'
  // At the far end the bytes can be parked indefinitely. No GPU work is
  // scheduled until the visitor approaches. Never ask them to wait there.
  const received = loading?.percent === 100 && status === 'prefetching' && !busy &&
    loading.phase !== 'decoding' && loading.phase !== 'preparing'
  const failure = journey.retryFailed ? t.again[way] : t.failed[way]
  const title = changing ? t.changing : busy ? t.restoring : waiting ? t.waiting : failed ? failure :
    received ? t.fetched[way] : pending ? t.fetching[way] : t.available[way]
  const guide = paused ? t.paused : locked || busy ? t.still :
    journey.blocked && (failed || waiting) ? t.retreat[way] : failed || (pending && !received) ? null : t.choose[way]

  return <div className="journeyStatus" data-testid="journey-status" data-state={status}
    data-section={journey.section} data-busy={busy} data-changing={changing} role="group"
    aria-labelledby="journey-section" aria-describedby="journey-detail" ref={panel} tabIndex={-1}>
    <p id="journey-section"><RouteMark returning={direction < 0} />
      <span>{t.section} <span className="sectionCount">{journey.section === 'lab' ? 1 : 2} / 2</span></span>
    </p>
    <div id="journey-detail">
      <p className="journeyMessage">{title}{pending && loading &&
        <span> — <strong id="journey-percent" data-testid="journey-percent">{loading.percent}%</strong></span>}</p>
      {pending && loading && <>
        <progress id="journey-progress" value={loading.percent} max={100}
          aria-label={t.progress[way]} aria-describedby="journey-basis" />
        <span className="loadingAccessible" id="journey-basis">{t[loading.basis]}</span>
        {loading.percent === 100 && !received && <p className="studyNote">{t.preparing}</p>}
        {loading.slow && <p className="studyNote">{t.slow} {t[loading.step ?? 'queue']}</p>}
      </>}
      {guide && <p className="studyNote">{guide}</p>}
      {journey.warningIds.length > 0 && <p className="studyNote detailWarning" data-testid="detail-warning">
        <strong>{t.warning[0]}</strong> {t.warning[1]}
      </p>}
    </div>
    {failed && !changing && <Button variant="primary" icon="retry" data-action="retry-journey" aria-disabled={!canRetry}
      aria-describedby="journey-detail" onClick={event => {
        if (!canRetry) return
        if (document.activeElement === event.currentTarget && panel.current) {
          panel.current.focus({ preventScroll: true })
          const heading = panel.current.querySelector('#journey-section')!
          const box = heading.getBoundingClientRect()
          if (box.top < 12 || box.bottom > innerHeight - 12) {
            heading.scrollIntoView({ block: 'nearest', behavior: 'instant' })
          }
        }
        onRetry()
      }}>{t.retry[way]}</Button>}
  </div>
}
