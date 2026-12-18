import {
  useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type KeyboardEvent, type MouseEvent,
} from 'react'
import { isMeasurementView } from './diagnostics/metrics'
import { MeasurementControl } from './ui/MeasurementControl'
import { PerformanceHint } from './ui/PerformanceHint'
import { RuntimeController } from './runtime/RuntimeController'
import { JOURNEY_VIEWPOINTS, LAB_VIEWPOINTS } from './runtime/navigation'
import type { RuntimeSnapshot } from './runtime/types'
import { ContentSurface } from './ui/ContentSurface'
import { RuntimeStatus } from './ui/RuntimeStatus'
import { JourneyCommand, JourneyStatus } from './ui/JourneyStatus'
import { RuntimeBoundary } from './ui/RuntimeBoundary'
import { DossierRegistry } from './art/DossierRegistry'
import { ReviewBoard } from './art/ReviewBoard'
import { getArtDossier } from './art/registry'
import { parseReviewFixture } from './art/reviewState'
import { foundationContent } from './config/content'
import { LabControls } from './lab/LabControls'
import { PreferencesProvider } from './state/PreferencesProvider'
import { usePreferences } from './state/preferences'
import { SettingsOpener, SettingsPanel } from './ui/SettingsPanel'
import { Button, ButtonLink } from './ui/Button'
import { Icon } from './ui/Icon'
import { Menu, type MenuItem } from './ui/Menu'
import { foundationCopy as copy, type FoundationLocale as Locale } from './ui/copy'
import { ControlSpecimens } from './lab/ControlSpecimens'
import { MotionSpecimen } from './motion/MotionSpecimen'
import { AnchorSwitch, SceneAnchor } from './ui/SceneAnchor'
import { ReadingPanel } from './ui/ReadingPanel'
import './styles/motion.css'
import './styles/reading.css'
import './styles/performance.css'

type SpecimenId = 'study-specimens' | 'motion-specimen'

function isSpecimen(anchor: string | null): anchor is SpecimenId {
  return anchor === 'study-specimens' || anchor === 'motion-specimen'
}

function menuItems(destinations: string[][], current: string | null, locale: Locale, params: URLSearchParams) {
  const projects = foundationContent.projects.map(({ id, title }) => ({
    id, label: title, lang: 'en', target: id, current: current === id,
  }))
  const links = destinations.slice(1).map(([id, label]) => ({ id, label, target: id, current: current === id }))
  const items: MenuItem[] = [...projects, ...links]
  if (import.meta.env.DEV) {
    switch (params.get('menuFixture')) {
      case 'empty': return []
      case 'single': return items.slice(0, 1)
      case 'partial': return items.map(item => item.id === 'booking-web' ? { ...item, target: null } : item)
      case 'overflow': return Array.from({ length: 24 }, (_, i) => {
        const item = items[i % items.length]
        return { ...item, id: 'example-' + i, current: false, lang: locale,
          label: (locale === 'vi' ? 'Mẫu thử ' : 'Test item ') + (i + 1) + ' · ' + item.label }
      })
    }
  }
  return items
}

type StudyProps = { runtime: RuntimeController; state: RuntimeSnapshot; locale: Locale }

function ViewControls({ runtime, state, locale }: StudyProps) {
  const t = copy[locale]
  const { journey } = state
  const locked = state.paused || state.hold || state.loadPhase !== 'ready' || state.mode !== 'explore' || !!(journey && (journey.busy || state.pendingQuality))
  const progress = state.cameraProgress
  const stops = journey ? JOURNEY_VIEWPOINTS : LAB_VIEWPOINTS
  const step = stops.findIndex(value => progress <= value)
  const position = journey ? t.stop + ' ' + (progress === stops[step] ? step + 1 : step + '–' + (step + 1)) :
    progress === 0 ? t.start : progress === 1 ? t.end : Math.round(progress * 100) + '%'
  const atStart = progress === 0, atEnd = progress === 1
  return <div className="studyDock">
    {journey && <JourneyStatus journey={journey} locale={locale} paused={state.paused} locked={locked}
      changing={!!state.pendingQuality} canRetry={state.loadPhase === 'ready' && !state.pendingQuality && !journey.busy}
      onRetry={() => runtime.retryJourney()} />}
    <div id="study-guide" className="studyGuide">
      <p>{locked ? t.fixed : <>
        <span className="guidePointer">{state.reducedMotion ? (journey ? t.trialStill : t.still) : <>
          <span className="guideMouse">{journey ? t.trialMouse : t.steer}</span>
          <span className="guideTouch">{journey ? t.trialTouch : t.touch}</span>
        </>}</span>
        <span className="guideKeys">{t.keys}</span>
      </>} {t.exit}</p>
    </div>
    <div className="studyTravel" role="group" aria-label={t.travel} aria-describedby="study-guide study-status">
      {journey || state.reducedMotion ?
        <div className="fixedViews">
          {!journey && <span>{t.view}</span>}
          {stops.map((view, index) => <JourneyCommand type="button" key={view} data-viewpoint={view}
            state={state} destination={view} aria-label={(journey ? t.stop : t.angle) + ' ' + (index + 1)}
            aria-pressed={progress === view} disabled={locked}
            onClick={() => runtime.setView(view)}>{index + 1}</JourneyCommand>)}
        </div> :
        <label className="viewRange">
          <span>{t.view}</span>
          <input aria-label={t.view} aria-valuetext={position} type="range" min="0" max="1" step="0.01"
            value={progress} disabled={locked} onChange={event => runtime.setView(event.target.valueAsNumber)} />
        </label>}
      <div className="stepActions">
        <JourneyCommand type="button" state={state} destination={0} data-action="previous-view" disabled={locked} aria-disabled={locked || atStart}
          aria-describedby="view-position study-status" onClick={() => { if (!atStart) runtime.stepView(-1) }}>
          <Icon icon="back" />{journey ? t.previousStop : t.previous}
        </JourneyCommand>
        <span id="view-position" className="viewPosition">{position}</span>
        <JourneyCommand type="button" state={state} destination={1} data-action="next-view" disabled={locked} aria-disabled={locked || atEnd}
          aria-describedby="view-position study-status" onClick={() => { if (!atEnd) runtime.stepView(1) }}>
          {journey ? t.nextStop : t.next}<Icon icon="next" />
        </JourneyCommand>
      </div>
      <JourneyCommand type="button" state={state} destination={0} className="resetView" data-action="reset-view"
        disabled={locked} onClick={() => runtime.setView(0)}>{journey ? t.firstStop : t.reset}</JourneyCommand>
    </div>
  </div>
}

export function FoundationApp() {
  return <PreferencesProvider><Study /></PreferencesProvider>
}

function Study() {
  const [params] = useState(() => new URLSearchParams(location.search))
  const [measuring] = useState(() => isMeasurementView())
  const { preferences } = usePreferences()
  const { locale, theme, reducedMotion } = preferences
  const t = copy[locale]
  const [settingsOpener, setSettingsOpener] = useState<HTMLButtonElement | null>(null)
  const [runtime] = useState(() => {
    const controller = new RuntimeController(params.get('sample') === 'tracer' ? 'tracer' : 'lab')
    // Before mount this only initializes the snapshot. A saved low-detail
    // choice never triggers a full-detail transfer first.
    void controller.setQuality(preferences.quality)
    if (measuring && params.get('material') === 'authored-transmission') {
      controller.setMaterial('authored-transmission')
    }
    controller.setReducedMotion(reducedMotion)
    return controller
  })
  useLayoutEffect(() => runtime.setReducedMotion(reducedMotion), [runtime, reducedMotion])
  const study = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const reading = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [previousAnchor, setPreviousAnchor] = useState<string | null>(null)
  const beforeSpecimens = useRef<string | null>(null)
  const state = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot)
  const menu = state.mode === 'menu'
  const readingArea = state.readingAnchor === 'art-review' || state.readingAnchor === 'art-registry'
    ? state.readingAnchor
    : state.readingAnchor && state.readingAnchor !== 'reading-panel' && !isSpecimen(state.readingAnchor) ? 'projects' : null

  // Keep the reading edge steady through locale reflow, dialog changes and
  // rotation. Ordinary scrolling updates the retained point instead of fighting it.
  useLayoutEffect(() => {
    const anchor = state.readingAnchor && document.getElementById(state.readingAnchor)
    if (!anchor || !study.current || !reading.current) return
    // A project description can lose a line on rotation. Keep the focused
    // link in place then; the article remains the anchor in every other case.
    const focusedLink = () => {
      const active = document.activeElement
      if (!active || !anchor.contains(active)) return null
      if (anchor.id === 'reading-panel') {
        if (active.matches('input[name="reading-frame"]')) return active.closest('label')
        return active.matches('a[href]') ? active : null
      }
      return anchor.matches('article') && active.matches('a[href]') ? active : null
    }
    // An off-screen link is no longer the reader's place. Do not pull a
    // visitor back to it after they have deliberately scrolled away.
    const rememberLink = () => {
      const node = focusedLink()
      if (!node) return null
      const box = node.getBoundingClientRect()
      if (anchor.id === 'reading-panel' && (box.top < 0 || box.bottom > innerHeight)) return null
      return { node, top: box.top }
    }
    let top = anchor.getBoundingClientRect().top
    let link = rememberLink()
    const remember = () => {
      if (!document.getElementById('study-settings')?.hasAttribute('open')) {
        top = anchor.getBoundingClientRect().top
        link = rememberLink()
      }
    }
    const align = () => {
      if (!anchor.isConnected) return
      // The visitor may have scrolled back from reading to retry the scene.
      // A newly expanded study must not send the focused title off screen.
      if (document.activeElement?.matches('#study-heading, [data-action="retry-runtime"]')) {
        top = anchor.getBoundingClientRect().top
        return
      }
      let distance = anchor.getBoundingClientRect().top - top
      if (link && link.node === focusedLink()) {
        const box = link.node.getBoundingClientRect()
        // Reuse the actual reading line where possible. If landscape is
        // shorter, reveal only the nearest edge with room for the focus marks.
        const inset = 16
        const target = anchor.id === 'reading-panel'
          ? Math.max(inset, Math.min(link.top, innerHeight - box.height - inset))
          : link.top
        distance = box.top - target
      }
      if (Math.abs(distance) > .5) window.scrollBy({ top: distance, behavior: 'instant' })
    }
    const observer = new ResizeObserver(align)
    observer.observe(study.current)
    observer.observe(reading.current)
    if (anchor.id === 'reading-panel') {
      observer.observe(anchor)
      anchor.addEventListener('focusin', remember)
    }
    window.addEventListener('resize', align)
    window.addEventListener('scroll', remember, { passive: true })
    return () => {
      observer.disconnect()
      anchor.removeEventListener('focusin', remember)
      window.removeEventListener('resize', align)
      window.removeEventListener('scroll', remember)
    }
  }, [state.readingAnchor])

  const enterReading = useCallback((anchor: string) => {
    const current = runtime.getSnapshot()
    if (current.mode !== 'reading' || current.readingAnchor !== anchor) runtime.setMode('reading', anchor)
  }, [runtime])
  const readRegistry = useCallback(() => enterReading('art-registry'), [enterReading])
  const readReview = useCallback(() => enterReading('art-review'), [enterReading])
  const explore = useCallback(() => {
    if (runtime.getSnapshot().mode !== 'explore') runtime.setMode('explore')
  }, [runtime])

  useEffect(() => {
    const development = window as Window & { __foundation?: RuntimeController }
    if (import.meta.env.DEV) development.__foundation = runtime
    runtime.mount(host.current!)
    return () => {
      runtime.dispose()
      if (import.meta.env.DEV && development.__foundation === runtime) delete development.__foundation
    }
  }, [runtime])

  // A same-page anchor affects the reading mode, never the view or the ambient clock.
  const followHash = useCallback(() => {
    const id = location.hash.slice(1)
    if (!id) { explore(); return }
    const node = document.getElementById(id)
    if (!node) return
    if (node === host.current && node.closest('[inert]')) {
      const target = study.current?.querySelector<HTMLElement>('[data-action="retry-runtime"]') ??
        document.getElementById('study-heading')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (node === host.current) explore()
    else if (reading.current?.contains(node)) enterReading(id)
    else return
    if (!node.hasAttribute('tabindex')) node.tabIndex = -1
    node.focus({ preventScroll: true })
    node.scrollIntoView({ block: node === host.current ? 'center' : 'start' })
  }, [enterReading, explore])

  useEffect(() => {
    const studyNode = study.current
    const readingNode = reading.current
    if (!studyNode || !readingNode) return

    // The study can move out of view when text shrinks without any downward
    // scroll. Track the boundary in document coordinates, not intersection alone.
    const position = () => {
      const studyBottom = studyNode.getBoundingClientRect().bottom
      const readingTop = readingNode.getBoundingClientRect().top
      const documentBottom = document.documentElement.getBoundingClientRect().bottom
      const y = window.scrollY
      return {
        y, studyEnd: studyBottom + y, readingStart: readingTop + y, documentEnd: documentBottom + y,
        width: window.innerWidth, height: window.innerHeight,
      }
    }
    let previous = position()
    let inferred = false
    const restoreTop = () => {
      if (!inferred || window.scrollY > 0 || location.hash) return
      const active = document.activeElement
      if (active !== document.body && !active?.matches('#study-heading, [data-action="retry-runtime"]')) return
      inferred = false
      const current = runtime.getSnapshot()
      if (current.mode === 'reading' && current.readingAnchor === 'projects') explore()
    }
    const rebaseWithoutScroll = () => {
      const next = position()
      // Keep a pending scroll adjustment paired with the old geometry so the
      // scroll handler can reject it as reflow, even if the event is trusted.
      if (next.y === previous.y) previous = next
    }
    const followScroll = () => {
      const next = position()
      const sameLayout = next.width === previous.width && next.height === previous.height &&
        Math.abs(next.studyEnd - previous.studyEnd) <= .5 &&
        Math.abs(next.readingStart - previous.readingStart) <= .5 &&
        Math.abs(next.documentEnd - previous.documentEnd) <= .5
      const wentDown = next.y > previous.y
      previous = next
      restoreTop()
      if (!wentDown || !sameLayout || document.hidden || runtime.getSnapshot().mode !== 'explore') return
      if (next.studyEnd > next.y || next.readingStart - next.y >= next.height) return
      if (document.activeElement?.closest('.studyTravel,.labControls,.studyDiagnostics,.performanceHint,[data-action="retry-runtime"]')) return
      inferred = true
      enterReading('projects')
    }
    const layout = new ResizeObserver(rebaseWithoutScroll)
    layout.observe(studyNode)
    layout.observe(readingNode)
    window.addEventListener('resize', rebaseWithoutScroll, { passive: true })
    window.addEventListener('scroll', followScroll, { passive: true })
    if (location.hash) followHash()
    window.addEventListener('hashchange', followHash)
    return () => {
      layout.disconnect()
      window.removeEventListener('resize', rebaseWithoutScroll)
      window.removeEventListener('scroll', followScroll)
      window.removeEventListener('hashchange', followHash)
    }
  }, [followHash, runtime, enterReading, explore])


  function revisit(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    if (event.currentTarget.hash === location.hash) followHash()
  }
  function readAt(node: HTMLElement) {
    if (node.closest('a[href="#study-view"], .settingsShelf')) return
    const destination = node.closest<HTMLElement>('#art-registry, #art-review, article[id], #projects, #contact')
    enterReading(destination?.id ?? (node.closest('a') ? 'contact' : 'projects'))
  }
  function readSpecimens(id: SpecimenId) {
    const current = runtime.getSnapshot()
    if (current.readingAnchor === id) return
    const previous = current.mode === 'menu' ? previousAnchor : current.readingAnchor
    if (!isSpecimen(previous)) beforeSpecimens.current = previous
    enterReading(id)
  }
  function leaveSpecimens(id: SpecimenId) {
    if (runtime.getSnapshot().readingAnchor !== id) return
    const other = id === 'study-specimens' ? 'motion-specimen' : 'study-specimens'
    if (document.getElementById(other)?.hasAttribute('open')) enterReading(other)
    else if (beforeSpecimens.current) enterReading(beforeSpecimens.current)
    else explore()
  }
  function leaveProject() {
    if (beforeSpecimens.current === 'reading-panel') beforeSpecimens.current = null
    if (previousAnchor === 'reading-panel') setPreviousAnchor(null)
    if (runtime.getSnapshot().readingAnchor === 'reading-panel') explore()
  }
  function closeMenu() {
    if (previousAnchor && (!isSpecimen(previousAnchor) ||
      document.getElementById(previousAnchor)?.hasAttribute('open'))) enterReading(previousAnchor)
    else explore()
    toggle.current?.focus()
  }
  function toggleMenu() {
    if (menu) { closeMenu(); return }
    setPreviousAnchor(state.mode === 'reading' ? state.readingAnchor : null)
    runtime.setMode('menu')
  }
  function escapeMenu(event: KeyboardEvent<HTMLElement>) {
    if (menu && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      closeMenu()
    }
  }
  function showView(progress: number) {
    explore()
    runtime.setView(progress)
    const viewport = host.current
    viewport?.focus({ preventScroll: true })
    requestAnimationFrame(() => {
      if (viewport && document.activeElement === viewport) viewport.scrollIntoView({ block: 'center' })
    })
  }
  const destinations = [
    ['projects', t.projects], ['contact', t.contact], ['art-registry', t.registry], ['art-review', t.review],
  ]
  const { journey } = state
  const received = journey?.status === 'prefetching' && journey.loading?.percent === 100
  const journeyMessage = journey ? t.journey[state.pendingQuality ? 'changing' : journey.busy ? 'busy' :
    received ? 'received' : journey.status] : undefined

  async function toggleJourney(button: HTMLButtonElement) {
    if (!await runtime.setJourney(!journey) || journey) return
    // The trial begins above the disclosure. Follow the explicit start action
    // unless the visitor has already moved to another control.
    requestAnimationFrame(() => {
      if (document.activeElement !== button || !runtime.getSnapshot().journey) return
      host.current?.focus({ preventScroll: true })
      host.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
    })
  }

  function closeSettings(panel: HTMLDialogElement) {
    // Close is queued. A new dialog, Tab or click can have taken over already.
    if (panel.open || !settingsOpener) return
    setSettingsOpener(null)
    const active = document.activeElement
    if (active && active !== document.body && active !== settingsOpener && !panel.contains(active)) return

    // WebGL loss may leave the original lab control in the DOM but inert.
    const available = settingsOpener.isConnected && !settingsOpener.closest('[inert], [hidden]') &&
      !settingsOpener.matches(':disabled, [aria-disabled="true"]') &&
      settingsOpener.getClientRects().length > 0 && getComputedStyle(settingsOpener).visibility === 'visible'
    // Applying a different quality removes the invitation. Stay beside the
    // scene controls instead of sending the visitor back to the page header.
    const nearby = settingsOpener.dataset.origin === 'performance'
      ? study.current?.querySelector<HTMLElement>('.runtimeStage:not([inert]) .labControls > summary, [data-action="retry-runtime"]')
      : null
    const target = available ? settingsOpener :
      nearby ?? study.current?.querySelector<HTMLButtonElement>('[data-action="open-settings"]')
    if (!target) return
    if (active !== target) target.focus({ preventScroll: true })
    if (document.activeElement !== target) return

    // After rotation, reveal just the nearest edge, including the focus marks.
    const box = target.getBoundingClientRect()
    const inset = 12
    const nearest = (start: number, end: number, extent: number) =>
      start < inset ? start - inset : Math.max(0, end + inset - extent)
    const top = nearest(box.top, box.bottom, innerHeight)
    const left = nearest(box.left, box.right, innerWidth)
    if (top || left) window.scrollBy({ top, left, behavior: 'instant' })
  }

  function readingSettings(area: string) {
    return <div className="settingsShelf">
      {readingArea === area && <SettingsOpener locale={locale} reading onOpen={setSettingsOpener} />}
    </div>
  }

  return <main className="foundationRoot" lang={locale} data-theme={theme} data-still={state.paused || state.reducedMotion}
    data-mode={state.mode} data-reading-anchor={state.readingAnchor ?? ''} onKeyDown={escapeMenu}>
    <div className="study" ref={study} lang={locale} data-journey={journey ? 'active' : undefined}>
      <header className="studyHeader">
        <p className="studyName">{foundationContent.name} <em>{foundationContent.signature}
          <svg width="56" height="8" viewBox="0 0 56 8" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M1 6Q14 1 31 3T55 1" />
          </svg>
        </em></p>
        <SettingsOpener locale={locale} onOpen={setSettingsOpener} />
        <nav aria-label={t.links}>
          {destinations.map(([id, label]) =>
            <ButtonLink key={id} variant="text" href={'#' + id} onClick={revisit}>{label}</ButtonLink>)}
        </nav>
      </header>
      <SettingsPanel state={state} runtime={runtime} opener={settingsOpener} onClose={closeSettings} />
      <div className="studyTitle">
        <h1 id="study-heading" tabIndex={-1}>{t[state.specimen]}</h1>
        <div className="studyCommands">
          <Button variant="primary" icon={state.paused ? 'play' : 'pause'} data-action="pause" className="pauseMotion" aria-pressed={state.paused}
            aria-label={state.paused ? t.resumeMotion : t.pauseMotion}
            title={state.paused ? t.resumeMotion : t.pauseMotion} onClick={() => runtime.setPaused(!state.paused)}>
            <span className="pauseShort">{state.paused ? t.resume : t.pause}</span>
            <span className="pauseLong">{state.paused ? t.resumeMotion : t.pauseMotion}</span>
          </Button>
          <Button ref={toggle} icon={menu ? 'close' : 'menu'} data-action="toggle-menu" aria-expanded={menu}
            aria-controls="study-menu" onClick={toggleMenu}>
            {menu ? t.close : t.open}
            <span aria-hidden="true" className="panelEdge" data-testid="menu-panel-edge" />
          </Button>
        </div>
        <RuntimeStatus state={state} runtime={runtime} locale={locale} journeyMessage={journeyMessage} />
      </div>
      <Menu open={menu} locale={locale} state={state} triggerRef={toggle}
        items={menu ? menuItems(destinations, previousAnchor, locale, params) : []}
        onLink={revisit} onView={showView} onClose={closeMenu} />
      <RuntimeBoundary host={host} state={state} locale={locale} reading={reading} onExplore={explore}
        marker={<SceneAnchor runtime={runtime} />}>
        <AnchorSwitch state={state} locale={locale} onToggle={enabled => runtime.setAnchorStudy(enabled)} />
        {state.mode === 'reading' && <ButtonLink variant="text" icon="up" className="resumeStudy" data-action="return-explore"
          href="#study-view" onClick={revisit}>{t.back}</ButtonLink>}
        <ViewControls runtime={runtime} state={state} locale={locale} />
        {!measuring && <PerformanceHint locale={locale} runtime={runtime} visible={state.slowHint}
          onSettings={setSettingsOpener} />}
        <LabControls runtime={runtime} state={state} locale={locale} openSettings={setSettingsOpener} toggleJourney={toggleJourney} />
        {!measuring && <details className="studyDiagnostics"><summary>{t.details}</summary>
          <pre data-testid="runtime-diagnostics">{JSON.stringify(runtime.diagnostics(), null, 2)}</pre>
        </details>}
      </RuntimeBoundary>
      <ReadingPanel locale={locale} menuOpen={menu} onRead={() => enterReading('reading-panel')}
        onLeave={leaveProject} onSettings={setSettingsOpener} />
      <ControlSpecimens locale={locale} menuOpen={menu} onRead={() => readSpecimens('study-specimens')}
        onClose={() => leaveSpecimens('study-specimens')} />
      <MotionSpecimen locale={locale} state={state} menuOpen={menu} onRead={() => readSpecimens('motion-specimen')}
        onClose={() => leaveSpecimens('motion-specimen')} onSettings={setSettingsOpener}
        onPause={() => runtime.setPaused(!state.paused)} />
      {measuring && <MeasurementControl runtime={runtime} locale={locale} />}
    </div>
    <div className="studyReading" ref={reading} onFocusCapture={event => readAt(event.target)}
      onPointerDownCapture={event => readAt(event.target as HTMLElement)} onWheelCapture={event => readAt(event.target as HTMLElement)}>
      {readingSettings('projects')}
      <div><ContentSurface locale={locale} /></div>
      {readingSettings('art-registry')}
      <DossierRegistry locale={locale} onRead={readRegistry} />
      {readingSettings('art-review')}
      <ReviewBoard dossier={getArtDossier('A02')} locale={locale} onRead={readReview}
        fixture={parseReviewFixture(params.get('reviewFixture'))} paused={state.paused} />
    </div>
  </main>
}
