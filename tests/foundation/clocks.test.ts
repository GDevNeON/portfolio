// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { advanceClocks, ambientRate, createClocks } from '../../src/foundation/runtime/clocks'
import { advanceNavigation, createNavigation } from '../../src/foundation/runtime/navigation'

describe('independent laboratory clocks', () => {
  it('accepts timestamp zero and keeps the world moving while the camera is still', () => {
    const first = advanceClocks(Object.freeze(createClocks(7)), 0, {})
    expect(first).toEqual({ ...createClocks(7), lastNowMs: 0 })
    const idle = advanceClocks(first, 20, { cameraActive: false })
    expect(idle.cameraSeconds).toBe(0)
    expect(idle.cameraDeltaSeconds).toBe(0)
    expect(idle.ambientSeconds).toBeCloseTo(7.02)
    expect(idle.ambientDeltaSeconds).toBeCloseTo(.02)
  })

  it('consumes each interval once and drops excess time after an ordinary long frame', () => {
    const start = advanceClocks(createClocks(), 100, {})
    const late = advanceClocks(start, 2100, {})
    expect(late.cameraDeltaSeconds).toBe(.05)
    expect(late.ambientDeltaSeconds).toBe(.05)
    const stale = advanceClocks(late, 2090, {})
    expect(stale).toEqual({ ...late, ambientDeltaSeconds: 0, cameraDeltaSeconds: 0 })
    const current = advanceClocks(stale, 2110, {})
    expect(current.cameraSeconds).toBeCloseTo(.06)
    expect(current.ambientSeconds).toBeCloseTo(.06)
  })

  it.each([NaN, Infinity, -Infinity, -1])('rebases after invalid timestamp %s', now => {
    const valid = advanceClocks(createClocks(2), 1, {})
    const invalid = advanceClocks(valid, now, {})
    expect(invalid).toEqual(createClocks(2))
    expect(advanceClocks(invalid, 1000, {}).ambientSeconds).toBe(2)
    expect(createClocks(now).ambientSeconds).toBe(0)
  })

  it.each(['paused', 'hidden', 'reducedMotion'] as const)(
    'starts a fresh epoch after 30 seconds of %s', flag => {
      const start = advanceClocks(createClocks(), 100, {})
      const active = advanceClocks(start, 130, {})
      expect(ambientRate({ [flag]: true, menu: true, reading: true })).toBe(0)
      const held = advanceClocks(active, 145, { [flag]: true })
      expect(held).toEqual({ ...active, lastNowMs: null, cameraDeltaSeconds: 0, ambientDeltaSeconds: 0 })
      const resumed = advanceClocks(held, 30145, {})
      expect(resumed).toEqual({ ...held, lastNowMs: 30145 })
      const next = advanceClocks(resumed, 30165, {})
      expect(next.cameraSeconds).toBeCloseTo(.05)
      expect(next.ambientSeconds).toBeCloseTo(.05)
    },
  )

  it('keeps pause in force on return to a visible tab', () => {
    let clocks = advanceClocks(createClocks(3), 0, {})
    clocks = advanceClocks(clocks, 15, { paused: true })
    clocks = advanceClocks(clocks, 20, { hidden: true, paused: true })
    clocks = advanceClocks(clocks, 30020, { paused: true })
    expect(clocks).toEqual(createClocks(3))
    clocks = advanceClocks(clocks, 30600, {})
    expect(clocks.ambientSeconds).toBe(3)
    expect(advanceClocks(clocks, 30620, {}).ambientSeconds).toBeCloseTo(3.02)
  })

  it.each([
    [{ reading: true }, .25],
    [{ menu: true }, .35],
    [{ menu: true, reading: true }, .25],
    [{ controlFocused: true }, 1],
    [{ hold: true }, 1],
  ] as const)('holds the camera but keeps appropriate ambient speed for %o', (flags, rate) => {
    const start = advanceClocks(createClocks(), 300, {})
    expect(ambientRate(flags)).toBe(rate)
    const sample = advanceClocks(start, 340, flags)
    expect(sample.cameraDeltaSeconds).toBe(0)
    expect(sample.ambientDeltaSeconds).toBeCloseTo(.04 * rate)
    const next = advanceClocks(sample, 350, {})
    expect(next.cameraDeltaSeconds).toBeCloseTo(.01)
    expect(next.ambientSeconds).toBeCloseTo(.04 * rate + .01)
  })

  it('keeps ambient time monotone on reverse and ignores quality selection', () => {
    const start = advanceClocks(createClocks(), 0, {})
    const full = { quality: 'full', cameraActive: true }
    const low = { ...full, quality: 'low' }
    const forward = advanceClocks(start, 20, full)
    expect(advanceClocks(start, 20, low)).toEqual(forward)
    const reverse = advanceClocks(forward, 40, low)
    const p = advanceNavigation(createNavigation(.5), 20, forward.cameraDeltaSeconds, full, { delta: 90 })
    const q = advanceNavigation(p, 40, reverse.cameraDeltaSeconds, low, { delta: -90 })
    expect(p.progress).toBeGreaterThan(.5)
    expect(q.progress).toBeLessThan(p.progress)
    expect(reverse.ambientSeconds).toBeGreaterThan(forward.ambientSeconds)
    expect(reverse.cameraSeconds).toBeGreaterThan(forward.cameraSeconds)
  })
})
