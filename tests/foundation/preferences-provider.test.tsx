// @vitest-environment jsdom
import { StrictMode, type ReactNode } from 'react'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PreferencesProvider } from '../../src/foundation/state/PreferencesProvider'
import { PREFERENCES_KEY, usePreferences } from '../../src/foundation/state/preferences'

function wrapper({ children }: { children: ReactNode }) {
  return <StrictMode><PreferencesProvider>{children}</PreferencesProvider></StrictMode>
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

it('keeps preview fields separate and preserves the entire active visit across quota failure and remount', () => {
  const original = { version: 1, locale: 'en', theme: 'dark', quality: 'low', reducedMotion: true }
  let disk = JSON.stringify(original)
  const storage = {
    getItem: vi.fn(() => disk),
    setItem: vi.fn((key: string, value: string) => {
      if (key !== PREFERENCES_KEY) throw new Error('Unexpected key')
      disk = value
    }),
  }
  const matchMedia = vi.fn()
  vi.stubGlobal('matchMedia', matchMedia)
  vi.spyOn(window, 'localStorage', 'get').mockReturnValue(storage as unknown as Storage)
  history.replaceState(null, '', '/foundation.html?locale=vi&theme=light&quality=full&reducedMotion=false')
  const { result, rerender, unmount } = renderHook(usePreferences, { wrapper })
  const initial = result.current
  expect(initial.preferences).toStrictEqual({ ...original, locale: 'vi', theme: 'light' })
  expect(initial.sessionMessage).toBeNull()
  expect(storage.setItem).not.toHaveBeenCalled()
  rerender()
  expect(result.current).toBe(initial)

  act(() => initial.setReducedMotion(false))
  expect(JSON.parse(disk)).toStrictEqual({ ...original, reducedMotion: false })
  expect(result.current.preferences).toStrictEqual({ ...initial.preferences, reducedMotion: false })
  expect(result.current.setReducedMotion).toBe(initial.setReducedMotion)
  // Explicitly choosing a preview value persists that field only.
  act(() => initial.setTheme('light'))
  expect(JSON.parse(disk)).toStrictEqual({ ...original, theme: 'light', reducedMotion: false })
  act(() => {
    initial.commitQuality('full')
    initial.setLocale('vi')
    initial.setReducedMotion(null)
  })
  const lastSaved = { version: 1, locale: 'vi', theme: 'light', quality: 'full', reducedMotion: null }
  expect(JSON.parse(disk)).toStrictEqual(lastSaved)
  expect(result.current.preferences).toStrictEqual(lastSaved)

  storage.setItem.mockImplementationOnce(() => { throw new DOMException('Storage full', 'QuotaExceededError') })
  act(() => initial.setTheme('dark'))
  expect(result.current.preferences.theme).toBe('dark')
  expect(result.current.sessionOnly).toBe(true)
  expect(result.current.sessionMessage).toBe('Tùy chọn đang dùng vẫn có hiệu lực trong lần mở này')
  const attempts = storage.setItem.mock.calls.length
  act(() => {
    initial.setLocale('en')
    initial.commitQuality('low')
    initial.setReducedMotion(false)
  })
  expect(result.current.sessionMessage).toBe('Your current settings still apply for this visit')
  expect(result.current.preferences).toStrictEqual({ ...original, reducedMotion: false })
  const beforeRetry = result.current
  unmount()

  const retry = renderHook(usePreferences, { wrapper })
  expect(retry.result.current).toBe(beforeRetry)
  expect(storage.getItem).toHaveBeenCalledTimes(1)
  expect(storage.setItem).toHaveBeenCalledTimes(attempts)
  expect(JSON.parse(disk)).toStrictEqual(lastSaved)
  expect(matchMedia).not.toHaveBeenCalled()
})
