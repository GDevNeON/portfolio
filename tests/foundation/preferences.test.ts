// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RuntimeController } from '../../src/foundation/runtime/RuntimeController'
import {
  DEFAULT_PREFERENCES, PREFERENCES_KEY, currentPreferenceVisit, readPreferences, savePreferences, type Preferences,
} from '../../src/foundation/state/preferences'

// Exercise the actual runtime media subscription, independent of GPU availability.
vi.mock('three', async importOriginal => ({
  ...await importOriginal<typeof import('three')>(),
  WebGLRenderer: class {
    constructor() { throw new Error('No WebGL in the preference test') }
  },
}))

const defaults = { version: 1, locale: 'vi', theme: 'light', quality: 'full', reducedMotion: null } as const
const saved = { version: 1, locale: 'en', theme: 'dark', quality: 'low', reducedMotion: false } as const
const read = (raw: string | null) => readPreferences({ getItem: () => raw })

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('versioned Foundation preferences', () => {
  it('distinguishes a new visit from an unavailable store and does not probe by writing', () => {
    const getItem = vi.fn(() => null)
    expect(DEFAULT_PREFERENCES).toStrictEqual(defaults)
    expect(readPreferences({ getItem })).toStrictEqual({ preferences: defaults, sessionOnly: false })
    expect(getItem.mock.calls).toStrictEqual([['neon.foundation.preferences.v1']])
    expect(readPreferences(null)).toStrictEqual({ preferences: defaults, sessionOnly: true })
    expect(savePreferences(saved, null)).toBe(false)
  })

  it('round-trips all 24 combinations with no transient runtime fields or legacy theme key', () => {
    let raw: string | null = null
    const setItem = vi.fn((key: string, value: string) => {
      expect(key).toBe(PREFERENCES_KEY)
      raw = value
    })
    for (const locale of ['vi', 'en'] as const) {
      for (const theme of ['light', 'dark'] as const) {
        for (const quality of ['full', 'low'] as const) {
          for (const reducedMotion of [null, true, false]) {
            const next: Preferences = { version: 1, locale, theme, quality, reducedMotion }
            expect(savePreferences(next, { setItem })).toBe(true)
            expect(read(raw)).toStrictEqual({ preferences: next, sessionOnly: false })
            expect(JSON.parse(raw!)).toStrictEqual(next)
          }
        }
      }
    }
    expect(setItem).toHaveBeenCalledTimes(24)
  })

  it('guards the localStorage property, getItem, setItem and quota failures separately', () => {
    const denied = () => { throw new DOMException('Blocked', 'SecurityError') }
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(denied)
    expect(readPreferences()).toStrictEqual({ preferences: defaults, sessionOnly: true })
    expect(savePreferences(saved)).toBe(false)
    expect(readPreferences({ getItem: denied })).toStrictEqual({ preferences: defaults, sessionOnly: true })
    expect(savePreferences(saved, { setItem: denied })).toBe(false)
    expect(savePreferences(saved, { setItem: () => { throw new DOMException('Quota', 'QuotaExceededError') } })).toBe(false)
  })

  it('does not interpret a broken record or an unknown version as a fresh writable visit', () => {
    for (const raw of ['', '{', 'null', 'true', '42', '[]', '{}', '"low"',
      JSON.stringify({ ...saved, version: 2 }), JSON.stringify({ ...saved, version: '1' })]) {
      expect(read(raw)).toStrictEqual({ preferences: defaults, sessionOnly: true })
    }
  })

  it('retains valid siblings of invalid or missing fields; never persists malformed input', () => {
    const setItem = vi.fn()
    const invalid = { locale: 'fr', theme: 0, quality: 'auto', reducedMotion: 'false' }
    for (const key of Object.keys(invalid) as (keyof typeof invalid)[]) {
      for (const value of [invalid[key], undefined, {}, []]) {
        const row = { ...saved, [key]: value }
        expect(read(JSON.stringify(row))).toStrictEqual({
          preferences: { ...saved, [key]: defaults[key] }, sessionOnly: true,
        })
        expect(savePreferences(row, { setItem })).toBe(false)
      }
    }
    const transient = { ...saved, paused: true, cameraProgress: .65 }
    expect(read(JSON.stringify(transient))).toStrictEqual({ preferences: saved, sessionOnly: true })
    expect(savePreferences(transient, { setItem })).toBe(false)
    expect(setItem).not.toHaveBeenCalled()
  })

  it('holds a damaged record in memory without repairing or overwriting the original', () => {
    const disk = JSON.stringify({ ...saved, quality: 'cinematic' })
    const storage = { getItem: vi.fn(() => disk), setItem: vi.fn() }
    vi.spyOn(window, 'localStorage', 'get').mockReturnValue(storage as unknown as Storage)
    const visit = currentPreferenceVisit()
    const listener = vi.fn()
    const disconnect = visit.subscribe(listener)
    const initial = visit.getSnapshot()
    expect(initial.preferences).toStrictEqual({ ...saved, quality: 'full' })
    expect(initial.sessionOnly).toBe(true)
    expect(initial.sessionMessage).toBe('Your current settings still apply for this visit')
    initial.setLocale('vi')
    initial.commitQuality('low')
    initial.setReducedMotion(null)
    expect(listener).toHaveBeenCalledTimes(3)
    disconnect()
    initial.setTheme('light')
    expect(listener).toHaveBeenCalledTimes(3)
    const resumed = currentPreferenceVisit().getSnapshot()
    expect(resumed.preferences).toStrictEqual({ ...defaults, quality: 'low' })
    expect(resumed.sessionMessage).toBe('Tùy chọn đang dùng vẫn có hiệu lực trong lần mở này')
    expect(storage.getItem).toHaveBeenCalledTimes(1)
    expect(storage.setItem).not.toHaveBeenCalled()
  })
})

it('follows OS changes only in automatic mode and releases the single subscription', () => {
  let matches = false
  const listeners = new Set<EventListener>()
  const media = {
    get matches() { return matches },
    addEventListener: (_type: string, listener: EventListener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: EventListener) => listeners.delete(listener),
  }
  const query = vi.fn(() => media)
  vi.stubGlobal('matchMedia', query)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  function change(value: boolean) {
    matches = value
    for (const notify of listeners) notify(new Event('change'))
  }

  const runtime = new RuntimeController('tracer')
  try {
    runtime.mount(document.createElement('div'))
    expect(query).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
    expect(listeners.size).toBe(1)
    expect(runtime.getSnapshot().reducedMotion).toBe(false)
    change(true)
    expect(runtime.getSnapshot().reducedMotion).toBe(true)
    runtime.setPaused(true)
    runtime.setReducedMotion(false)
    expect(listeners.size).toBe(0)
    change(false)
    change(true)
    expect(runtime.getSnapshot().reducedMotion).toBe(false)
    runtime.setReducedMotion(null)
    runtime.setReducedMotion(null)
    expect(listeners.size).toBe(1)
    expect(runtime.getSnapshot().reducedMotion).toBe(true)
    runtime.setReducedMotion(true)
    expect(listeners.size).toBe(0)
    change(false)
    expect(runtime.getSnapshot().reducedMotion).toBe(true)
    runtime.setReducedMotion(null)
    expect(runtime.getSnapshot()).toMatchObject({ reducedMotion: false, quality: 'full', paused: true })
    expect(listeners.size).toBe(1)
  } finally {
    runtime.dispose()
  }
  expect(listeners.size).toBe(0)
})
