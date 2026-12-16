import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { createLoader, createReveal, type MotionPolicy, type RevealState, type Rhythm } from './reveal'

// Runtime already arbitrates the user's motion preference, OS and visibility.
// Keep playback independent of unrelated renders and reading preferences.
export function useMotionPolicy({ paused, hidden, reducedMotion }: MotionPolicy) {
  const scope = useRef<HTMLDivElement>(null)
  const owner = useRef<ReturnType<typeof createReveal> | null>(null)
  const [state, setState] = useState<RevealState>({ phase: 'idle', run: 0 })

  useLayoutEffect(() => {
    if (!scope.current) return
    const reveal = createReveal(scope.current, setState)
    owner.current = reveal
    return () => {
      owner.current = null
      reveal.dispose()
    }
  }, [])
  useLayoutEffect(() => {
    owner.current?.update({ paused, hidden, reducedMotion })
  }, [paused, hidden, reducedMotion])

  const play = useCallback((rhythm: Rhythm) => owner.current?.play(rhythm), [])
  const finish = useCallback(() => owner.current?.finish(), [])
  return { scope, ...state, play, finish }
}

export function useLoaderMotion({ paused, hidden, reducedMotion }: MotionPolicy) {
  const scope = useRef<SVGSVGElement>(null)
  const owner = useRef<ReturnType<typeof createLoader> | null>(null)

  useLayoutEffect(() => {
    if (!scope.current) return
    const loader = createLoader(scope.current)
    owner.current = loader
    return () => {
      owner.current = null
      loader.dispose()
    }
  }, [])
  useLayoutEffect(() => {
    owner.current?.update({ paused, hidden, reducedMotion })
  }, [paused, hidden, reducedMotion])

  return scope
}
