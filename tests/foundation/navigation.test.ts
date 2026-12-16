// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  advanceNavigation, createNavigation, LAB_VIEWPOINTS, type NavigationState,
} from '../../src/foundation/runtime/navigation'

const wheel = (state: NavigationState, now: number, delta: number) =>
  advanceNavigation(state, now, 0, {}, { delta })

describe('bounded viewport gestures', () => {
  it('starts on the path and discards outward impulses at both ends', () => {
    expect(createNavigation(-2)).toEqual(createNavigation(0))
    expect(createNavigation(2)).toEqual(createNavigation(1))
    expect(createNavigation(Infinity)).toEqual(createNavigation())
    expect(wheel(createNavigation(0), 33, -200)).toEqual(createNavigation(0))
    expect(wheel(createNavigation(1), 33, 200)).toEqual(createNavigation(1))
  })

  it.each([-1, 1])('limits each pixel impulse and the total lead in direction %s', sign => {
    const start = Object.freeze(createNavigation(.4))
    const single = wheel(start, 0, sign * Number.MAX_VALUE)
    expect(single).toEqual(wheel(start, 0, sign * 160))
    expect(single.target).toBeCloseTo(.4 + sign * .0288)
    let burst = single
    for (let i = 0; i < 1000; i++) burst = wheel(burst, 5, sign * 1e6)
    expect(burst.progress).toBe(.4)
    expect(burst.target).toBeCloseTo(.4 + sign * .045)
    expect(burst.lastInputMs).toBe(5)
  })

  it('drops all previous lead before applying a reversal, even in one frame', () => {
    const queued = wheel(wheel(createNavigation(.4), 0, 160), 0, 160)
    const reverse = wheel(queued, 9, -10)
    expect(reverse.target).toBeCloseTo(.3982)
    expect(advanceNavigation(reverse, 16, .016, {}).progress).toBeLessThan(.4)
  })

  it.each([NaN, Infinity, -Infinity, 0])('ignores %s without refreshing the inactivity deadline', delta => {
    const queued = wheel(createNavigation(.7), 20, 160)
    expect(wheel(queued, 915, delta)).toEqual(queued)
    if (!Number.isFinite(delta)) {
      expect(advanceNavigation(queued, 915, 0, {}, { view: delta })).toEqual(queued)
    }
    expect(advanceNavigation(queued, 920, .05, {})).toEqual(createNavigation(.7))
  })

  it('drops an expired target before accepting fresh input after a long frame', () => {
    const queued = wheel(createNavigation(.4), 10, 160)
    expect(advanceNavigation(queued, 910, 10, {})).toEqual(createNavigation(.4))
    expect(wheel(queued, 2000, 10)).toEqual(wheel(createNavigation(.4), 2000, 10))
    expect(advanceNavigation(queued, 30010, 30, {}).progress).toBe(.4)
  })

  it.each([6, 17, 34, 50, 125, 310])('never overshoots or exceeds .12/s at %d ms per frame', ms => {
    for (const sign of [-1, 1]) {
      let state = wheel(wheel(createNavigation(.5), 0, sign * 160), 0, sign * 160)
      for (let stamp = ms; stamp <= 900 + ms; stamp += ms) {
        const next = advanceNavigation(state, stamp, ms / 1000, {})
        const travel = (next.progress - state.progress) * sign
        expect(travel).toBeGreaterThanOrEqual(0)
        expect(travel).toBeLessThanOrEqual(.12 * Math.min(.05, ms / 1000) + 1e-12)
        expect((state.target - next.progress) * sign).toBeGreaterThanOrEqual(-1e-12)
        if (stamp >= 900) expect(next).toEqual(createNavigation(state.progress))
        state = next
      }
      expect(state.progress).not.toBe(.5)
      expect(state.lastInputMs).toBeNull()
    }
  })

  it('rejects invalid frame time and cannot move even a tiny distance for free', () => {
    const queued = wheel(createNavigation(.99999), 10, 99)
    for (const seconds of [0, -1, NaN, Infinity]) {
      expect(advanceNavigation(queued, 11, seconds, {})).toEqual(queued)
    }
    expect(advanceNavigation(queued, 9, .05, {})).toEqual(queued)
    expect(advanceNavigation(queued, 22, .012, {})).toEqual(createNavigation(1))
    expect(advanceNavigation(queued, NaN, .05, {})).toEqual(createNavigation(.99999))
  })

  it.each(['paused', 'hidden', 'reading', 'menu', 'hold', 'controlFocused'] as const)(
    'discards pending and concurrent input during %s without resuming by itself', flag => {
      const moving = wheel(createNavigation(.36), 4, 130)
      for (const gesture of [{ delta: 30 }, { step: 1 as const }, { view: .8 }]) {
        const stopped = advanceNavigation(moving, 13, .01, { [flag]: true }, gesture)
        expect(stopped).toEqual(createNavigation(.36))
        expect(advanceNavigation(stopped, 30, .017, {})).toEqual(stopped)
      }
    },
  )
})

describe('deliberate views and reduced motion', () => {
  const reduced = { reducedMotion: true }

  it('preserves full-mode inspection and clamps direct choices to the path', () => {
    const start = createNavigation()
    expect(advanceNavigation(start, 0, 0, {}, { view: .6 })).toEqual(createNavigation(.6))
    expect(advanceNavigation(start, 0, 0, {}, { view: 2 })).toEqual(createNavigation(1))
    expect(advanceNavigation(start, 0, 0, {}, { view: -2 })).toEqual(createNavigation(0))
  })

  it('does not jump when the preference changes or replay momentum when it clears', () => {
    const moving = wheel(createNavigation(.4), 10, 120)
    const held = advanceNavigation(moving, 30, .02, reduced, { delta: -150 })
    expect(held).toEqual(createNavigation(.4))
    expect(advanceNavigation(held, 50, .02, {})).toEqual(held)
  })

  it('visits only stable stops, does not wrap, and leaves pause in control', () => {
    expect(LAB_VIEWPOINTS).toEqual([0, .34, .68, 1])
    let current = createNavigation(0)
    for (const expected of [.34, .68, 1, 1]) {
      current = advanceNavigation(current, 5, 0, reduced, { step: 1 })
      expect(current).toEqual(createNavigation(expected))
    }
    for (const expected of [.68, .34, 0, 0]) {
      current = advanceNavigation(current, 6, 0, reduced, { step: -1 })
      expect(current).toEqual(createNavigation(expected))
    }
    expect(advanceNavigation(current, 7, 0, reduced, { view: .6 })).toEqual(createNavigation(.68))
    expect(advanceNavigation(current, 7, 0, { ...reduced, paused: true }, { step: 1 })).toEqual(current)
  })
})
