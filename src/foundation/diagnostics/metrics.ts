import type { WebGLRenderer } from 'three'
import type { LoadState } from '../loading/loadState'
import type { RuntimeSnapshot } from '../runtime/types'
import { GpuTimer, type GpuSummary } from './gpuTimer'
import type { describeResources } from './resources'

export function measurementLocation(location: Pick<Location, 'origin' | 'pathname' | 'search'>, production: boolean) {
  const mode = new URLSearchParams(location.search).getAll('measure')
  return production && location.origin === 'http://127.0.0.1:4175' && location.pathname === '/foundation.html' &&
    mode.length === 1 && mode[0] === 'lab-active'
}

export function isMeasurementView() {
  return import.meta.env.PROD && typeof window !== 'undefined' && measurementLocation(window.location, true)
}

type Activity = Pick<RuntimeSnapshot, 'loadPhase' | 'lifecycle' | 'specimen' | 'mode' |
  'hidden' | 'paused' | 'reducedMotion' | 'pendingQuality' | 'hold' | 'journey' | 'quality'>

export function activeLab(state: Activity) {
  return state.loadPhase === 'ready' && state.lifecycle === 'ready' && state.specimen === 'lab' &&
    state.mode === 'explore' && !state.hidden && !state.paused && !state.reducedMotion &&
    !state.pendingQuality && !state.hold && !state.journey
}

// Proposed hint policy, not a measured hardware budget. A slow device takes
// longer to collect 12 intervals; it does not lose a window at two seconds.
const dismissed = new WeakSet<Document>()
export class SlowHint {
  private start: number | null = null
  private last: number | null = null
  private intervals = 0
  private consecutive = 0
  private shown = false

  dismiss(document: Document) {
    dismissed.add(document)
    this.clear()
  }

  clear() {
    this.start = this.last = null
    this.intervals = this.consecutive = 0
    this.shown = false
  }

  eligible(state: Activity, document: Document | undefined, measuring: boolean) {
    return !!document && !dismissed.has(document) && !measuring && state.quality === 'full' && activeLab(state)
  }

  get visible() { return this.shown }

  sample(now: number, eligible: boolean) {
    if (!eligible || !Number.isFinite(now) || now < 0) { this.clear(); return false }
    if (this.shown) return true
    if (this.last !== null && now <= this.last) this.clear()
    this.last = now
    if (this.start === null) { this.start = now; return false }
    const ms = now - this.start
    this.intervals++
    if (ms >= 2000 && this.intervals >= 12) {
      this.consecutive = this.intervals * 1000 < 30 * ms ? this.consecutive + 1 : 0
      this.start = now
      this.intervals = 0
      this.shown = this.consecutive === 2
    }
    return this.shown
  }
}

type Mark = number | null
type FileTiming = {
  url: string
  receivedBytes: number
  fromCache: boolean
  transferStartMs: Mark
  verifyStartMs: Mark
  verifiedMs: Mark
}

export class StartupTiming {
  private readonly files = new Map<string, FileTiming>()
  private readonly marks = {
    generation: 0, startMs: null as Mark, transferStartMs: null as Mark, verifyStartMs: null as Mark,
    decodeStartMs: null as Mark, compileStartMs: null as Mark, drawStartMs: null as Mark,
    firstDrawMs: null as Mark, usableMs: null as Mark,
  }

  // Record existing AssetSession boundaries. No fetches, progress or guessed
  // timestamps. The loader's broader transferMs also includes verification.
  observe(state: LoadState, now: number) {
    const marks = this.marks
    if (marks.startMs !== null && marks.generation !== state.generation) return
    marks.generation = state.generation
    marks.startMs ??= now
    for (const asset of state.assets) {
      const row = this.files.get(asset.id) ?? {
        url: asset.url, receivedBytes: 0, fromCache: false,
        transferStartMs: null, verifyStartMs: null, verifiedMs: null,
      }
      row.receivedBytes = asset.receivedBytes
      row.fromCache = asset.fromCache
      if (asset.status === 'transferring') {
        row.transferStartMs ??= now
        marks.transferStartMs ??= now
      }
      if (asset.status === 'verifying') {
        row.verifyStartMs ??= now
        marks.verifyStartMs ??= now
      }
      if (asset.status === 'complete') row.verifiedMs ??= now
      this.files.set(asset.id, row)
    }
    if (state.step === 'decode') marks.decodeStartMs ??= now
    if (state.step === 'compile') marks.compileStartMs ??= now
    if (state.step === 'draw') marks.drawStartMs ??= now
    if (state.phase === 'ready') marks.firstDrawMs ??= now
  }

  ready(now: number) {
    if (this.marks.firstDrawMs !== null) this.marks.usableMs ??= now
  }

  snapshot() {
    return { ...this.marks, files: Array.from(this.files.values(), row => ({ ...row })) }
  }
}

export type MeasurementSnapshot = Pick<RuntimeSnapshot, 'specimen' | 'quality' | 'materialVariant' |
  'inspectionLight' | 'inspectionDistance' | 'inspectionTarget' | 'assetCodec' | 'cameraPose' |
  'cameraProgress' | 'labStats'> & {
  version: 1
  timeOrigin: number
  nowMs: number
  cameraMatrix: number[]
  projectionMatrix: number[]
  cameraFov: number
  worldLights: { type: string; color: string; intensity: number; position: number[]; groundColor?: string }[]
  exposure: number
  viewport: { width: number; height: number; dpr: number; drawingWidth: number; drawingHeight: number }
  asset: { path: string; bytes: number; sha256: string; variant: string; codec: string; parseMs: number; transferMs: number }
  resources: ReturnType<typeof describeResources>
  renderer: { calls: number; triangles: number; geometries: number; textures: number; programs: number | null }
  heapBytes: number | null
  timing: ReturnType<StartupTiming['snapshot']>
}

export type MeasuredFrame = {
  timeMs: number
  progress: number
  calls: number
  triangles: number
  gpuMs: number | null
}

export type DrawProbe = { timer: GpuTimer; frame: MeasuredFrame }

/** Count all passes (including transmission), not merely the last render list.
 * Keep renderer frame IDs intact. Never change info policy outside this call. */
export function countFrame(renderer: Pick<WebGLRenderer, 'info'>, render: () => void, probe?: DrawProbe) {
  const info = renderer.info
  const previous = info.autoReset
  try {
    info.autoReset = false
    info.reset()
    if (probe) {
      probe.timer.draw(probe.frame, render)
      probe.frame.calls = info.render.calls
      probe.frame.triangles = info.render.triangles
    } else render()
  } finally { info.autoReset = previous }
}

export function summarizeFrames(frames: MeasuredFrame[]) {
  const intervalsMs = frames.slice(1).map((frame, i) => frame.timeMs - frames[i].timeMs)
  const ranked = [...intervalsMs].sort((a, b) => a - b)
  const percentile = (fraction: number) => ranked[Math.ceil(ranked.length * fraction) - 1] ?? null
  const startMs = frames[0]?.timeMs ?? null
  const endMs = frames.at(-1)?.timeMs ?? null
  const durationMs = startMs !== null && endMs !== null ? endMs - startMs : null
  return {
    startMs, endMs, durationMs, frameCount: frames.length, frames, intervalsMs,
    p50Ms: percentile(.5), p95Ms: percentile(.95),
    fps: durationMs && durationMs > 0 ? 1000 * intervalsMs.length / durationMs : null,
  }
}

type Phase = 'warmup' | 'active' | 'ambient'
type Segment = ReturnType<typeof summarizeFrames>

export type MeasurementReceipt = {
  version: 1
  status: 'complete' | 'error'
  reason: string | null
  before: MeasurementSnapshot
  after: MeasurementSnapshot | null
  warmup: Segment
  active: Segment
  ambient: Segment
  gpu: GpuSummary
  policy: string[]
}

type MeasureOptions = {
  gl: WebGL2RenderingContext
  before: MeasurementSnapshot
  snapshot: () => MeasurementSnapshot
}

const durations = { warmup: 3000, active: 20000, ambient: 20000 }
const drainMs = 1000

/** A finite consumer of the controller's one existing rAF. Adjacent segments
 * share an endpoint frame, so no time interval is lost or counted twice. */
export function collectFrameMetrics(options: MeasureOptions) {
  const frames: Record<Phase, MeasuredFrame[]> = { warmup: [], active: [], ambient: [] }
  const timer = new GpuTimer(options.gl)
  let phase: Phase = 'warmup'
  let start: Mark = null
  let last: Mark = null
  let ended: Mark = null
  let after: MeasurementSnapshot | null = null
  let settled = false
  let resolve!: (value: MeasurementReceipt) => void
  const result = new Promise<MeasurementReceipt>(done => { resolve = done })
  const deadline = setTimeout(() => finish('timeout'), 60000)

  function finish(reason: string | null) {
    if (settled) return
    settled = true
    clearTimeout(deadline)
    const gpu = timer.close()
    resolve({
      version: 1, status: reason ? 'error' : 'complete', reason, before: options.before, after, gpu,
      warmup: summarizeFrames(frames.warmup), active: summarizeFrames(frames.active),
      ambient: summarizeFrames(frames.ambient),
      policy: [
        'Raw monotonic visible rAF milliseconds from timeOrigin. Adjacent windows share one boundary frame, not intervals. Nearest rank. FPS = intervals per elapsed second.',
        'One lap: p = (1 - cos(2πt/20s))/2; stationary ambient at p=0. Same exposure and lab. Animation clocks retain their normal delta limit.',
        'One renderer.info reset before submission, autoReset disabled across every pass of the draw. No manual transmission multiplier.',
        'GPU elapsed query ms use asynchronous results only. Null when unavailable. The last queries have up to 1 s after sampling. No CPU or memory number represents GPU time or measured VRAM.',
      ],
    })
  }

  function tick(now: number, draw: (progress: number, probe: DrawProbe) => void) {
    if (settled) return
    if (!Number.isFinite(now) || now < 0 || (last !== null && now <= last)) return finish('invalid-raf')
    last = now
    if (ended !== null) {
      timer.collect()
      if (!timer.pending || now - ended >= drainMs) finish(null)
      return
    }
    start ??= now
    const elapsed = now - start
    const edge = elapsed >= durations[phase]
    const progress = phase === 'active' && !edge ? (1 - Math.cos(Math.PI * 2 * elapsed / durations.active)) / 2 : 0
    const frame: MeasuredFrame = { timeMs: now, progress, calls: 0, triangles: 0, gpuMs: null }
    try { draw(progress, { timer, frame }) }
    catch (error) { finish('draw-failed'); throw error }
    if (settled) return
    if (frame.calls < 1 || frame.triangles < 1) return finish('empty-draw')
    frames[phase].push(frame)
    if (frames[phase].length > 32768) return finish('sample-cap')
    if (!edge) return
    if (phase === 'active' && !frames.active.some(sample => sample.progress >= .95)) return finish('incomplete-path')
    if (phase === 'ambient') {
      ended = now
      try { after = options.snapshot() }
      catch { return finish('snapshot-failed') }
      if (!timer.pending) finish(null)
      return
    }
    phase = phase === 'warmup' ? 'active' : 'ambient'
    start = now
    frames[phase].push(frame)
  }

  return { result, tick, abort: (reason: string) => finish(reason) }
}
