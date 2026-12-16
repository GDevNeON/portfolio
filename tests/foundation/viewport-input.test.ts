// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindViewportInput } from '../../src/foundation/runtime/viewportInput'
import type { NavigationInput } from '../../src/foundation/runtime/navigation'

const bindings: ReturnType<typeof bindViewportInput>[] = []
afterEach(() => {
  for (const binding of bindings.splice(0)) binding.dispose()
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

function mount() {
  const host = document.createElement('div')
  const canvas = document.createElement('canvas')
  const outside = document.createElement('input')
  const control = document.createElement('button')
  host.tabIndex = 0
  host.append(canvas, control)
  document.body.append(host, outside)
  const actions = {
    enabled: vi.fn(() => true),
    reduced: vi.fn(() => false),
    move: vi.fn<(input: NavigationInput) => boolean>(() => true),
    cancel: vi.fn(),
  }
  const bind = () => {
    const binding = bindViewportInput(host, actions)
    bindings.push(binding)
    return binding
  }
  return { host, canvas, outside, control, ...actions, bind, binding: bind() }
}

// jsdom does not implement native touch arbitration or pointer capture.
// Dispatch the DOM payload here; browser checks exercise the real scrolling surface.
const base = { bubbles: true, cancelable: true }
function emit(target: EventTarget, event: Event, fields: Record<string, unknown> = {}) {
  for (const [key, value] of Object.entries(fields)) Object.defineProperty(event, key, { value })
  target.dispatchEvent(event)
  return event.defaultPrevented
}
function wheel(target: EventTarget, deltaY: number, extra: WheelEventInit = {}, timeStamp = 0) {
  return emit(target, new WheelEvent('wheel', { ...base, ...extra }), { deltaY, timeStamp })
}
function key(target: EventTarget, name: string, extra: KeyboardEventInit = {}) {
  return emit(target, new KeyboardEvent('keydown', { ...base, key: name, ...extra }))
}
const point = (clientY: number, clientX = 20, identifier = 7) => ({ clientX, clientY, identifier })
function touch(target: EventTarget, type: string, ...touches: ReturnType<typeof point>[]) {
  return emit(target, new Event(type, base), { touches })
}
function pointer(target: EventTarget, type: string, clientY: number, extra: PointerEventInit = {}) {
  const { pointerId = 3, pointerType = 'mouse', isPrimary = true, ...mouse } = extra
  return emit(target, new MouseEvent(type, { ...base, buttons: 1, clientY, ...mouse }),
    { pointerId, pointerType, isPrimary })
}

describe('journey input barriers', () => {
  it('drops the tail of a full-motion burst until a genuine gap or reversal', () => {
    const { binding, canvas, move } = mount()
    wheel(canvas, 60, {}, 10)
    binding.barrier(1)
    for (const at of [24, 140, 260]) expect(wheel(canvas, 60, {}, at)).toBe(true)
    binding.barrier(1) // The async neighbor becomes available mid-burst.
    expect(wheel(canvas, 60, {}, 439)).toBe(true)
    expect(move).toHaveBeenCalledOnce()
    expect(wheel(canvas, 60, {}, 619)).toBe(true)
    binding.barrier(1)
    expect(wheel(canvas, -45, {}, 623)).toBe(true)
    expect(move.mock.calls.flat()).toEqual([{ delta: 60 }, { delta: 60 }, { delta: -45 }])
    binding.barrier(-1)
    binding.clearBarrier()
    expect(wheel(canvas, -40, {}, 625)).toBe(true)
    expect(move).toHaveBeenCalledTimes(4)
  })

  it('does not re-arm a key when the boundary is reached inside the keydown handler', () => {
    const { host, move, binding } = mount()
    host.focus()
    move.mockImplementationOnce(() => { binding.barrier(1); return true })
    expect(key(host, 'ArrowDown')).toBe(true)
    binding.barrier(1)
    for (let n = 0; n < 6; n++) expect(key(host, 'ArrowDown', { repeat: true })).toBe(true)
    expect(move).toHaveBeenCalledOnce()
    expect(key(host, 'ArrowUp')).toBe(true)
    emit(host, new KeyboardEvent('keyup', { ...base, key: 'ArrowDown' }))
    expect(key(host, 'ArrowDown')).toBe(true)
    expect(move.mock.calls.flat()).toEqual([{ delta: 160 }, { delta: -160 }, { delta: 160 }])
  })

  it('requires a new contact after a hold, including a contact begun before ready', () => {
    const { binding, canvas, host, move } = mount()
    const release = vi.fn()
    Object.assign(host, { setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: release })
    pointer(canvas, 'pointerdown', 100)
    pointer(canvas, 'pointermove', 50)
    binding.barrier(1)
    expect(release).toHaveBeenCalledWith(3)
    expect(pointer(canvas, 'pointermove', 20)).toBe(false)
    touch(canvas, 'touchstart', point(100))
    binding.barrier(1)
    expect(touch(canvas, 'touchmove', point(30))).toBe(false)
    touch(canvas, 'touchend')
    touch(canvas, 'touchstart', point(100))
    expect(touch(canvas, 'touchmove', point(40))).toBe(true)
    expect(move.mock.calls.flat()).toEqual([{ delta: 50 }, { delta: 60 }])
  })
})

describe('viewport input', () => {
  it('converts line/page units to signed bounded travel and ignores malformed or horizontal wheels', () => {
    const { host, canvas, move } = mount()
    expect(wheel(canvas, 0.75)).toBe(true)
    expect(wheel(host, -3, { deltaMode: 1 })).toBe(true)
    expect(wheel(canvas, 1, { deltaMode: 2 })).toBe(true)
    expect(wheel(canvas, -Number.MAX_VALUE, { deltaMode: 1 })).toBe(true)
    for (const delta of [0, NaN, Infinity, -Infinity]) expect(wheel(canvas, delta)).toBe(false)
    expect(wheel(canvas, 10, { deltaX: 11 })).toBe(false)
    expect(wheel(canvas, 90, { cancelable: false })).toBe(false)
    expect(move.mock.calls.flat()).toEqual([{ delta: 0.75 }, { delta: -48 }, { delta: 160 }, { delta: -160 }])
  })

  it('keeps zoom, modifiers, controls, reading surfaces and unhandled boundary input native', () => {
    const { host, canvas, control, outside, move } = mount()
    for (const modifier of ['ctrlKey', 'shiftKey', 'altKey', 'metaKey']) {
      expect(wheel(canvas, 100, { [modifier]: true })).toBe(false)
    }
    const reading = document.createElement('article')
    host.append(reading)
    for (const target of [outside, document.body, reading, control]) expect(wheel(target, 50)).toBe(false)
    const event = new WheelEvent('wheel', { ...base, deltaY: 30 })
    event.preventDefault()
    canvas.dispatchEvent(event)
    expect(move).not.toHaveBeenCalled()
    move.mockReturnValue(false)
    host.focus()
    expect(wheel(canvas, -30)).toBe(false)
    expect(key(host, 'ArrowUp')).toBe(false)
    touch(canvas, 'touchstart', point(100))
    expect(touch(canvas, 'touchmove', point(130))).toBe(false)
    expect(move).toHaveBeenCalledTimes(3)
  })

  it('requires focused viewport for arrows and allows browser navigation, shortcuts and IME composition', () => {
    const { host, outside, control, move } = mount()
    expect(key(host, 'ArrowDown')).toBe(false)
    host.focus()
    for (const name of ['Tab', 'Escape', 'Home', 'End', 'PageUp', 'PageDown', ' ', 'Enter', 'x']) {
      expect(key(host, name)).toBe(false)
    }
    for (const flag of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey', 'isComposing']) {
      expect(key(host, 'ArrowRight', { [flag]: true })).toBe(false)
    }
    for (const name of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) expect(key(host, name)).toBe(true)
    expect(key(host, 'ArrowUp', { repeat: true })).toBe(true)
    emit(host, new KeyboardEvent('keyup', { ...base, key: 'ArrowUp' }))
    expect(key(host, 'ArrowUp', { repeat: true })).toBe(false)
    for (const target of [control, outside]) {
      target.focus()
      expect(key(target, 'ArrowRight')).toBe(false)
    }
    expect(move.mock.calls.flat()).toEqual([160, 160, -160, -160, -160].map(delta => ({ delta })))
  })

  it('cancels hover-started travel when a control takes focus; never steals focus or accepts stale repeats', () => {
    const { host, canvas, control, outside, move, cancel } = mount()
    wheel(canvas, 25)
    expect(document.activeElement).toBe(document.body)
    outside.focus()
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(wheel(canvas, 50)).toBe(false)
    expect(document.activeElement).toBe(outside)
    host.focus()
    key(host, 'ArrowRight')
    control.focus()
    expect(cancel).toHaveBeenCalledTimes(2)
    expect(wheel(canvas, 50)).toBe(false)
    host.focus()
    expect(key(host, 'ArrowRight', { repeat: true })).toBe(false)
    expect(move).toHaveBeenCalledTimes(2)
  })

  it('clears drag and keyboard state at runtime barriers without re-entering cancel', () => {
    const { host, canvas, binding, enabled, move, cancel } = mount()
    host.focus()
    key(host, 'ArrowDown')
    touch(canvas, 'touchstart', point(100))
    binding.reset()
    enabled.mockReturnValue(false)
    expect(wheel(canvas, 80)).toBe(false)
    expect(key(host, 'ArrowDown')).toBe(false)
    touch(canvas, 'touchstart', point(80))
    enabled.mockReturnValue(true)
    expect(touch(canvas, 'touchmove', point(30))).toBe(false)
    expect(key(host, 'ArrowDown', { repeat: true })).toBe(false)
    expect(move.mock.calls.flat()).toEqual([{ delta: 160 }])
    expect(cancel).not.toHaveBeenCalled()
    expect(wheel(canvas, 9)).toBe(true)
  })

  it('drops travel on window blur or hidden documents and only accepts fresh input on return', () => {
    const { canvas, cancel, move } = mount()
    const hidden = vi.spyOn(document, 'hidden', 'get')
    wheel(canvas, 20)
    window.dispatchEvent(new Event('blur'))
    expect(wheel(canvas, 21)).toBe(false)
    window.dispatchEvent(new Event('focus'))
    expect(wheel(canvas, 22)).toBe(true)
    hidden.mockReturnValue(true)
    expect(wheel(canvas, 23)).toBe(false)
    hidden.mockReturnValue(false)
    expect(wheel(canvas, -10)).toBe(true)
    expect(cancel).toHaveBeenCalledTimes(2)
    expect(move.mock.calls.flat()).toEqual([{ delta: 20 }, { delta: 22 }, { delta: -10 }])
  })

  it('separates deliberate vertical swipes from taps, horizontal reading, native pinch and duplicate pointers', () => {
    const { canvas, move, cancel } = mount()
    pointer(canvas, 'pointerdown', 100, { pointerType: 'touch' })
    touch(canvas, 'touchstart', point(100))
    expect(pointer(canvas, 'pointermove', 55, { pointerType: 'touch' })).toBe(false)
    expect(touch(canvas, 'touchmove', point(96))).toBe(false)
    expect(touch(canvas, 'touchmove', point(75))).toBe(true)
    expect(touch(canvas, 'touchmove', point(90))).toBe(true)
    expect(touch(canvas, 'touchstart', point(90), point(20, 30, 9))).toBe(false)
    expect(touch(canvas, 'touchmove', point(40))).toBe(false)
    touch(canvas, 'touchend')
    touch(canvas, 'touchstart', point(100))
    expect(touch(canvas, 'touchmove', point(94, 50))).toBe(false)
    expect(touch(canvas, 'touchmove', point(10))).toBe(false)
    touch(canvas, 'touchstart', point(60))
    expect(touch(canvas, 'touchmove', point(12, 20, 8))).toBe(false)
    touch(canvas, 'touchstart', point(60))
    touch(canvas, 'touchcancel')
    expect(touch(canvas, 'touchmove', point(12))).toBe(false)
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(move.mock.calls.flat()).toEqual([{ delta: 25 }, { delta: -15 }])
  })

  it('handles only primary pressed pointers and never retains a lost or cancelled capture', () => {
    const { host, canvas, move, cancel } = mount()
    let captured = -1
    Object.assign(host, {
      setPointerCapture: (id: number) => { captured = id },
      hasPointerCapture: (id: number) => captured === id,
      releasePointerCapture: () => { captured = -1 },
    })
    for (const extra of [{ button: 2 }, { isPrimary: false }, { altKey: true }]) {
      pointer(canvas, 'pointerdown', 100, extra)
      expect(pointer(canvas, 'pointermove', 60)).toBe(false)
    }
    for (const reason of ['pointerup', 'lostpointercapture', 'pointercancel']) {
      pointer(canvas, 'pointerdown', 100, { pointerType: 'pen' })
      expect(captured).toBe(3)
      expect(pointer(host, 'pointermove', 70, { pointerId: 5 })).toBe(false)
      expect(pointer(host, 'pointermove', 70)).toBe(true)
      pointer(host, reason, 70)
      expect(captured).toBe(-1)
      expect(pointer(host, 'pointermove', 40)).toBe(false)
    }
    pointer(canvas, 'pointerdown', 60)
    expect(pointer(host, 'pointermove', 20, { buttons: 0 })).toBe(false)
    expect(captured).toBe(-1)
    expect(cancel).toHaveBeenCalledTimes(2)
    expect(move.mock.calls.flat()).toEqual([{ delta: 30 }, { delta: 30 }, { delta: 30 }])
  })

  it('uses one stable reduced step per press, swipe or wheel burst; reversing remains immediate', () => {
    const { host, canvas, reduced, move } = mount()
    host.focus()
    reduced.mockReturnValue(true)
    for (const time of [0, 23, 40, 219, 399]) expect(wheel(canvas, 30, {}, time)).toBe(true)
    expect(wheel(canvas, -40, {}, 410)).toBe(true)
    expect(key(host, 'ArrowRight')).toBe(true)
    expect(key(host, 'ArrowRight', { repeat: true })).toBe(true)
    touch(canvas, 'touchstart', point(100))
    expect(touch(canvas, 'touchmove', point(135))).toBe(true)
    expect(touch(canvas, 'touchmove', point(160))).toBe(true)
    touch(canvas, 'touchend')
    pointer(canvas, 'pointerdown', 90)
    expect(pointer(canvas, 'pointermove', 55)).toBe(true)
    expect(pointer(canvas, 'pointermove', 15)).toBe(true)
    expect(move.mock.calls.flat()).toEqual([1, 1, -1, 1, -1, 1].map(step => ({ step })))
  })

  it('releases listeners on the exact targets and survives repeated StrictMode-style mounts', () => {
    const { host, canvas, binding, bind, move, cancel } = mount()
    const count = binding.listenerCount
    expect(count).toBeGreaterThan(0)
    binding.dispose()
    const listeners = [host, document, window].map(target => ({
      added: vi.spyOn(target, 'addEventListener'),
      removed: vi.spyOn(target, 'removeEventListener'),
    }))
    for (let i = 0; i < 5; i++) {
      const current = bind()
      expect(current.listenerCount).toBe(count)
      expect(wheel(canvas, 80)).toBe(true)
      current.dispose()
      current.dispose()
      expect(current.listenerCount).toBe(0)
      expect(wheel(canvas, 80)).toBe(false)
    }
    expect(move).toHaveBeenCalledTimes(5)
    expect(cancel).not.toHaveBeenCalled()
    for (const { added, removed } of listeners) {
      expect(added).toHaveBeenCalled()
      expect(removed.mock.calls).toEqual(added.mock.calls)
    }
  })
})
