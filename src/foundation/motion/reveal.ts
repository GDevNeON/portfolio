import { gsap } from 'gsap'
import type { RuntimeSnapshot } from '../runtime/types'

export type Rhythm = 200 | 320 | 480
export type MotionPolicy = Pick<RuntimeSnapshot, 'paused' | 'hidden' | 'reducedMotion'>
export type RevealState = Readonly<{ phase: 'idle' | 'running' | 'complete'; run: number }>

// The default markup is the finished artwork. Every interaction creates its
// timeline *inside* its own context, so reverting it also restores inline styles.
function ownTimeline(scope: Element, vars: gsap.TimelineVars, draw: (line: gsap.core.Timeline) => void) {
  let line: gsap.core.Timeline
  const context = gsap.context(() => {
    line = gsap.timeline({ ...vars, paused: true })
    draw(line)
  }, scope)
  let disposed = false
  let needsFrame = false
  const resume = () => {
    gsap.ticker.remove(resume)
    needsFrame = false
    if (!disposed) line.resume()
  }
  return {
    freeze(paused: boolean, hidden: boolean) {
      if (disposed) return
      if (hidden) needsFrame = true
      if (paused || hidden) {
        gsap.ticker.remove(resume)
        line.pause()
      } else if (needsFrame) {
        // A background tab can suspend the entire GSAP clock. Let the root
        // tick once before unpausing this child; never count the time away.
        gsap.ticker.add(resume)
      } else {
        line.resume()
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      gsap.ticker.remove(resume)
      line.eventCallback('onComplete', null)
      context.revert()
    },
  }
}

type OwnedTimeline = ReturnType<typeof ownTimeline>

// Both paths use pathLength="1" and a one-unit dash. Never round their
// fractional offsets to CSS pixels: the line would blink instead of drawing.
function trace(line: gsap.core.Timeline, path: SVGPathElement, duration: number, start: number) {
  line.fromTo(path, { strokeDashoffset: 1 }, {
    strokeDashoffset: 0, duration, ease: 'power1.inOut', autoRound: false, lazy: false, immediateRender: true,
  }, start)
}

export function createReveal(scope: HTMLElement, publish: (state: RevealState) => void) {
  let policy: MotionPolicy | undefined
  let live: OwnedTimeline | undefined
  let run = 0
  let disposed = false

  function clear() {
    live?.dispose()
    live = undefined
  }

  function finish() {
    if (!live) return
    clear()
    publish({ phase: 'complete', run })
  }

  function play(rhythm: Rhythm) {
    if (disposed) return
    clear()
    const id = ++run
    const words = scope.querySelectorAll<HTMLElement>('[data-motion-word]')
    const path = scope.querySelector<SVGPathElement>('[data-motion-stroke]')
    if (!policy || policy.reducedMotion || policy.paused || policy.hidden || !words.length || !path) {
      publish({ phase: 'complete', run })
      return
    }
    const duration = rhythm / 1000
    const lead = .08
    live = ownTimeline(scope, {
      id: 'foundation-reveal',
      onComplete: () => { if (run === id) finish() },
    }, line => {
      // Individual translate avoids GSAP's transform-matrix probe: in a hidden
      // panel that probe can reparent a word after its trailing text node.
      line.fromTo(words, { translate: '0px 3px' }, {
        translate: '0px 0px', duration, ease: 'power2.out', autoRound: false, lazy: false, immediateRender: true,
      }, lead)
      trace(line, path, duration, lead)
    })
    publish({ phase: 'running', run })
    live.freeze(false, false)
  }

  return {
    play,
    finish,
    update(next: MotionPolicy) {
      policy = next
      if (next.reducedMotion) finish()
      else live?.freeze(next.paused, next.hidden)
    },
    dispose() {
      disposed = true
      clear()
    },
  }
}

// Loading progress belongs to AssetSession, not to this drawing.
export function createLoader(scope: SVGSVGElement) {
  const path = scope.querySelector<SVGPathElement>('[data-motion-trail]')
  let live: OwnedTimeline | undefined
  let policy: MotionPolicy | undefined
  let disposed = false
  let visible = typeof IntersectionObserver !== 'function'

  function sync() {
    if (disposed || !policy || !path) return
    if (policy.reducedMotion) {
      live?.dispose()
      live = undefined
      return
    }
    const paused = policy.paused || !visible
    if (!live && !paused && !policy.hidden) {
      live = ownTimeline(scope, { id: 'foundation-loader', repeat: -1, repeatDelay: .95 },
        line => trace(line, path, 1.45, 0))
    }
    live?.freeze(paused, policy.hidden)
  }

  // Do not let a long transfer keep animating above the reading surface.
  const observer = visible ? null : new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.target === scope) visible = entry.isIntersecting
    sync()
  })
  observer?.observe(scope)
  return {
    update(next: MotionPolicy) { policy = next; sync() },
    dispose() {
      disposed = true
      observer?.disconnect()
      live?.dispose()
      live = undefined
    },
  }
}
