import { Component, createRef, type ReactNode, type RefObject } from 'react'
import type { RuntimeSnapshot } from '../runtime/types'
import { LoadingScreen } from './LoadingScreen'

type Props = {
  state: RuntimeSnapshot
  locale: 'vi' | 'en'
  host: RefObject<HTMLDivElement | null>
  reading: RefObject<HTMLDivElement | null>
  onExplore: () => void
  marker?: ReactNode
  children: ReactNode
}

const focusTargets = {
  heading: '#study-heading',
  lab: '.labControls > summary',
  retry: '[data-action="retry-runtime"]',
  detail: '#study-settings[open] #detail-activity',
  map: '#study-menu:not([hidden]) [data-action="menu-map"]',
}

type BeforeChange = { marker: Element; top: number } | keyof typeof focusTargets | null

const unavailable = (s: RuntimeSnapshot) => s.loadPhase === 'error' || s.lifecycle === 'recovering'

type Presentation = { hasPresented: boolean }

// WebGL failures are asynchronous. The controller catches them and owns every retry.
// This boundary keeps the host measurable and snapshots the *DOM* before React
// collapses or restores the stage. No renderer, content tree or copy of a draft here.
export class RuntimeBoundary extends Component<Props, Presentation, BeforeChange> {
  state = { hasPresented: false }
  private stage = createRef<HTMLDivElement>()

  // After the first frame, switching studies must not unmount the open disclosure.
  static getDerivedStateFromProps({ state }: Props, previous: Presentation) {
    return !previous.hasPresented && state.loadPhase === 'ready' ? { hasPresented: true } : null
  }

  getSnapshotBeforeUpdate(previous: Props): BeforeChange {
    const { state, reading } = this.props
    const prev = previous.state
    // Phase/slow copy can reflow at double text size. Byte ticks alone cannot.
    if (prev.lifecycle === state.lifecycle && prev.retryFailed === state.retryFailed &&
        prev.loadPhase === state.loadPhase && prev.loading?.step === state.loading?.step &&
        prev.loading?.slow === state.loading?.slow && (prev.loading?.percent === 100) === (state.loading?.percent === 100)) {
      return null
    }

    const active = document.activeElement
    if (active?.matches('[data-action="retry-runtime"]')) {
      return state.loadPhase === 'ready' ? 'heading' : null
    }
    if (unavailable(state)) {
      if (this.stage.current?.contains(active)) return 'retry'
      // Move only the choice about to become disabled, within its original group.
      if (active?.matches('#study-settings[open] input[name="quality"]')) return 'detail'
      if (active?.matches('#study-menu [data-map-view]')) return 'map'
    } else if (prev.loadPhase === 'ready' && state.loadPhase !== 'ready') {
      if (active?.matches('.labControls select')) return 'lab'
      if (active === this.props.host.current || active?.closest('.studyTravel')) return 'heading'
    }
    if (state.mode !== 'reading' || !reading.current) return null

    const marker = active && reading.current.contains(active) ? active :
      state.readingAnchor && document.getElementById(state.readingAnchor)
    return marker ? { marker, top: marker.getBoundingClientRect().top } : null
  }

  componentDidUpdate(_previous: Props, _previousState: Presentation, before?: BeforeChange) {
    if (!before) return
    if (typeof before === 'string') {
      // Never pull a reader out of a link, dialog or textarea on restoration.
      const study = this.stage.current?.closest('.study')
      const target = study?.querySelector<HTMLElement>(focusTargets[before])
      target?.focus({ preventScroll: true })
      // The dialog's own focus handler scrolls its inner panel, not the page.
      if (before !== 'detail' && target && document.activeElement === target) {
        const box = target.getBoundingClientRect()
        if (box.top < 0 || box.bottom > innerHeight) target.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      }
      return
    }
    if (before.marker.isConnected) {
      const delta = before.marker.getBoundingClientRect().top - before.top
      if (Math.abs(delta) > .5) window.scrollBy({ top: delta, behavior: 'instant' })
    }
  }

  render() {
    const { state, host, children, locale, onExplore } = this.props
    const away = unavailable(state)
    const loading = !away && state.loadPhase !== 'ready'
    const initial = !this.state.hasPresented
    return <div className="runtimeStage" ref={this.stage} inert={away}>
      <div className="runtimeFrame">
        <div className="runtimeHost" ref={host} id="study-view" data-testid="interactive-viewport"
          role="group" tabIndex={away || loading ? -1 : 0} aria-labelledby="study-heading" inert={loading}
          aria-describedby="study-status study-guide" onFocus={onExplore} onPointerDownCapture={onExplore} />
        {this.props.marker}
        {loading && <LoadingScreen state={state} locale={locale} initial={initial} />}
      </div>
      <div hidden={away || (initial && loading)}>{children}</div>
    </div>
  }
}
