import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { currentPreferenceVisit, PreferencesContext } from './preferences'

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [visit] = useState(currentPreferenceVisit)
  const value = useSyncExternalStore(visit.subscribe, visit.getSnapshot)
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}
