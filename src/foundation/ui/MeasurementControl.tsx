import { useRef, useState, type MouseEvent } from 'react'
import { isMeasurementView } from '../diagnostics/metrics'
import type { RuntimeController } from '../runtime/RuntimeController'
import { Button } from './Button'
import type { FoundationLocale } from './copy'

const words = {
  vi: {
    title: 'Đo hiệu năng',
    note: 'Chọn góc đầu của toàn cảnh, giữ ánh sáng và khoảng cách mặc định. Sau 3 giây khởi động, góc nhìn di chuyển trong 20 giây rồi đứng yên 20 giây.',
    start: 'Đo khung hình', snapshot: 'Ghi thông số',
    running: 'Đang đo. Giữ cảnh trong màn hình, không cuộn hoặc đổi thẻ.',
    complete: 'Đã đo xong cả hai lượt.',
    captured: 'Đã ghi thông số của góc hiện tại.',
    unavailable: 'Chưa ghi được thông số. Chờ mẫu vật liệu tải xong rồi thử lại.',
    error: 'Chưa đo đủ hai lượt. Trở về góc đầu, kiểm tra chuyển động và thử lại.',
  },
  en: {
    title: 'Measure performance',
    note: 'Choose the first view of the whole study with its default lighting and distance. After a 3-second warm-up, the camera moves for 20 seconds and then holds still for 20 seconds.',
    start: 'Measure frames', snapshot: 'Record settings',
    running: 'Measuring. Keep the scene in view without scrolling or changing tabs.',
    complete: 'Both measurements are complete.',
    captured: 'Settings recorded for the current view.',
    unavailable: 'Settings unavailable. Wait for the material study to load and try again.',
    error: 'Measurement interrupted. Return to the first view, check motion and try again.',
  },
}

type Output = { state: 'idle' | 'running' | 'complete' | 'error'; json: string }
const idle: Output = { state: 'idle', json: '' }
const unavailable: Output = {
  state: 'error', json: JSON.stringify({ version: 1, status: 'error', reason: 'measurement-unavailable' }),
}
type Notice = 'running' | 'complete' | 'captured' | 'unavailable' | 'error'
type Props = {
  runtime: Pick<RuntimeController, 'collectFrameMetrics' | 'measurementSnapshot'>
  locale: FoundationLocale
}

/** Explicit actions in the local production study. The result is inert text,
 * not a callable bridge. No state update is made for an individual frame. */
export function MeasurementControl({ runtime, locale }: Props) {
  const busy = useRef(false)
  const [result, setResult] = useState<Output>(idle)
  const [snapshot, setSnapshot] = useState<Output>(idle)
  const [notice, setNotice] = useState<Notice | null>(null)
  if (!isMeasurementView()) return null
  const t = words[locale]
  const running = result.state === 'running'

  function capture() {
    if (busy.current) return
    try {
      const json = JSON.stringify(runtime.measurementSnapshot())
      setSnapshot({ state: 'complete', json })
      setNotice('captured')
    } catch {
      setSnapshot(unavailable)
      setNotice('unavailable')
    }
  }

  async function start(event: MouseEvent<HTMLButtonElement>) {
    if (busy.current) return
    busy.current = true
    setResult({ state: 'running', json: '' })
    setNotice('running')
    try {
      const view = event.currentTarget.ownerDocument.getElementById('study-view')
      if (!view) throw new Error('missing-viewport')
      view.focus({ preventScroll: true })
      view.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      const receipt = await runtime.collectFrameMetrics()
      setResult({ state: receipt.status, json: JSON.stringify(receipt) })
      setNotice(receipt.status)
    } catch {
      setResult(unavailable)
      setNotice('error')
    } finally { busy.current = false }
  }

  return <section aria-labelledby="measure-title" style={{ maxWidth: '62ch', minWidth: 0 }}>
    <h2 id="measure-title" style={locale === 'en' ? {
      fontSize: 'clamp(1.4375rem, calc(100vw - 300px), var(--type-heading))',
      overflowWrap: 'normal', wordBreak: 'normal', hyphens: 'none',
    } : undefined}>{t.title}</h2>
    <p id="measure-note">{t.note}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
      <Button data-action="measure-snapshot" onClick={capture} disabled={running}
        aria-describedby="measure-status">{t.snapshot}</Button>
      <Button data-action="measure-active" onClick={start} disabled={running}
        aria-describedby="measure-note measure-status">{t.start}</Button>
    </div>
    <p id="measure-status" role="status" aria-atomic="true">{notice && t[notice]}</p>
    <pre hidden data-testid="measurement-snapshot" data-state={snapshot.state}>{snapshot.json}</pre>
    <pre hidden data-testid="measurement-result" data-state={result.state}>{result.json}</pre>
  </section>
}
