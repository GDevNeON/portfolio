/** Pure runtime clocks. Timestamps are monotonic milliseconds; elapsed values are seconds. */
export type ClockState = Readonly<{
  lastNowMs: number | null
  cameraSeconds: number
  ambientSeconds: number
  cameraDeltaSeconds: number
  ambientDeltaSeconds: number
}>

export type ClockFlags = Readonly<{
  hidden?: boolean
  paused?: boolean
  reducedMotion?: boolean
  reading?: boolean
  menu?: boolean
  hold?: boolean
  controlFocused?: boolean
  /** False when the camera has neither a gesture tail nor an explicit orbit. */
  cameraActive?: boolean
}>

export function createClocks(ambientSeconds = 0): ClockState {
  return {
    lastNowMs: null,
    cameraSeconds: 0,
    ambientSeconds: Number.isFinite(ambientSeconds) ? Math.max(0, ambientSeconds) : 0,
    cameraDeltaSeconds: 0,
    ambientDeltaSeconds: 0,
  }
}

// Cap ordinary dropped frames, not the amount of time that counts as inactivity.
export function boundedFrameSeconds(seconds: number) {
  return Number.isFinite(seconds) ? Math.min(.05, Math.max(0, seconds)) : 0
}

// Reduced motion still permits explicit, stationary viewpoints.
export function cameraBlocked(flags: ClockFlags) {
  return Boolean(flags.hidden || flags.paused || flags.reading || flags.menu ||
    flags.hold || flags.controlFocused)
}

/** Ambient intensity multiplier; independent of both camera direction and quality. */
export function ambientRate(flags: ClockFlags): number {
  if (flags.hidden || flags.paused || flags.reducedMotion) return 0
  return flags.reading ? .25 : flags.menu ? .35 : 1
}

export function advanceClocks(previous: ClockState, nowMs: number, flags: ClockFlags = {}): ClockState {
  const rate = ambientRate(flags)
  const valid = Number.isFinite(nowMs) && nowMs >= 0

  // A new epoch starts with a zero-length frame. An out-of-order rAF timestamp
  // must not count the same interval twice after a more recent DOM event.
  const lastNowMs = rate === 0 || !valid ? null : Math.max(previous.lastNowMs ?? nowMs, nowMs)
  const elapsed = lastNowMs === null || previous.lastNowMs === null
    ? 0
    : boundedFrameSeconds((lastNowMs - previous.lastNowMs) / 1000)

  const cameraDeltaSeconds = cameraBlocked(flags) || flags.cameraActive === false ? 0 : elapsed
  const ambientDeltaSeconds = elapsed * rate

  return {
    lastNowMs,
    cameraSeconds: previous.cameraSeconds + cameraDeltaSeconds,
    ambientSeconds: previous.ambientSeconds + ambientDeltaSeconds,
    cameraDeltaSeconds,
    ambientDeltaSeconds,
  }
}
