import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type SyntheticEvent } from 'react'
import type { NormalizedRect } from './types'
import { reviewCopy, type ReviewLocale } from './reviewCopy'
import { atLimit, fullRegion, panRegion, regionKey, zoomRegion } from './reviewState'

export type ReviewPicture = { src: string | null; label: string; alt: string; aspect: number; lang?: ReviewLocale }
type Props = {
  source: ReviewPicture
  comparison: ReviewPicture
  region: NormalizedRect
  onChange: (region: NormalizedRect) => void
  locale?: ReviewLocale
  testId?: string
  sourceOnly?: boolean
  onVisibleChange?: (available: boolean) => void
}
type Drag = { pointerId: number; x: number; y: number; region: NormalizedRect; width: number; height: number }
type Load = 'loading' | 'missing' | 'error' | number
const percent = (value: number) => Math.round(value * 1000) / 10 + '%'

// An image may fire load before an async decode has made pixels available.
// A detached image must not unlock a different view or a later retry of the same URL.
function usePicture({ src, aspect }: ReviewPicture) {
  const [image, setImage] = useState<{ src: string | null; load: Load }>({ src, load: 'loading' })
  if (src !== image.src) setImage({ src, load: 'loading' })
  const load: Load = !src ? 'missing' : src === image.src ? image.load : 'loading'
  const onError = () => setImage({ src, load: 'error' })
  function onLoad(event: SyntheticEvent<HTMLImageElement>) {
    const node = event.currentTarget
    function finish() {
      if (!node.isConnected) return
      const { naturalWidth, naturalHeight } = node
      const natural = naturalWidth && naturalHeight ? naturalWidth / naturalHeight : aspect
      setImage({ src, load: natural })
    }
    if (typeof node.decode === 'function') {
      void node.decode().then(finish, () => { if (node.isConnected) onError() })
    } else finish()
  }
  return { load, onLoad, onError }
}

export function ComparePair({
  source, comparison, region, onChange, locale = 'vi', testId = 'compare-pair', sourceOnly = false, onVisibleChange,
}: Props) {
  const t = reviewCopy[locale]
  const hintId = useId()
  const drag = useRef<Drag | null>(null)
  const original = usePicture(source)
  const partner = usePicture(comparison)
  const first = original.load, second = partner.load
  const available = typeof first === 'number' || typeof second === 'number'
  useEffect(() => { onVisibleChange?.(available) }, [available, onVisibleChange])
  const lab = testId === 'lab-pair'
  const label = (text: string) => lab ? text + ' · ' + t.lab : text
  const ready = typeof first === 'number' && typeof second === 'number'
  const failed = first === 'error' || second === 'error'
  const missing = first === 'missing' || second === 'missing'
  // Keep the surviving image at the exact crop which the draft can attach.
  // A missing partner disables paired motion; it never changes coordinates.
  const frame = region
  const movable = ready && (frame.width < 1 || frame.height < 1)
  const ratio = (picture: ReviewPicture, load: Load) =>
    (typeof load === 'number' ? load : picture.aspect) * frame.width / frame.height
  const a = ratio(source, first), b = ratio(comparison, second)
  const directions = {
    ArrowLeft: [-1, 0, t.left], ArrowRight: [1, 0, t.right],
    ArrowUp: [0, -1, t.up], ArrowDown: [0, 1, t.down],
  } as const

  function move(key: keyof typeof directions) {
    const [dx, dy] = directions[key]
    onChange(panRegion(region, region.width * dx / 5, region.height * dy / 5))
  }

  function keydown(event: KeyboardEvent<HTMLDivElement>) {
    if (!ready || event.ctrlKey || event.metaKey || event.altKey || event.target !== event.currentTarget) return
    if (event.key === '+' || event.key === '=') onChange(zoomRegion(region, 2))
    else if (event.key === '-' || event.key === '_') onChange(zoomRegion(region, 0.5))
    else if (event.key === '0' || event.key === 'Home') onChange(fullRegion)
    else if (movable && Object.hasOwn(directions, event.key)) move(event.key as keyof typeof directions)
    else return
    event.preventDefault()
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!movable || !event.isPrimary || event.button !== 0) return
    const bounds = event.currentTarget.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, region, width: bounds.width, height: bounds.height }
  }

  function pan(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!movable || !start || start.pointerId !== event.pointerId) return
    onChange(panRegion(start.region,
      (start.x - event.clientX) * start.region.width / start.width,
      (start.y - event.clientY) * start.region.height / start.height))
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null
  }

  function pane(picture: ReviewPicture, role: 'source' | 'comparison', load: Load, aspect: number) {
    const { src } = picture
    const image = role === 'source' ? original : partner
    const absent = sourceOnly && role === 'comparison' ? t.solo : t.absent
    // The crop window itself has the image's intrinsic ratio times w/h.
    // There is no object-fit margin in either image's coordinate system.
    const crop = {
      width: 100 / frame.width + '%', height: 100 / frame.height + '%',
      left: -100 * frame.x / frame.width + '%', top: -100 * frame.y / frame.height + '%',
    }
    return <figure className="reviewFigure">
      <figcaption>{picture.label}</figcaption>
      <div className="reviewWindow" data-pane={role} data-region={regionKey(frame)}
        data-load={typeof load === 'number' ? 'ready' : load} data-movable={movable}
        style={{ aspectRatio: String(aspect), '--pane-ratio': aspect } as CSSProperties}
        onPointerDown={begin} onPointerMove={pan} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
        {src && load !== 'error' && <img key={src} src={src} draggable={false} style={crop} alt={picture.alt} lang={picture.lang}
          loading="lazy" decoding="async" onLoad={image.onLoad} onError={image.onError} />}
        {typeof load !== 'number' && <span>{load === 'loading' ? t.loading : load === 'missing' ? absent : t.failed}</span>}
      </div>
    </figure>
  }

  return <div className="comparePair" role="group" tabIndex={0} aria-label={lab ? t.lab : sourceOnly ? t.sourceOnly : t.pair}
    aria-describedby={hintId} onKeyDown={keydown} data-testid={testId}
    data-region={regionKey(frame)} data-ready={ready}>
    <div className="reviewPhotos" style={{ '--split': `minmax(0, ${a}fr) minmax(0, ${b}fr)`, '--pair-ratio': a + b } as CSSProperties}>
      {pane(source, 'source', first, a)}
      {pane(comparison, 'comparison', second, b)}
    </div>
    <div className="reviewActions pairActions">
      <button type="button" aria-describedby={hintId} data-action="zoom-in" aria-label={label(t.zoomIn)}
        disabled={!ready || atLimit(frame)}
        onClick={() => onChange(zoomRegion(region, 2))}>{t.zoomIn}</button>
      <button type="button" aria-describedby={hintId} data-action="zoom-out" aria-label={label(t.zoomOut)}
        disabled={!movable}
        onClick={() => onChange(zoomRegion(region, 0.5))}>{t.zoomOut}</button>
      <button type="button" aria-describedby={hintId} data-action="reset" aria-label={label(t.reset)}
        disabled={!ready} onClick={() => onChange(fullRegion)}>{t.reset}</button>
      {movable && <div className="reviewActions" role="group" aria-label={label(t.move)}>
        {(Object.keys(directions) as (keyof typeof directions)[]).map(key => (
          <button type="button" key={key} data-action={key} aria-label={label(directions[key][2])}
            onClick={() => move(key)}>{directions[key][2]}</button>
        ))}
      </div>}
    </div>
    <div className="reviewHint" id={hintId} data-testid={testId + '-reason'} role="status">
      {ready ? <>
        <span className="pairKeys">{t.shortcut}</span>
        <span className="pairTouch" aria-hidden="true">{t.touch}</span>
      </> : (failed || missing) ? <>{t.cannotZoom} {!lab && t.back}</> : t.loading}
    </div>
    {available && <div className="reviewHint pairCoordinates">{t.visible}: {percent(frame.x)}, {percent(frame.y)} · {percent(frame.width)} × {percent(frame.height)}. {t.aspect}</div>}
  </div>
}
