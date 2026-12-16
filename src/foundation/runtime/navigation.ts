import { boundedFrameSeconds, cameraBlocked, type ClockFlags } from './clocks'

export type NavigationState = Readonly<{
  progress: number
  target: number
  lastInputMs: number | null
}>

export type NavigationInput = Readonly<{
  /** Signed pixels from the viewport adapter. Positive means forward. */
  delta?: number
  /** Explicit previous/next viewpoint; never an inertial gesture. */
  step?: -1 | 1
  /** Explicit progress from a view control or the independent inspection orbit. */
  view?: number
}>

// Laboratory tuning, not a commitment to the production worlds' camera paths.
export const LAB_VIEWPOINTS = [0, .34, .68, 1] as const
export const JOURNEY_VIEWPOINTS = [0, .2, .5, .8, 1] as const
export const NAVIGATION_LIMITS = {
  pixels: 160,
  progressPerPixel: .00018,
  lead: .045,
  progressPerSecond: .12,
  tailMs: 900,
} as const

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value))
}

function normalize(progress: number) {
  return Number.isFinite(progress) ? clamp(progress) : 0
}

export function createNavigation(progress = 0): NavigationState {
  const position = normalize(progress)
  return { progress: position, target: position, lastInputMs: null }
}

function nearestView(progress: number, views: readonly number[]) {
  return views.reduce((nearest, view) =>
    Math.abs(view - progress) < Math.abs(nearest - progress) ? view : nearest)
}

/**
 * Event: call with deltaSeconds=0 to update the target without consuming a frame.
 * Frame: supply the clock's cameraDeltaSeconds, without a new input. Call also
 * on a blocking transition, even if no animation frames will fire while hidden.
 */
export function advanceNavigation(
  previous: NavigationState,
  nowMs: number,
  deltaSeconds: number,
  flags: ClockFlags,
  input?: NavigationInput,
  views: readonly number[] = LAB_VIEWPOINTS,
): NavigationState {
  const progress = normalize(previous.progress)
  if (cameraBlocked(flags) || !Number.isFinite(nowMs) || nowMs < 0) return createNavigation(progress)

  // Deliberate inspection is not scroll momentum. A mode change by itself
  // never jumps the visitor to a different view.
  const view = input?.view
  if (view !== undefined && Number.isFinite(view)) {
    return createNavigation(flags.reducedMotion ? nearestView(clamp(view), views) : view)
  }
  if (input?.step === 1) return createNavigation(views.find(p => p > progress) ?? 1)
  if (input?.step === -1) {
    return createNavigation(views.reduce<number>((p, v) => v < progress ? v : p, 0))
  }
  if (flags.reducedMotion) return createNavigation(progress)

  // Expiry uses real time, *not* the clamped integration interval. A slow
  // frame must neither replay stale travel nor snap to an expired target.
  const limits = NAVIGATION_LIMITS
  let { target, lastInputMs } = previous
  const low = Math.max(0, progress - limits.lead)
  const high = Math.min(1, progress + limits.lead)
  if (lastInputMs === null || !Number.isFinite(lastInputMs) || !Number.isFinite(target) ||
      nowMs - lastInputMs >= limits.tailMs) {
    target = progress
  } else {
    target = clamp(target, low, high)
  }

  const delta = input?.delta ?? 0
  if (Number.isFinite(delta) && delta !== 0) {
    const base = Math.sign(delta) === Math.sign(target - progress) ? target : progress
    const intent = base + clamp(delta, -limits.pixels, limits.pixels) * limits.progressPerPixel
    target = clamp(intent, low, high)
    lastInputMs = nowMs
  }

  if (lastInputMs === null || progress === target) return createNavigation(progress)
  const seconds = nowMs < lastInputMs ? 0 : boundedFrameSeconds(deltaSeconds)
  const distance = Math.abs(target - progress)
  const budget = limits.progressPerSecond * seconds
  if (distance <= .00005 && distance <= budget) return createNavigation(target)
  const travel = Math.min(budget, distance * -Math.expm1(-9 * seconds))
  return { progress: progress + Math.sign(target - progress) * travel, target, lastInputMs }
}

/** Only the current pose crosses a boundary, not a spring target out ahead of it. */
export function gateJourney(before: number, next: NavigationState, lab: boolean, annex: boolean) {
  const [, left, , right] = JOURNEY_VIEWPOINTS
  const forward = next.progress > before || next.target > before
  const back = next.progress < before || next.target < before
  if (!annex && forward && next.progress >= left) {
    return { navigation: createNavigation(left), blocked: 1 as const }
  }
  if (!lab && back && next.progress <= right) {
    return { navigation: createNavigation(right), blocked: -1 as const }
  }
  return { navigation: next, blocked: null }
}
