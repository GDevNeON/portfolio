// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { gsap } from 'gsap'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createReveal, type MotionPolicy, type Rhythm } from '../../src/foundation/motion/reveal'
import { useMotionPolicy } from '../../src/foundation/motion/useMotionPolicy'
import { MotionSpecimen } from '../../src/foundation/motion/MotionSpecimen'
import { LoaderMark } from '../../src/foundation/motion/LoaderMark'
import { LoadingScreen } from '../../src/foundation/ui/LoadingScreen'

const active: MotionPolicy = { paused: false, hidden: false, reducedMotion: false }
const text = 'a\u0301nh sa\u0301ng'
const revealId = 'foundation-reveal'
const loaderId = 'foundation-loader'

// Exercise actual GSAP timelines. Seek their local clocks instead of sleeping
// or replacing the ticker; leave unrelated animations alone.
function owners(id: string) {
  return gsap.globalTimeline.getChildren(false, false, true).filter(child => child.vars.id === id)
}

function timeline(id = revealId) {
  const all = owners(id)
  expect(all).toHaveLength(1)
  const line = all[0]
  if (!(line instanceof gsap.core.Timeline)) throw Error('Expected timeline: ' + id)
  return line
}

function seek(line: gsap.core.Timeline, seconds: number) {
  act(() => { line.totalTime(seconds) })
}

function dash(node: SVGPathElement) {
  return Number.parseFloat(node.style.strokeDashoffset)
}

function offset(word: HTMLElement) {
  return Number.parseFloat(word.style.translate.split(/\s+/)[1])
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  expect(owners(revealId)).toHaveLength(0)
  expect(owners(loaderId)).toHaveLength(0)
})

type SampleProps = Partial<MotionPolicy> & { rhythm?: Rhythm; locale?: 'vi' | 'en'; theme?: 'light' | 'dark' }

// Only interaction signals belong to this fixture. The production hook
// controls creation, suspension, completion, replay and cleanup.
function Sample({ rhythm = 320, locale = 'vi', theme = 'light', ...policy }: SampleProps) {
  const { scope, phase, run, play, finish } = useMotionPolicy({ ...active, ...policy })
  return <div ref={scope} lang={locale} data-theme={theme} data-testid="sample" data-state={phase} data-run={run}>
    <p><span data-motion-word="">{locale === 'vi' ? text : 'light'}</span></p>
    <svg aria-hidden="true"><path data-motion-stroke="" d="M0 0Q10 20 40 0" pathLength="1" strokeDasharray="1" /></svg>
    <button onClick={() => play(rhythm)}>Replay</button>
    <button onClick={finish}>Skip</button>
  </div>
}

function specimen() {
  const sample = screen.getByTestId('sample')
  const word = sample.querySelector<HTMLElement>('[data-motion-word]')!
  const path = sample.querySelector<SVGPathElement>('[data-motion-stroke]')!
  return { sample, word, path }
}

function play() { fireEvent.click(screen.getByText('Replay')) }
function skip() { fireEvent.click(screen.getByText('Skip')) }

function final(run: number) {
  const { sample, word, path } = specimen()
  expect(sample.dataset.state).toBe('complete')
  expect(sample.dataset.run).toBe(String(run))
  expect(word.style.translate).toBe('')
  expect(word.style.transform).toBe('')
  expect(path.style.strokeDashoffset).toBe('')
  expect(gsap.getTweensOf([word, path])).toHaveLength(0)
  expect(owners(revealId)).toHaveLength(0)
}

describe('keyword and eye-line', () => {
  it.each([200, 320, 480] as const)('aligns the intact word and draws one path in %i ms', rhythm => {
    render(<Sample rhythm={rhythm} />)
    const { sample, word, path } = specimen()
    const original = word.firstChild
    expect(original?.nodeValue).toBe(text)
    expect(sample.dataset.state).toBe('idle')
    expect(sample.dataset.run).toBe('0')
    expect(owners(revealId)).toHaveLength(0)
    play()
    const line = timeline()
    expect(sample.dataset.state).toBe('running')
    expect(line.duration()).toBeCloseTo(.08 + rhythm / 1000)
    expect(line.repeat()).toBe(0)
    for (const target of [word, path]) {
      const [tween] = line.getTweensOf(target)
      expect(tween.startTime()).toBeCloseTo(.08)
      expect(tween.duration()).toBeCloseTo(rhythm / 1000)
    }
    seek(line, .04)
    expect(offset(word)).toBeCloseTo(3)
    expect(dash(path)).toBeCloseTo(1)
    seek(line, .08 + rhythm / 2000)
    expect(offset(word)).toBeGreaterThan(0)
    expect(offset(word)).toBeLessThan(3)
    expect(dash(path)).toBeCloseTo(.5)
    expect(word.style.opacity).toBe('')
    expect(word.childNodes).toHaveLength(1)
    expect(word.firstChild).toBe(original)
    expect(word.closest('[aria-hidden="true"]')).toBeNull()
    seek(line, line.duration())
    final(1)
    expect(word.firstChild).toBe(original)
  })

  it('does not restart on locale, theme, rhythm input or resize, even mid-run', () => {
    const view = render(<Sample />)
    play()
    const line = timeline()
    const { word } = specimen()
    seek(line, .18)
    for (const locale of ['en', 'vi', 'en', 'vi'] as const) {
      view.rerender(<Sample locale={locale} theme={locale === 'vi' ? 'dark' : 'light'} rhythm={480} />)
      fireEvent(window, new Event('resize'))
      expect(timeline()).toBe(line)
      expect(line.totalTime()).toBeCloseTo(.18)
      expect(specimen().word).toBe(word)
      expect(word.textContent).toBe(locale === 'vi' ? text : 'light')
    }
    seek(line, line.duration())
    view.rerender(<Sample locale="en" theme="dark" rhythm={200} />)
    final(1)
    play()
    expect(timeline().duration()).toBeCloseTo(.28)
    skip()
    final(2)
  })

  it('rejects stale completion and skips an active or suspended run without leaving an owner', () => {
    const view = render(<Sample />)
    play()
    const original = timeline()
    seek(original, .14)
    const oldCompletion = original.eventCallback('onComplete')
    play()
    const current = timeline()
    expect(current).not.toBe(original)
    act(() => { oldCompletion() })
    expect(timeline()).toBe(current)
    seek(current, .16)
    skip()
    skip()
    final(2)
    play()
    view.rerender(<Sample paused />)
    skip()
    view.rerender(<Sample />)
    final(3)
  })

  it('preserves elapsed time across overlapping pause and tab visibility changes', () => {
    const view = render(<Sample />)
    play()
    const line = timeline()
    seek(line, .22)
    const position = offset(specimen().word)
    view.rerender(<Sample paused />)
    view.rerender(<Sample paused hidden />)
    view.rerender(<Sample hidden />)
    act(() => gsap.ticker.tick())
    expect(line.paused()).toBe(true)
    expect(specimen().sample.dataset.state).toBe('running')
    expect(offset(specimen().word)).toBe(position)
    view.rerender(<Sample />)
    act(() => gsap.ticker.tick())
    expect(timeline()).toBe(line)
    expect(line.paused()).toBe(false)
    expect(line.totalTime()).toBeCloseTo(.22)
    expect(offset(specimen().word)).toBe(position)
    view.rerender(<Sample paused />)
    view.rerender(<Sample />)
    expect(line.paused()).toBe(false)
    expect(line.totalTime()).toBeCloseTo(.22)
    seek(line, line.duration())
    final(1)
  })

  it.each(['paused', 'hidden', 'reducedMotion'] as const)('never queues an unsolicited replay when starting %s', flag => {
    const view = render(<Sample {...{ [flag]: true }} />)
    play()
    final(1)
    view.rerender(<Sample />)
    act(() => gsap.ticker.tick())
    final(1)
    play()
    seek(timeline(), .16)
    view.rerender(<Sample reducedMotion />)
    final(2)
    view.rerender(<Sample />)
    final(2)
  })

  it('disposes in StrictMode during the lead-in and before a pending visibility resume', () => {
    for (let index = 0; index < 4; index++) {
      const view = render(<StrictMode><Sample /></StrictMode>)
      play()
      seek(timeline(), .04)
      const { word, path } = specimen()
      view.rerender(<StrictMode><Sample hidden /></StrictMode>)
      view.rerender(<StrictMode><Sample /></StrictMode>)
      view.unmount()
      act(() => gsap.ticker.tick())
      expect(owners(revealId)).toHaveLength(0)
      expect(word.style.translate).toBe('')
      expect(word.style.transform).toBe('')
      expect(path.style.strokeDashoffset).toBe('')
    }
  })

  it('isolates simultaneous instances and has no script-only prerequisite for readable content', () => {
    const view = render(<><Sample /><Sample /></>)
    const [first, second] = screen.getAllByText('Replay')
    fireEvent.click(first)
    const line = timeline()
    fireEvent.click(second)
    expect(owners(revealId)).toHaveLength(2)
    fireEvent.click(screen.getAllByText('Skip')[1])
    expect(timeline()).toBe(line)
    view.unmount()
    const plain = document.createElement('div')
    plain.textContent = text
    const changed = vi.fn()
    const spare = createReveal(plain, changed)
    spare.update(active)
    spare.play(320)
    expect(changed).toHaveBeenCalledExactlyOnceWith({ phase: 'complete', run: 1 })
    expect(plain.textContent).toBe(text)
    spare.dispose()
    spare.dispose()
    spare.play(320)
    expect(changed).toHaveBeenCalledOnce()
  })
})

function watchVisibility() {
  const observers: Array<{
    notify: (visible: boolean) => void
    disconnect: ReturnType<typeof vi.fn>
  }> = []
  vi.stubGlobal('IntersectionObserver', class {
    disconnect = vi.fn()
    target?: Element
    constructor(notify: IntersectionObserverCallback) {
      observers.push({
        disconnect: this.disconnect,
        notify: visible => {
          if (!this.target) throw Error('Missing observed target')
          const entry = { target: this.target, isIntersecting: visible } as IntersectionObserverEntry
          act(() => notify([entry], this as unknown as IntersectionObserver))
        },
      })
    }
    observe(target: Element) { this.target = target }
  })
  return observers
}

it('runs on actual disclosure open and deliberate revisit, never on scrolling back or choosing a tempo', () => {
  const observers = watchVisibility()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  const onRead = vi.fn()
  const onClose = vi.fn()
  render(<MotionSpecimen state={active} locale="vi" menuOpen={false} onRead={onRead}
    onClose={onClose} onPause={vi.fn()} onSettings={vi.fn()} />)
  const body = screen.getByTestId('motion-specimen')
  const panel = body.closest('details')!
  const toggle = (open: boolean) => {
    panel.open = open
    fireEvent(panel, new Event('toggle'))
  }
  expect(body.dataset.state).toBe('idle')
  const changes = new MutationObserver(() => {})
  changes.observe(screen.getByTestId('motion-text'), { childList: true, subtree: true })
  toggle(true)
  expect(onRead).toHaveBeenCalledOnce()
  expect(body.dataset.run).toBe('1')
  const phrase = 'Bên vách núi, ánh sáng đổi nhẹ khi người lữ hành bước tới.'
  expect(screen.getByTestId('motion-text').textContent).toBe(phrase)
  const first = observers.at(-1)!
  first.notify(true)
  seek(timeline(), .17)
  first.notify(false)
  expect(first.disconnect).toHaveBeenCalledOnce()
  expect(body.dataset.state).toBe('complete')
  expect(owners(revealId)).toHaveLength(0)
  first.notify(true)
  fireEvent.click(screen.getByRole('radio', { name: '480 ms' }))
  expect(body.dataset.run).toBe('1')
  expect(owners(revealId)).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Xem lại' }))
  first.notify(false) // Already queued by the previous run, now disconnected.
  expect(body.dataset.state).toBe('running')
  expect(timeline().duration()).toBeCloseTo(.56)
  seek(timeline(), .24)
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua' }))
  expect(body.dataset.state).toBe('complete')
  expect(screen.getByTestId('motion-text').textContent).toBe(phrase)
  toggle(false)
  expect(onClose).toHaveBeenCalledOnce()
  toggle(true)
  expect(body.dataset.run).toBe('3')
  expect(timeline().duration()).toBeCloseTo(.56)
  fireEvent.keyDown(body, { key: 'Escape' })
  expect(panel.open).toBe(false)
  expect(document.activeElement).toBe(panel.querySelector('summary'))
  expect(changes.takeRecords()).toHaveLength(0)
  changes.disconnect()
  expect(owners(revealId)).toHaveLength(0)
})

function trail() {
  return screen.getByTestId('loading-path').querySelector<SVGPathElement>('[data-motion-trail]')!
}

describe('mountain path', () => {
  it('draws once and rests each 2.4s cycle, without rotating or changing the real load value', () => {
    const loading = (percent: number) => <LoadingScreen initial locale="vi" state={{
      ...active, loadPhase: 'transfer',
      loading: { basis: 'bytes', total: 100, loaded: percent, percent, completedItems: 0, totalItems: 1,
        generation: 1, phase: 'transferring', step: 'transfer', slow: null, assets: [], warningIds: [] },
    }} />
    const view = render(loading(7))
    const svg = screen.getByTestId('loading-path')
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    const path = trail()
    expect(path.getAttribute('pathLength')).toBe('1')
    expect(path.getAttribute('stroke-dasharray')).toBe('1')
    const line = timeline(loaderId)
    expect(line.repeat()).toBe(-1)
    expect(line.duration() + line.repeatDelay()).toBeCloseTo(2.4)
    seek(line, .725)
    expect(dash(path)).toBeCloseTo(.5)
    for (const seconds of [1.46, 1.8, 2.39]) {
      seek(line, seconds)
      expect(dash(path)).toBeCloseTo(0)
      expect(screen.getByTestId('loading-percent').textContent).toBe('7%')
    }
    seek(line, 2.4 + .725)
    expect(dash(path)).toBeCloseTo(.5)
    view.rerender(loading(61))
    expect(timeline(loaderId)).toBe(line)
    expect(trail()).toBe(path)
    expect(svg.style.transform).toBe('')
    expect(svg.querySelector('[transform],[style*="rotate"]')).toBeNull()
    expect(screen.getByTestId('loading-percent').textContent).toBe('61%')
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('61')
  })

  it('freezes offscreen and while paused, rejects late observers and releases every timeline', () => {
    const observers = watchVisibility()
    const mount = (state: MotionPolicy) => <StrictMode><LoaderMark state={state} /></StrictMode>
    const view = render(mount(active))
    const latest = observers.at(-1)!
    expect(owners(loaderId)).toHaveLength(0)
    latest.notify(true)
    const line = timeline(loaderId)
    seek(line, .63)
    const position = dash(trail())
    latest.notify(false)
    expect(line.paused()).toBe(true)
    view.rerender(mount({ ...active, paused: true }))
    latest.notify(true)
    expect(line.paused()).toBe(true)
    expect(dash(trail())).toBe(position)
    view.rerender(mount(active))
    expect(timeline(loaderId)).toBe(line)
    expect(line.paused()).toBe(false)
    expect(line.totalTime()).toBeCloseTo(.63)
    view.rerender(mount({ ...active, hidden: true }))
    expect(line.paused()).toBe(true)
    view.rerender(mount(active))
    view.unmount()
    for (const observer of observers) {
      expect(observer.disconnect).toHaveBeenCalledOnce()
      observer.notify(true)
    }
    act(() => gsap.ticker.tick())
    expect(owners(loaderId)).toHaveLength(0)
  })

  it('uses a full static drawing at rest and removes active offsets on reduced motion', () => {
    const view = render(<LoaderMark state={{ ...active, paused: true }} />)
    expect(owners(loaderId)).toHaveLength(0)
    expect(trail().style.strokeDashoffset).toBe('')
    view.rerender(<LoaderMark state={active} />)
    seek(timeline(loaderId), .32)
    expect(dash(trail())).toBeGreaterThan(0)
    view.rerender(<LoaderMark state={{ ...active, reducedMotion: true }} />)
    expect(owners(loaderId)).toHaveLength(0)
    expect(trail().style.strokeDashoffset).toBe('')
    expect(screen.getByTestId('loading-path').dataset.static).toBe('true')
  })
})
