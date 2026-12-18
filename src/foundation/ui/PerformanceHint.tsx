import { PureComponent, createRef } from 'react'
import type { RuntimeController } from '../runtime/RuntimeController'
import { Button } from './Button'
import type { FoundationLocale } from './copy'

const messages = {
  vi: {
    message: 'Cảnh đang chạy chậm; đổi mức chi tiết nếu muốn',
    settings: 'Xem mức chi tiết',
    dismiss: 'Bỏ qua gợi ý',
  },
  en: {
    message: 'The scene is running slowly. You can change the detail level.',
    settings: 'View detail settings',
    dismiss: 'Dismiss suggestion',
  },
}

type Props = {
  visible: boolean
  locale: FoundationLocale
  runtime: Pick<RuntimeController, 'dismissSlowHint'>
  onSettings: (opener: HTMLButtonElement) => void
}

type ReadingPoint = { node: HTMLElement; top: number } | 'return' | null

// Use this snapshot only when the strip enters or leaves the document flow.
// The runtime owns qualification and dismissal. No frame listener or second clock.
export class PerformanceHint extends PureComponent<Props, object, ReadingPoint> {
  private strip = createRef<HTMLDivElement>()

  getSnapshotBeforeUpdate(previous: Props): ReadingPoint {
    const strip = this.strip.current
    if (!strip || previous.visible === this.props.visible) return null
    const active = document.activeElement
    if (strip.contains(active)) return 'return'
    if (active?.closest('dialog[open]')) return null

    // A control or reading line below the insertion point can already be in use.
    // Preserve it, not a stale focused element scrolled away by the visitor.
    if (active instanceof HTMLElement && (strip.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING)) {
      const { top, bottom } = active.getBoundingClientRect()
      if (bottom > 0 && top < innerHeight) return { node: active, top }
    }
    const next = strip.nextElementSibling
    if (next instanceof HTMLElement && strip.getBoundingClientRect().bottom <= 0) {
      return { node: next, top: next.getBoundingClientRect().top }
    }
    return null
  }

  componentDidUpdate(_previous: Props, _state: object, point?: ReadingPoint) {
    if (!point || this.strip.current?.closest('[inert], [hidden]')) return
    if (point === 'return') {
      // Never compete with a dialog, a link the user just chose or recovery.
      const next = this.strip.current?.nextElementSibling?.querySelector('summary')
      if (!next || next.closest('[inert], [hidden]') || document.activeElement !== document.body) return
      next.focus({ preventScroll: true })
      const { top, bottom } = next.getBoundingClientRect()
      if (top < 16 || bottom > innerHeight - 16) next.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      return
    }
    if (!point.node.isConnected) return
    const drift = point.node.getBoundingClientRect().top - point.top
    if (Math.abs(drift) > .5) window.scrollBy({ top: drift, behavior: 'instant' })
  }

  render() {
    const { visible, locale, runtime, onSettings } = this.props
    const t = messages[locale]
    return <div className="performanceHint" ref={this.strip} data-testid={visible ? 'performance-hint' : undefined}>
      <p id="performance-message" role="status" aria-atomic="true">{visible && t.message}</p>
      {visible && <div className="performanceActions">
        <Button icon="settings" data-origin="performance" data-testid="performance-detail" data-action="open-detail-settings"
          aria-haspopup="dialog" aria-controls="study-settings" aria-describedby="performance-message"
          onClick={event => onSettings(event.currentTarget)}>
          <span>{t.settings}</span>
        </Button>
        <Button data-action="dismiss-performance-hint" aria-describedby="performance-message"
          onClick={() => runtime.dismissSlowHint()}>{t.dismiss}</Button>
      </div>}
    </div>
  }
}
