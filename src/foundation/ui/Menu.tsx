import { useEffect, useRef, useState, type MouseEventHandler, type RefObject } from 'react'
import { JOURNEY_VIEWPOINTS, LAB_VIEWPOINTS } from '../runtime/navigation'
import type { RuntimeSnapshot } from '../runtime/types'
import { JourneyCommand } from './JourneyStatus'
import { Button, ButtonLink } from './Button'
import { foundationCopy, type FoundationLocale } from './copy'

export type MenuItem = Readonly<{
  id: string
  label: string
  /** ID of the available reading section, without '#'. Omit for a missing destination. */
  target?: string | null
  current?: boolean
  lang?: string
}>

type MenuState = Pick<RuntimeSnapshot,
  'paused' | 'hold' | 'loadPhase' | 'pendingQuality' | 'journey' | 'cameraProgress'>

export type MenuProps = {
  open: boolean
  locale: FoundationLocale
  state: MenuState
  triggerRef: RefObject<HTMLButtonElement | null>
  items: readonly MenuItem[]
  views?: readonly number[]
  onLink?: MouseEventHandler<HTMLAnchorElement>
  onView: (view: number) => void
  onClose: () => void
}

type MenuCopy = typeof foundationCopy[FoundationLocale]

function lockedReason({ paused, hold, loadPhase, journey, pendingQuality }: MenuState, t: MenuCopy) {
  if (loadPhase === 'error') return t.menuError
  if (loadPhase !== 'ready') return t.menuLoading
  if (paused) return t.menuPaused
  if (journey?.busy) return t.menuReturning
  if (journey && pendingQuality) return t.menuBusy
  return hold ? t.menuHold : null
}

function mapGuide(state: MenuState, t: MenuCopy) {
  const journey = state.journey
  if (!journey) return t.mapHint
  if (journey.blocked) {
    if (journey.status === 'error') return t.menuBlocked
    if (journey.status === 'waiting') {
      return journey.loading ? t.menuWaiting + ' — ' + journey.loading.percent + '%' : t.menuWaiting
    }
  }
  return t.journeyMap
}

function MapChoices({ views, state, onView, t }: {
  views: readonly number[]; state: MenuState; onView: MenuProps['onView']; t: MenuCopy
}) {
  const { journey, cameraProgress } = state
  const reason = lockedReason(state, t)
  if (!views.length) return <p className="menuUnavailable">{t.unavailable}</p>
  return <>
    <p id="menu-guide" className="menuHint">
      {reason ?? mapGuide(state, t)}
      {!views.includes(cameraProgress) && <span className="menuCurrent">
        {' '}{t.current}: {journey && t.segment + ' ' + (journey.section === 'lab' ? 1 : 2) + ' · '}
        {Math.round(cameraProgress * 100)}%
      </span>}
    </p>
    {views.map((view, index) => {
      const current = cameraProgress === view
      return <JourneyCommand type="button" key={view} data-map-view={view} state={state} destination={view}
        aria-pressed={current} aria-current={current ? 'location' : undefined} aria-describedby="menu-guide"
        disabled={!!reason} onClick={() => onView(view)}>
        {journey ? t.stop : t.angle} {index + 1}
        {current && <span className="menuCurrent" aria-hidden="true">{t.current}</span>}
        <span>{journey ? t.segment + ' ' + (view < .5 ? 1 : 2) : Math.round(view * 100) + '%'}</span>
      </JourneyCommand>
    })}
  </>
}

function Contents({ items, onLink, t }: { items: MenuProps['items']; onLink: MenuProps['onLink']; t: MenuCopy }) {
  if (!items.length) return <p className="menuUnavailable">{t.unavailable}</p>
  return items.map(({ id, label, target, current, lang }) => {
    if (!target || !/^[\w-]+$/.test(target)) {
      return <p key={id} className="menuUnavailable">
        <strong lang={lang}>{label}</strong>{' '}<span>{t.unavailable}</span>
      </p>
    }
    return <ButtonLink key={id} variant="text" href={'#' + target} onClick={onLink}
      aria-current={current ? 'location' : undefined}>
      <span lang={lang}>{label}</span>
      {current && <span className="menuCurrent" aria-hidden="true">{t.current}</span>}
    </ButtonLink>
  })
}

// Keep the focus marks clear of both edges, without centering a long
// list on every change. On very short screens use the room actually left.
function nearestEdge(box: DOMRect, top: number, height: number) {
  const inset = Math.max(0, Math.min(16, (height - box.height) / 2))
  const before = box.top - top - inset
  if (before < 0 || box.height > height) return before
  return Math.max(0, box.bottom + inset - top - height)
}

function trackFocusedRow(port: HTMLElement) {
  let visible: HTMLElement | null = null
  let layout = ''
  const active = () => {
    const row = document.activeElement
    return !document.hidden && row instanceof HTMLElement && row.parentElement === port ? row : null
  }
  const start = () => port.getBoundingClientRect().top + port.clientTop
  const geometry = (row: HTMLElement) =>
    [innerWidth, innerHeight, port.clientWidth, port.clientHeight, port.scrollHeight,
      row.offsetTop, row.offsetHeight, getComputedStyle(row).fontSize].join(':')
  const forget = () => { visible = null }
  const remember = () => {
    const row = active()
    visible = null
    if (!row) return
    const box = row.getBoundingClientRect()
    const edge = start()
    if (box.top >= Math.max(0, edge) - 1 && box.bottom <= Math.min(innerHeight, edge + port.clientHeight) + 1) {
      visible = row
      layout = geometry(row)
    }
  }
  // An intentional scroll can move the row out of view. Native scroll
  // anchoring can also fire before the observer sees new font or row sizes;
  // in that case keep the last known visibility until the resize callback.
  const scrolled = () => {
    if (!visible || visible !== active() || layout === geometry(visible)) remember()
  }
  const reveal = () => {
    const row = active()
    if (!row || row !== visible) { remember(); return }
    const inside = nearestEdge(row.getBoundingClientRect(), start(), port.clientHeight)
    if (Math.abs(inside) > .5) port.scrollTop += inside
    const outside = nearestEdge(row.getBoundingClientRect(), 0, innerHeight)
    if (Math.abs(outside) > .5) window.scrollBy({ top: outside, behavior: 'instant' })
    remember()
  }
  remember()
  port.addEventListener('focusin', remember)
  port.addEventListener('focusout', forget)
  port.addEventListener('scroll', scrolled, { passive: true })
  window.addEventListener('scroll', scrolled, { passive: true })
  window.addEventListener('resize', reveal)
  return {
    reveal,
    dispose() {
      port.removeEventListener('focusin', remember)
      port.removeEventListener('focusout', forget)
      port.removeEventListener('scroll', scrolled)
      window.removeEventListener('scroll', scrolled)
      window.removeEventListener('resize', reveal)
    },
  }
}

function MenuLists({ items, views, onLink, state, onView, locale }: Omit<MenuProps, 'open' | 'triggerRef' | 'onClose'>) {
  const t = foundationCopy[locale]
  const [map, setMap] = useState(false)
  const [canScroll, setCanScroll] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const stops = views ?? (state.journey ? JOURNEY_VIEWPOINTS : LAB_VIEWPOINTS)
  const count = map ? stops.length : items.length

  // Measure actual rows after a font swap or reflow. Replacing one list with
  // the other resets its scroll position without remounting the switch.
  useEffect(() => {
    const port = list.current
    if (!port || typeof ResizeObserver !== 'function') return
    const focus = trackFocusedRow(port)
    const observer = new ResizeObserver(() => {
      setCanScroll(port.scrollHeight > port.clientHeight + 1)
      focus.reveal()
    })
    observer.observe(port)
    if (port.parentElement) observer.observe(port.parentElement)
    for (const child of port.children) observer.observe(child)
    return () => {
      observer.disconnect()
      focus.dispose()
    }
  }, [map, count, locale])

  return <>
    <div className="menuChoices">
      <Button data-action="menu-content" aria-pressed={!map} onClick={() => setMap(false)}>{t.contents}</Button>
      <Button data-action="menu-map" aria-pressed={map} onClick={() => setMap(true)}>{t.map}</Button>
      {canScroll && <p id="menu-scroll" className="studyNote">{t.scroll}</p>}
    </div>
    <div key={map ? 'map' : 'contents'} ref={list} className="menuDestinations"
      role={map ? 'group' : 'navigation'} aria-label={map ? t.map : t.contents}
      tabIndex={canScroll ? 0 : undefined} aria-describedby={canScroll ? 'menu-scroll' : undefined}>
      {map ? <MapChoices views={stops} state={state} onView={onView} t={t} /> :
        <Contents items={items} onLink={onLink} t={t} />}
    </div>
  </>
}

// A disclosure, not an application menubar: retain native link navigation,
// Tab order and the existing journey guard for pointer or key presses.
export function Menu({ open, onClose, triggerRef, ...lists }: MenuProps) {
  return <div id="study-menu" data-testid="study-menu" className="studyMenu" hidden={!open}
    lang={lists.locale} onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      onClose()
      const trigger = triggerRef.current
      if (trigger && trigger.ownerDocument.activeElement !== trigger) trigger.focus()
    }}>
    {open && <MenuLists {...lists} />}
  </div>
}
