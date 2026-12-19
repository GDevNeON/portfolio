import { createContext, useContext } from 'react'
import type { Quality } from '../runtime/types'

export type Preferences = Readonly<{
  version: 1
  locale: 'vi' | 'en'
  theme: 'light' | 'dark'
  quality: Quality
  /** null follows the OS. RuntimeController alone observes the media query. */
  reducedMotion: boolean | null
}>

export const PREFERENCES_KEY = 'neon.foundation.preferences.v1'
export const DEFAULT_PREFERENCES: Preferences = Object.freeze({
  version: 1, locale: 'vi', theme: 'light', quality: 'full', reducedMotion: null,
})

type Result = { preferences: Preferences; sessionOnly: boolean }
type Controls = {
  setLocale: (locale: Preferences['locale']) => void
  setTheme: (theme: Preferences['theme']) => void
  setReducedMotion: (override: Preferences['reducedMotion']) => void
  /** Call only after the runtime has successfully installed this quality. */
  commitQuality: (quality: Quality) => void
}
type ContextValue = Result & Controls & { sessionMessage: string | null }

export const sessionNotice = {
  vi: 'Tùy chọn đang dùng vẫn có hiệu lực trong lần mở này',
  en: 'Your current settings still apply for this visit',
}

function localStorageOrNull() {
  // Some browsers throw on the property getter, before getItem is even reached.
  try { return window.localStorage ?? null } catch { return null }
}

function defaults(sessionOnly: boolean): Result {
  return { preferences: DEFAULT_PREFERENCES, sessionOnly }
}

const validLocale = (value: unknown) => value === 'vi' || value === 'en'
const validTheme = (value: unknown) => value === 'light' || value === 'dark'

function validate(value: unknown): Result {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults(true)
  const row = value as Record<string, unknown>
  if (row.version !== 1) return defaults(true)
  // Salvage independent fields without overwriting the damaged or newer on-disk record.
  const { locale, theme, quality, reducedMotion } = row
  const preferences: Preferences = Object.freeze({
    version: 1,
    locale: validLocale(locale) ? locale : DEFAULT_PREFERENCES.locale,
    theme: validTheme(theme) ? theme : DEFAULT_PREFERENCES.theme,
    quality: quality === 'low' || quality === 'full' ? quality : DEFAULT_PREFERENCES.quality,
    reducedMotion: typeof reducedMotion === 'boolean' ? reducedMotion : null,
  })
  const complete = Object.keys(row).length === Object.keys(preferences).length &&
    Object.entries(preferences).every(([key, field]) => Object.hasOwn(row, key) && row[key] === field)
  return { preferences, sessionOnly: !complete }
}

export function readPreferences(storage: Pick<Storage, 'getItem'> | null = localStorageOrNull()): Result {
  if (!storage) return defaults(true)
  let raw: string | null
  try { raw = storage.getItem(PREFERENCES_KEY) } catch { return defaults(true) }
  if (raw === null) return defaults(false)
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { return defaults(true) }
  return validate(parsed)
}

export function savePreferences(
  preferences: Preferences, storage: Pick<Storage, 'setItem'> | null = localStorageOrNull(),
): boolean {
  if (!storage) return false
  const checked = validate(preferences)
  if (checked.sessionOnly) return false
  try {
    storage.setItem(PREFERENCES_KEY, JSON.stringify(checked.preferences))
    return true
  } catch {
    return false
  }
}

function createVisit(search: string) {
  const loaded = readPreferences()
  let saved = loaded.preferences
  let sessionOnly = loaded.sessionOnly
  // Preview query parameters affect the surface, not the values saved by unrelated choices.
  const query = new URLSearchParams(search)
  const locale = query.get('locale')
  const theme = query.get('theme')
  let active: Preferences = Object.freeze({
    ...saved,
    locale: validLocale(locale) ? locale : saved.locale,
    theme: validTheme(theme) ? theme : saved.theme,
  })
  const listeners = new Set<() => void>()
  const controls: Controls = {
    setLocale: value => change('locale', value),
    setTheme: value => change('theme', value),
    setReducedMotion: value => change('reducedMotion', value),
    commitQuality: value => change('quality', value),
  }
  function snapshot(): ContextValue {
    return { ...controls, preferences: active, sessionOnly, sessionMessage: sessionOnly ? sessionNotice[active.locale] : null }
  }
  let current = snapshot()

  function change<K extends Exclude<keyof Preferences, 'version'>>(field: K, value: Preferences[K]) {
    if (active[field] === value && saved[field] === value) return
    const next = validate({ ...saved, [field]: value })
    if (next.sessionOnly) return
    if (!sessionOnly && saved[field] !== value && !savePreferences(next.preferences)) sessionOnly = true
    saved = next.preferences
    active = Object.freeze({ ...active, [field]: value })
    current = snapshot()
    listeners.forEach(notify => notify())
  }

  return {
    getSnapshot: () => current,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
  }
}

// Retry and StrictMode can remount the React root. A new document starts a new visit.
const visits = new WeakMap<Document, ReturnType<typeof createVisit>>()
export function currentPreferenceVisit() {
  let visit = visits.get(document)
  if (!visit) {
    visit = createVisit(document.location.search)
    visits.set(document, visit)
  }
  return visit
}

export const PreferencesContext = createContext<ContextValue | null>(null)

export function usePreferences() {
  const value = useContext(PreferencesContext)
  if (!value) throw new Error('usePreferences requires a PreferencesProvider')
  return value
}
