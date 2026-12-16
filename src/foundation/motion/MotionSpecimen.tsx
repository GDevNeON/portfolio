import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '../ui/Button'
import { ChoiceGroup } from '../ui/ChoiceGroup'
import { ReadingFrame, type ReadingFrameProps } from '../ui/ReadingFrame'
import { foundationCopy, type FoundationLocale } from '../ui/copy'
import { useMotionPolicy } from './useMotionPolicy'
import type { MotionPolicy, Rhythm } from './reveal'

const text = {
  vi: {
    open: 'So nhịp chuyển động', close: 'Đóng mẫu chuyển động',
    words: ['Bên vách núi, ', 'ánh sáng', ' đổi nhẹ khi người lữ hành bước tới.'],
    replay: 'Xem lại', skip: 'Bỏ qua', options: 'Tùy chọn',
    speed: 'Thời gian vẽ', font: 'Kiểu chữ', frame: 'Khung đọc',
    plain: 'Lời dẫn', book: 'Sách', panel: 'Bảng',
    paused: 'Đang tạm dừng. Chọn Tiếp tục để xem chuyển động.',
    reduced: 'Giảm chuyển động: giữ nhịp đã chọn, không tự phát.',
    settled: 'Chọn nhịp rồi nhấn Xem lại.',
    running: 'Bỏ qua để nét vẽ hoàn thành ngay.',
  },
  en: {
    open: 'Compare motion timing', close: 'Close motion sample',
    words: ['By the cliff, the ', 'light', ' shifts as the traveler approaches.'],
    replay: 'Replay', skip: 'Skip', options: 'Settings',
    speed: 'Drawing time', font: 'Typeface', frame: 'Reading frame',
    plain: 'Plain', book: 'Book', panel: 'Panel',
    paused: 'Motion is paused. Choose Resume to continue.',
    reduced: 'Reduced motion: your timing is kept without autoplay.',
    settled: 'Choose a timing, then press Replay.',
    running: 'Skip to finish drawing the line now.',
  },
} as const

type Props = {
  state: MotionPolicy
  locale: FoundationLocale
  menuOpen: boolean
  onRead: () => void
  onClose: () => void
  onPause: () => void
  onSettings: (opener: HTMLButtonElement) => void
}

type Frame = ReadingFrameProps['variant']
type Font = 'spectral' | 'crimson'
const tempos = [['200', '200 ms'], ['320', '320 ms'], ['480', '480 ms']] as const
type Tempo = typeof tempos[number][0]

// Reveal only enough of the sample for this explicit action. Keep the focused
// button and its two margin marks in the viewport, even with enlarged text.
function makeRoom(control: HTMLElement, sample: HTMLElement) {
  if (control !== document.activeElement) return
  const c = control.getBoundingClientRect()
  const s = sample.getBoundingClientRect()
  const inset = 16
  const first = Math.min(c.top, s.top)
  const last = Math.max(c.bottom, s.bottom)
  const together = last - first <= innerHeight - 2 * inset
  const top = together ? first : c.top
  const bottom = together ? last : c.bottom
  const delta = top < inset ? top - inset : Math.max(0, bottom + inset - innerHeight)
  if (delta) window.scrollBy({ top: delta, behavior: 'instant' })
}

export function MotionSpecimen({ state, locale, menuOpen, onRead, onClose, onPause, onSettings }: Props) {
  const summary = useRef<HTMLElement>(null)
  const sample = useRef<HTMLDivElement>(null)
  const correction = useRef<number | null>(null)
  const { scope, phase, run, play, finish } = useMotionPolicy(state)
  const [tempo, setTempo] = useState<Tempo>('320')
  const [font, setFont] = useState<Font>('spectral')
  const [frame, setFrame] = useState<Frame>('plain')
  const t = text[locale]
  const labels = foundationCopy[locale]
  const hint = state.reducedMotion ? t.reduced : state.paused ? t.paused :
    phase === 'running' ? t.running : t.settled

  // Scrolling past a reveal finishes it. Returning by scrolling is not an
  // invitation to start again. Hiding the entire tab is handled by the clock.
  useEffect(() => {
    const composition = sample.current?.firstElementChild
    if (phase !== 'running' || !composition || typeof IntersectionObserver !== 'function') return
    let active = true
    const watcher = new IntersectionObserver(entries => {
      const entry = entries.at(-1)
      if (active && entry && !entry.isIntersecting && !document.hidden) finish()
    })
    watcher.observe(composition)
    return () => {
      active = false
      watcher.disconnect()
    }
  }, [phase, run, finish])

  useEffect(() => () => {
    if (correction.current !== null) cancelAnimationFrame(correction.current)
  }, [])

  function start(control: HTMLElement) {
    if (sample.current) makeRoom(control, sample.current)
    play(Number(tempo) as Rhythm)
  }

  function close() {
    const opener = summary.current
    const details = opener?.closest('details')
    if (!details || !opener) return
    finish()
    details.open = false
    opener.focus({ preventScroll: true })
    makeRoom(opener, opener)
  }

  function escape(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key !== 'Escape' || menuOpen || event.defaultPrevented || !event.currentTarget.open) return
    event.preventDefault()
    close()
  }

  return <details id="motion-specimen" className="motionSpecimen" lang={locale} onKeyDown={escape}
    onToggle={event => {
      const opener = summary.current
      if (event.currentTarget.open && opener) {
        onRead()
        start(opener)
      } else {
        finish()
        onClose()
      }
      if (correction.current !== null) cancelAnimationFrame(correction.current)
      correction.current = requestAnimationFrame(() => {
        correction.current = null
        if (opener && opener === document.activeElement) makeRoom(opener, opener)
      })
    }}>
    <summary ref={summary}>{t.open}
      <span aria-hidden="true" className="panelEdge" data-testid="motion-panel-edge" />
    </summary>
    <div ref={scope} className="motionBody" data-testid="motion-specimen" data-state={phase}
      data-run={run} data-duration={tempo} data-font-choice={font} data-frame={frame}
      onFocusCapture={onRead} onPointerDownCapture={onRead} onWheelCapture={onRead}>
      <div ref={sample} className="motionSample">
        <ReadingFrame variant={frame} className="motionComposition" data-testid="motion-composition">
          <p className="motionText" data-testid="motion-text">{t.words[0]}<span
            className="motionKeyword" data-testid="motion-keyword" data-motion-word="">{t.words[1]}<svg
              aria-hidden="true" focusable="false" viewBox="0 0 180 16" preserveAspectRatio="none">
              <path data-testid="motion-path" data-motion-stroke="" pathLength="1" strokeDasharray="1"
                d="M2 11C54 -3 119 21 178 4" fill="none" stroke="currentColor"
                strokeLinecap="round" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
            </svg></span>{t.words[2]}</p>
        </ReadingFrame>
        <div className="motionActions">
          <Button variant="primary" icon="play" data-action="replay-motion"
            aria-disabled={state.reducedMotion || state.paused} aria-describedby="motion-hint"
            onKeyDown={event => { if (event.repeat && event.key === 'Enter') event.preventDefault() }}
            onClick={event => start(event.currentTarget)}>{t.replay}</Button>
          <Button data-action="skip-motion" aria-disabled={phase !== 'running'}
            aria-describedby="motion-hint" onClick={finish}>{t.skip}</Button>
        </div>
        <p id="motion-hint" className="studyNote">{tempo} ms · {hint}</p>
      </div>
      <div className="motionChoices">
        <ChoiceGroup<Tempo> name="motion-duration" title={t.speed} value={tempo} options={tempos}
          onSelect={next => { finish(); setTempo(next) }} />
        <ChoiceGroup<Font> name="motion-font" title={t.font} value={font}
          options={[['spectral', 'Spectral'], ['crimson', 'Crimson Text']]}
          onSelect={next => { finish(); setFont(next) }} />
        <ChoiceGroup<Frame> name="motion-frame" title={t.frame} value={frame}
          options={[['plain', t.plain], ['book', t.book], ['panel', t.panel]]}
          onSelect={next => { finish(); setFrame(next) }} />
      </div>
      <div className="motionActions motionFooter">
        <Button data-action="motion-pause" icon={state.paused ? 'play' : 'pause'} aria-pressed={state.paused}
          aria-label={state.paused ? labels.resumeMotion : labels.pauseMotion} onClick={onPause}>
          {state.paused ? labels.resume : labels.pause}
        </Button>
        <Button data-action="motion-settings" icon="settings" aria-haspopup="dialog" aria-controls="study-settings"
          onClick={event => onSettings(event.currentTarget)}>{t.options}</Button>
        <Button data-action="close-motion" icon="up" onClick={close}>{t.close}</Button>
      </div>
    </div>
  </details>
}
