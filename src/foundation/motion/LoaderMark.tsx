import type { RuntimeSnapshot } from '../runtime/types'
import { useLoaderMotion } from './useMotionPolicy'

// From the river mouth, over a low shoulder, into a shallow saddle and up
// the higher ridge. Keep the contour on paper throughout the drawing cycle.
const crossing = 'M6 174C50 175 78 156 97 154l12-13 7-2 14-26 6-8 7 12 7 3 9 12 16-12 17-10 ' +
  '10-15 8-3 14-20 11 1 12-19 13-15 7 9 7 3 10 21 13 9 10 21 16 8 12 14 9 1 9 9 34 11 27 4 ' +
  'Q456 165 512 153'

type Props = { state: Pick<RuntimeSnapshot, 'paused' | 'reducedMotion' | 'hidden'> }

export function LoaderMark({ state }: Props) {
  const trail = useLoaderMotion(state)
  const status = state.reducedMotion ? 'reduced' : state.paused || state.hidden ? 'paused' : 'running'
  return <svg ref={trail} data-testid="loading-path" data-state={status} className="loadingPath"
    data-static={state.paused || state.reducedMotion}
    aria-hidden="true" focusable="false" viewBox="0 0 520 228" fill="none"
    stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <g className="passContours">
      <path d="M28 162q34-10 56-29l15 2 29-35 10-8 13 6 13-15 28 27M140 146l-4-8 4-6-4-13
        M285 91l31-22 12 3 26 24m7-6 18-15 25 31 13 3 36 33 22 7 20 13M421 134l24 16 20 6"/>
      <path d="M193 115l42-21 25-44 7 12 6 2 12 27 14 6 23 32M260 50l-2 25 6 7-3 7 14 17
        M245 94l-19 25-25 10M265 98l5 17 14 9 8 14m-91-6-10 6-5 10-33 11"/>
      <path d="M33 182q72-28 139-9t98-3q50-23 91-12t89 16q26 4 60-5
        M5 196q45-11 81-8t72 11m136-21q49-21 100 2t97 8M119 194q44 17 98 12t98-14q30-5 64 4"/>
      <path d="M70 89q41-13 83-12t75-15m-108 6q40-11 74-8m153 2q25-4 40 0t58 0m-42 10q35 4 64-3"/>
      <path d={crossing} />
    </g>
    <path data-motion-trail="" className="passTrail" d={crossing} pathLength="1" strokeDasharray="1" strokeWidth="2.3"/>
    <path className="passTrail" strokeWidth="1.5" d="M88 179c44-5 65-4 98 6s66 7 82-1
      c20-11 2-15-16-16-42-1-49-10-16-14 24-3 26-8 8-12-11-2-10-5-1-7"/>
    <circle className="passTrail" cx="339" cy="41" r="16" strokeWidth="1.5"/>
  </svg>
}
