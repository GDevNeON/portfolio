import type { NavigationInput } from './navigation'

type Actions = {
  enabled: () => boolean
  reduced: () => boolean
  /** False at the end of the path: let the browser scroll the page. */
  move: (input: NavigationInput) => boolean
  cancel: () => void
}

type Drag = {
  kind: 'touch' | 'pointer'
  id: number
  x: number
  y: number
  vertical: boolean
  stepped: boolean
}

const maxPixels = 160
const dragThreshold = 6
const wheelGap = 180

function modified(event: MouseEvent | KeyboardEvent | TouchEvent) {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
}

/** No timers or queued travel. The runtime owns visibility, holds and the animation loop. */
export function bindViewportInput(host: HTMLElement, actions: Actions) {
  const doc = host.ownerDocument
  const win = doc.defaultView
  const cleanup: (() => void)[] = []
  let drag: Drag | null = null
  let wheel: { sign: number; time: number } | null = null
  let heldKey = ''
  let interruptedKey = ''
  let barrierEpoch = 0
  let latestWheel: { sign: number; time: number } | null = null
  let wheelTail: { sign: number; time: number } | null = null
  let engaged = false
  let blurred = false

  function surface(target: EventTarget | null) {
    return target === host || (!!win && target instanceof win.HTMLCanvasElement && target.parentElement === host)
  }

  function available(event: MouseEvent | KeyboardEvent | TouchEvent) {
    const focus = doc.activeElement
    return !event.defaultPrevented && !modified(event) && surface(event.target) &&
      (!focus || focus === doc.body || focus === doc.documentElement || surface(focus)) &&
      !blurred && !doc.hidden && actions.enabled()
  }

  function releaseDrag() {
    const prior = drag
    drag = null
    if (prior?.kind === 'pointer' && host.hasPointerCapture?.(prior.id)) host.releasePointerCapture(prior.id)
  }

  // Called by the controller on pause, visibility, mode and loading changes. Never re-enter it.
  function reset() {
    engaged = false
    heldKey = ''
    wheel = null
    releaseDrag()
  }

  // A gate can close synchronously inside send(), or during a later rAF.
  // Invalidate this gesture without feeding a cancel callback into the owner.
  function barrier(direction: -1 | 1) {
    barrierEpoch++
    if (heldKey) interruptedKey = heldKey
    if (latestWheel?.sign === direction) wheelTail = { ...latestWheel }
    reset()
  }

  function clearBarrier() {
    interruptedKey = ''
    latestWheel = wheelTail = null
    reset()
  }

  function interrupt() {
    const moving = engaged
    reset()
    if (moving) actions.cancel()
  }

  function send(event: Event, delta: number, reduced: boolean) {
    if (!Number.isFinite(delta) || delta === 0) return false
    const epoch = barrierEpoch
    const accepted = actions.move(reduced
      ? { step: delta > 0 ? 1 : -1 }
      : { delta: Math.max(-maxPixels, Math.min(maxPixels, delta)) })
    if (accepted) {
      event.preventDefault()
      if (epoch !== barrierEpoch) return false
      engaged = true
    }
    return accepted
  }

  function onWheel(event: WheelEvent) {
    if (!event.cancelable || !available(event)) return interrupt()
    const { deltaMode, deltaY, deltaX, timeStamp } = event
    if (!Number.isFinite(deltaY) || !Number.isFinite(deltaX) || Math.abs(deltaX) >= Math.abs(deltaY)) return
    const reduced = actions.reduced()
    const sign = Math.sign(deltaY)
    latestWheel = { sign, time: timeStamp }
    if (wheelTail?.sign === sign && timeStamp >= wheelTail.time && timeStamp - wheelTail.time < wheelGap) {
      wheelTail.time = timeStamp
      event.preventDefault()
      return
    }
    wheelTail = null
    // One stable viewpoint per trackpad burst. Direction changes are immediate.
    if (reduced && wheel?.sign === sign && timeStamp >= wheel.time && timeStamp - wheel.time < wheelGap) {
      wheel.time = timeStamp
      event.preventDefault()
      return
    }
    const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? host.clientHeight || maxPixels : 1
    const pixels = sign * Math.min(maxPixels, Math.abs(deltaY) * unit)
    const taken = send(event, pixels, reduced)
    wheel = reduced && taken ? { sign, time: timeStamp } : null
  }

  function onKey(event: KeyboardEvent) {
    if (!event.cancelable || event.isComposing || !surface(doc.activeElement) || !available(event)) return interrupt()
    const { key, repeat } = event
    const sign = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : key === 'ArrowDown' || key === 'ArrowRight' ? 1 : 0
    if (repeat && key === interruptedKey) { event.preventDefault(); return }
    if (!repeat && key === interruptedKey) interruptedKey = ''
    if (!sign || (repeat && key !== heldKey)) return interrupt()
    const reduced = actions.reduced()
    if (repeat && reduced) {
      event.preventDefault()
      return
    }
    heldKey = key
    if (!send(event, sign * maxPixels, reduced)) heldKey = ''
  }

  function begin(kind: Drag['kind'], id: number, x: number, y: number) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return interrupt()
    drag = { kind, id, x, y, vertical: false, stepped: false }
  }

  function swipe(event: TouchEvent | PointerEvent, x: number, y: number) {
    if (!drag) return
    if (!event.cancelable || !available(event) || !Number.isFinite(x) || !Number.isFinite(y)) return interrupt()
    const delta = drag.y - y
    if (!drag.vertical) {
      const horizontal = Math.abs(x - drag.x)
      if (Math.max(horizontal, Math.abs(delta)) < dragThreshold) return
      if (horizontal >= Math.abs(delta)) return interrupt()
      drag.vertical = true
    }
    drag.y = y
    if (drag.stepped) {
      event.preventDefault()
      return
    }
    if (!delta) return
    const reduced = actions.reduced()
    if (send(event, delta, reduced) && reduced && drag) drag.stepped = true
  }

  function listen<K extends keyof HTMLElementEventMap>(
    key: K, handle: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions,
  ) {
    host.addEventListener(key, handle, options)
    cleanup.push(() => host.removeEventListener(key, handle, options))
  }

  listen('wheel', onWheel, { passive: false })
  listen('keydown', onKey)
  listen('keyup', event => {
    if (event.key === heldKey) heldKey = ''
    if (event.key === interruptedKey) interruptedKey = ''
  })

  // Touch Events arbitrate with native scrolling on the first move, leaving pinch zoom intact.
  // Ignore the matching touch PointerEvents so a single swipe cannot move the camera twice.
  listen('touchstart', event => {
    if (event.touches.length !== 1 || drag || !available(event)) return interrupt()
    const point = event.touches[0]
    begin('touch', point.identifier, point.clientX, point.clientY)
  }, { passive: true })
  listen('touchmove', event => {
    if (drag?.kind !== 'touch') return
    const point = event.touches[0]
    if (event.touches.length !== 1 || point.identifier !== drag.id) return interrupt()
    swipe(event, point.clientX, point.clientY)
  }, { passive: false })
  listen('touchend', () => { if (drag?.kind === 'touch') releaseDrag() })
  listen('touchcancel', () => { if (drag?.kind === 'touch') interrupt() })

  listen('pointerdown', event => {
    if (event.pointerType === 'touch' || !event.isPrimary || event.button !== 0) return
    if (drag || !available(event)) return interrupt()
    begin('pointer', event.pointerId, event.clientX, event.clientY)
    if (drag && host.setPointerCapture) {
      // The pointer can end before capture if the browser takes over a native gesture.
      try { host.setPointerCapture(event.pointerId) } catch { releaseDrag() }
    }
  })
  listen('pointermove', event => {
    if (drag?.kind !== 'pointer' || drag.id !== event.pointerId) return
    if (event.buttons !== 1) return interrupt()
    swipe(event, event.clientX, event.clientY)
  })
  listen('pointerup', event => {
    if (drag?.kind === 'pointer' && drag.id === event.pointerId) releaseDrag()
  })
  function pointerAborted(event: PointerEvent) {
    if (drag?.kind === 'pointer' && drag.id === event.pointerId) interrupt()
  }
  listen('pointercancel', pointerAborted)
  listen('lostpointercapture', pointerAborted)
  listen('pointerleave', event => {
    if (!host.hasPointerCapture?.(event.pointerId)) pointerAborted(event)
  })

  // Cancellation only. Hovered wheel travel can start with no focus on the viewport.
  listen('focusout', event => { if (!surface(event.relatedTarget)) interrupt() })
  function focusChanged(event: FocusEvent) {
    if (!surface(event.target)) interrupt()
  }
  doc.addEventListener('focusin', focusChanged, true)
  cleanup.push(() => doc.removeEventListener('focusin', focusChanged, true))
  if (win) {
    const blur = () => { blurred = true; interrupt() }
    const focus = () => { blurred = false }
    win.addEventListener('blur', blur)
    win.addEventListener('focus', focus)
    cleanup.push(() => win.removeEventListener('blur', blur), () => win.removeEventListener('focus', focus))
  }

  return {
    get listenerCount() { return cleanup.length },
    reset, barrier, clearBarrier,
    dispose() {
      clearBarrier()
      for (const remove of cleanup.splice(0)) remove()
    },
  }
}
