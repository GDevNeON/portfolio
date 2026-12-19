import type { ReactNode } from 'react'
import type { FoundationLocale } from '../ui/copy'
import { StateCatalog } from './StateCatalog'
import './showcase.css'

export function DesignShowcase({ locale, children }: { locale: FoundationLocale; children: ReactNode }) {
  return <div data-testid="design-showcase">
    {children}
    <StateCatalog locale={locale} />
  </div>
}
