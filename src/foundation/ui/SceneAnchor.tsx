import { useLayoutEffect, useRef } from 'react'
import { VIXIE_ANCHOR_ID } from '../runtime/anchors'
import type { RuntimeController } from '../runtime/RuntimeController'
import type { RuntimeSnapshot } from '../runtime/types'
import { Button, ButtonLink } from './Button'
import type { FoundationLocale } from './copy'

// The same cut and wind line appear on the crystal and on its page.
// Only the mark in the scene needs a second, dark stroke behind the light one.
const cut = 'M9 12 14 3l5 9-5 9zM14 3v18M2 16q5-6 12-4t12-4'

export function CrystalMark({ scene = false }: { scene?: boolean }) {
  return <svg className="crystalMark" width="28" height="24" viewBox="0 0 28 24"
    aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {scene && <path d={cut} stroke="#24211d" strokeWidth="4" />}
    <path d={cut} />
  </svg>
}

// Coordinates are CSS pixels relative to the canvas, not to the document.
// Keep the frame loop out of React and the mark out of the input surface.
export function SceneAnchor({ runtime }: { runtime: Pick<RuntimeController, 'subscribeAnchor'> }) {
  const mark = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const element = mark.current!
    return runtime.subscribeAnchor(point => {
      const visible = !!point?.visible
      if (point?.visible) {
        element.style.left = point.x + 'px'
        element.style.top = point.y + 'px'
      }
      element.hidden = !visible
      element.dataset.visible = String(visible)
      element.dataset.occluded = String(!!point?.occluded)
      element.dataset.inFrame = String(!!point?.inFrame)
    })
  }, [runtime])
  return <div className="sceneGuide" aria-hidden="true">
    <span ref={mark} hidden className="sceneCut" data-testid="scene-anchor" data-anchor-id={VIXIE_ANCHOR_ID}>
      <CrystalMark scene />
    </span>
  </div>
}

type SwitchProps = {
  locale: FoundationLocale
  state: Pick<RuntimeSnapshot, 'specimen' | 'loadPhase' | 'journey' | 'hidden' | 'anchorStudy'>
  onToggle: (next: boolean) => void
}

export function AnchorSwitch({ locale, state, onToggle }: SwitchProps) {
  const vi = locale === 'vi'
  const available = state.loadPhase === 'ready' && !state.hidden && state.specimen === 'lab' && !state.journey
  const reason = state.journey
    ? (vi ? 'Kết thúc thử chuyển chặng để xem dấu.' : 'End the journey trial to show the mark.')
    : state.specimen !== 'lab'
      ? (vi ? 'Chọn bản thử vật liệu để xem dấu.' : 'Choose the material study to show the mark.')
      : (vi ? 'Dấu sẽ dùng được khi mẫu sẵn sàng.' : 'The mark is available once the study is ready.')
  const label = state.anchorStudy
    ? (vi ? 'Tắt dấu tinh thể' : 'Hide crystal mark')
    : (vi ? 'Bật dấu tinh thể' : 'Show crystal mark')
  return <div className="anchorTools">
    <Button data-action="toggle-anchor" data-anchor-id={VIXIE_ANCHOR_ID}
      aria-pressed={state.anchorStudy} aria-disabled={!available} disabledReason={reason}
      onClick={() => onToggle(!state.anchorStudy)}>
      <CrystalMark /><span>{label}</span>
    </Button>
    <ButtonLink variant="text" href="#reading-trigger">{vi ? 'Dự án Vixie' : 'Vixie project'}</ButtonLink>
  </div>
}
