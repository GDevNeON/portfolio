import * as THREE from 'three'
import { AssetSession, type AssetManifestEntry, type LoadState } from '../loading/AssetSession'
import { SceneLoadCoordinator } from '../loading/SceneLoadCoordinator'
import { StudyCache } from '../loading/residency'
import { NetworkHints, RetryPayloads, transport } from '../loading/network'
import { studyFiles } from '../config/annexManifest'
import { journeyFov, journeyPose, prepareNeighbor } from '../lab/BoundaryStudy'
import type { CameraPose, Quality, RuntimeMode, RuntimeSnapshot } from './types'
import { advanceClocks, ambientRate, cameraBlocked, createClocks, type ClockFlags } from './clocks'
import { advanceNavigation, createNavigation, JOURNEY_VIEWPOINTS, type NavigationInput } from './navigation'
import { bindViewportInput } from './viewportInput'
import { RecoveryCoordinator, type FailureReason, type LifecycleStatus, type RecoveryAttempt } from './lifecycle'
import { LabScene } from '../lab/LabScene'
import { TypeInWorld } from '../lab/TypeInWorld'
import { AnchorBridge, type AnchorProjection } from './anchors'
import { applyMaterialVariant, type MaterialVariant } from '../lab/materialVariants'
import { ResourcePool } from './ResourcePool'
import { prepareQualitySwap } from './quality'
import { labAsset } from '../config/labManifest'
import {
  activeLab, collectFrameMetrics, countFrame, isMeasurementView, SlowHint, StartupTiming,
  type DrawProbe, type MeasurementReceipt, type MeasurementSnapshot,
} from '../diagnostics/metrics'
import { describeResources, readHeap } from '../diagnostics/resources'

const centers: Record<string, number> = { rock_cluster: -3.4, crystal_cluster: -1.25, carved_fragment: 1.2, organic_segment: 3.4 }
const overviewDistance = { near: 8, far: 12 }
const notificationInterval = 200
const tracerUrl = '/foundation/lab/tracer.geometry.json'
const tracerAsset: AssetManifestEntry = {
  id: tracerUrl, url: tracerUrl, hash: null, variant: 'geometry', required: true, sceneIds: ['tracer'],
}

/**
 * Three's compileAsync has no signal: its timer can outlive the materials it
 * queries. Use the same renderer compiler, then wait on the public GL handles
 * in renderer.info until link completion. No second animation loop.
 */
export async function compileForDraw(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, signal: AbortSignal,
) {
  signal.throwIfAborted()
  // A render-only backend compiles synchronously in draw, which is also checked.
  if (!renderer.compile) return
  const gl = renderer.getContext()
  if (gl.isContextLost()) throw new Error('Context lost before compile')
  renderer.compile(scene, camera)
  const programs = (renderer.info.programs ?? []).map(item => item.program as WebGLProgram)
  if (!programs.length || programs.some(program => !program)) throw new Error('No compiled shader program')
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  await new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const finish = (error?: unknown) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      if (error === undefined) resolve()
      else reject(error)
    }
    const cancel = () => finish(signal.reason)
    function check() {
      try {
        signal.throwIfAborted()
        if (gl.isContextLost()) throw new Error('Context lost during compile')
        if (parallel && programs.some(program => !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))) {
          timer = setTimeout(check, 16)
          return
        }
        // Without KHR, querying LINK_STATUS blocks until the driver finishes.
        if (programs.some(program => !gl.getProgramParameter(program, gl.LINK_STATUS))) {
          throw new Error('Shader link failed')
        }
        finish()
      } catch (error) { finish(error) }
    }
    signal.addEventListener('abort', cancel, { once: true })
    check()
  })
}

function poseAt(state: RuntimeSnapshot, progress: number): CameraPose {
  if (state.journey) return journeyPose(progress)
  if (state.specimen === 'tracer') return { position: [3 - progress * 5, 2, 5], target: [0, 0, 0] }
  const x = centers[state.inspectionTarget] ?? 0
  const near = state.inspectionDistance === 'near'
  const radius = state.inspectionTarget === 'all' ? overviewDistance[state.inspectionDistance] : (near ? 3.8 : 6)
  const angle = progress * Math.PI
  return {
    position: [x + Math.sin(angle) * radius, 1.3 + radius * .2, Math.cos(angle) * radius],
    target: [x, 1.3, 0],
  }
}

export class RuntimeController {
  private readonly network = new NetworkHints(() => this.publish({}))
  private interrupted: unknown
  private retryPayloads: RetryPayloads | null = null
  private snapshot: RuntimeSnapshot = {
    lifecycle: 'idle', failureReason: null, retryFailed: false, network: this.network.snapshot,
    version: 1, sceneId: 'A02', cameraProgress: 0,
    cameraPose: { position: [3, 2, 5], target: [0, 0, 0] },
    ambientSeconds: 0, quality: 'full', pendingQuality: null, qualityError: null,
    mode: 'explore', hidden: false, hold: false, paused: false, reducedMotion: false,
    journey: null, loading: null, loadPhase: 'transfer', readingAnchor: null, completedItems: 0, totalItems: 0, error: null,
    specimen: 'lab', labStats: null, anchorStudy: false, slowHint: false,
    materialVariant: 'authored-pbr', inspectionTarget: 'all', inspectionDistance: 'far', inspectionLight: 'lit', assetCodec: 'baseline', orbiting: false,
  }
  private listeners = new Set<() => void>()
  private renderer: THREE.WebGLRenderer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
  private geometry: THREE.BufferGeometry | null = null
  private material: THREE.Material | null = null
  private observer: ResizeObserver | null = null
  private readonly recovery = new RecoveryCoordinator(
    attempt => this.prepare(attempt), status => this.transition(status),
  )
  private activeLoad: AssetSession | null = null
  private rendererCreates = 0
  private rendererReleases = 0
  private qualityRequest: AbortController | null = null
  private qualityInFlight = 0
  private host: HTMLElement | null = null
  private lab: LabScene | null = null
  private readonly anchors = new AnchorBridge()
  private lastAnchor: AnchorProjection | null = null
  private worldType: TypeInWorld | null = null
  private readonly cache = new StudyCache(studyFiles())
  private journey: SceneLoadCoordinator | null = null
  private savedLabProgress: number | null = null
  private restoreBoundary = false
  private readonly labStats = new WeakMap<LabScene, NonNullable<RuntimeSnapshot['labStats']>>()
  private keyLight: THREE.DirectionalLight | null = null
  private motionQuery: MediaQueryList | null = null
  private motionOverride: boolean | null = null
  private pool = new ResourcePool()
  private input: ReturnType<typeof bindViewportInput> | null = null
  private clocks = createClocks()
  private presentedClocks = this.clocks
  private presentedProgress = 0
  private navigation = createNavigation()
  private frame: number | null = null
  private frameCount = 0
  private lastNotification = -Infinity
  private viewport = { width: 0, height: 0 }
  private readonly slow = new SlowHint()
  private readonly measuringView = isMeasurementView()
  private measurement: ReturnType<typeof collectFrameMetrics> | null = null
  private timing: StartupTiming | null = null

  constructor(specimen: 'tracer' | 'lab' = 'lab') {
    this.snapshot.specimen = specimen
    this.snapshot.cameraPose = poseAt(this.snapshot, 0)
  }

  getSnapshot = () => this.snapshot
  subscribeAnchor = this.anchors.subscribe
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private get activeLab() { return this.journey ? this.journey.lab : this.lab }

  private statsFor(lab: LabScene | null) {
    if (!lab) return null
    const previous = this.labStats.get(lab)
    if (previous) return previous
    const stats = lab.getStats()
    this.labStats.set(lab, stats)
    return stats
  }

  private live(state: RuntimeSnapshot) {
    const { progress } = this.navigation
    const journey = this.journey?.snapshot ?? (this.savedLabProgress === null ? null : state.journey)
    const current = { ...state, journey, network: this.network.snapshot }
    current.slowHint = this.slow.visible && this.slow.eligible(current, this.host?.ownerDocument, this.measuringView)
    if (this.journey) current.labStats = this.statsFor(this.journey.lab)
    return { ...current, cameraProgress: progress, cameraPose: poseAt(current, progress), ambientSeconds: this.clocks.ambientSeconds }
  }

  private publish(patch: Partial<RuntimeSnapshot>, redraw = false) {
    this.snapshot = this.live({ ...this.snapshot, ...patch })
    if (!this.slow.eligible(this.snapshot, this.host?.ownerDocument, this.measuringView)) this.slow.clear()
    if (this.measurement && (redraw || !activeLab(this.snapshot) || this.snapshot.orbiting)) {
      this.measurement.abort('state-changed')
    }
    if (redraw && this.ready) {
      try { this.draw(true) }
      catch { this.drawingFailed(); return }
    }
    // A first frame and a quality trial become public only on acceptance.
    this.anchors.publish(this.ready && !this.snapshot.hidden ? this.lastAnchor : null)
    this.schedule()
    this.listeners.forEach(fn => fn())
  }

  private get ready() {
    return this.snapshot.lifecycle === 'ready' && !!this.renderer && !!(this.lab || this.journey || this.geometry)
  }

  private get flags(): ClockFlags {
    const { hidden, paused, reducedMotion, mode, hold, orbiting } = this.snapshot
    return {
      hidden, paused, reducedMotion, reading: mode === 'reading', menu: mode === 'menu',
      hold: hold || !!(this.journey && (this.snapshot.pendingQuality || this.journey.busy)),
      cameraActive: orbiting || this.navigation.progress !== this.navigation.target,
    }
  }

  mount(host: HTMLElement) {
    if (this.host) this.dispose()
    this.host = host
    this.frameCount = 0
    this.network.connect(host.ownerDocument.defaultView)
    host.ownerDocument.addEventListener('visibilitychange', this.visibilityChanged)
    this.snapshot = {
      ...this.snapshot, hidden: host.ownerDocument.hidden, reducedMotion: this.syncMotionQuery(),
    }
    this.input = bindViewportInput(host, {
      enabled: () => this.ready && !cameraBlocked(this.flags),
      reduced: () => this.snapshot.reducedMotion,
      move: this.move,
      cancel: this.cancelTravel,
    })
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(host)
    void this.recovery.load()
  }

  retry() {
    // Manual and automatic attempts share the same pending promise. Cancelling
    // the queued hint is safe only before an attempt, not when joining it.
    if (this.recovery.state.lifecycle === 'failed') this.network.cancel(this)
    return this.recovery.retry()
  }

  private transition(status: LifecycleStatus) {
    const phase = status.lifecycle
    if (phase === 'failed' && status.failureReason === 'asset-load') {
      const interrupted = this.network.failed(this, this.interrupted, () => { void this.recovery.retry() })
      if (!interrupted) this.retryPayloads = null
    } else if (phase !== 'recovering') {
      if (phase === 'ready') this.network.complete(this)
      else this.network.cancel(this)
      this.retryPayloads = null
    }
    this.interrupted = undefined
    const last = this.activeLoad?.snapshot ?? this.snapshot.loading
    this.activeLoad?.dispose()
    this.activeLoad = null
    if (phase === 'ready') {
      this.timing?.ready(performance.now())
      this.journey?.activate(this.restoreBoundary)
      this.restoreBoundary = false
      this.publish({ ...status, loading: last, loadPhase: 'ready', labStats: this.statsFor(this.activeLab), error: null })
      return
    }

    const failed = phase === 'failed' || phase === 'context-lost'
    this.cancelQuality()
    if (failed) {
      // Progress notifications during recovery must not erase an outstanding hold.
      this.restoreBoundary ||= this.journey?.snapshot.blocked ?? false
      // The last draw may have thrown after the clocks advanced. Never restore
      // that unpresented tick or a queued gesture. Reading/pause remain live.
      this.navigation = createNavigation(this.presentedProgress)
      this.clocks = this.presentedClocks
    }
    this.suspend()
    this.releaseScene()
    if (phase === 'idle' || phase === 'disposed') {
      if (this.savedLabProgress !== null) this.navigation = createNavigation(this.savedLabProgress)
      this.savedLabProgress = null
      this.restoreBoundary = false
      this.cache.clear()
    }
    if (phase === 'failed') this.releaseRenderer()
    const loading: LoadState | null = failed && last
      ? Object.freeze({ ...last, phase: 'error', slow: null }) : null
    const next: Partial<RuntimeSnapshot> = {
      ...status, orbiting: false, labStats: null, loading,
      completedItems: loading?.completedItems ?? 0, totalItems: loading?.totalItems ?? 0,
      loadPhase: failed ? 'error' : 'transfer', error: failed ? 'Cảnh gặp sự cố khi mở' : null,
    }
    if (phase === 'disposed') this.snapshot = this.live({ ...this.snapshot, ...next })
    else this.publish(next)
  }

  private prepareRenderer(host: HTMLElement) {
    // Three restores its own context first. A manual retry before restoration
    // instead retires the lost canvas; its late events no longer own this host.
    if (this.renderer?.getContext().isContextLost()) this.releaseRenderer()
    if (!this.renderer) {
      const canvas = host.ownerDocument.createElement('canvas')
      const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
      if (!context) return false
      try {
        this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true })
      } catch {
        // Only this new, unattached canvas is ours. No renderer was returned.
        canvas.remove()
        if (!context.isContextLost()) context.getExtension('WEBGL_lose_context')?.loseContext()
        return false
      }
      this.rendererCreates++
      canvas.setAttribute('role', 'img')
      canvas.setAttribute('aria-labelledby', 'study-heading')
      canvas.addEventListener('webglcontextlost', this.contextLost)
      canvas.addEventListener('webglcontextrestored', this.contextRestored)
      host.append(canvas)
    }
    this.renderer.setClearColor('#243b3a')
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.setPixelRatio(Math.min(host.ownerDocument.defaultView?.devicePixelRatio ?? 1, 1.5))
    const light = new THREE.DirectionalLight('#ffdb9c', 3)
    light.position.set(3, 5, 2)
    this.keyLight = light
    this.scene.add(new THREE.HemisphereLight('#fff4d5', '#283d46', 2), light)
    return true
  }

  private async prepare(attempt: RecoveryAttempt): Promise<FailureReason | null> {
    const { signal, current } = attempt
    const { specimen, quality, assetCodec } = this.snapshot
    let stage: FailureReason = 'asset-load'
    try {
      const restoringJourney = this.savedLabProgress !== null
      const manifest = restoringJourney ? SceneLoadCoordinator.manifest(quality, this.navigation.progress)
        : specimen === 'lab' ? LabScene.manifest(quality, assetCodec) : [tracerAsset]
      const timing = this.timing = this.measuringView && !restoringJourney && specimen === 'lab'
        ? new StartupTiming() : null
      const report = (loading: LoadState) => {
        // The coordinator publishes both terminal states atomically with the lifecycle.
        if (!current()) return
        timing?.observe(loading, performance.now())
        if (loading.phase === 'ready' || loading.phase === 'error') return
        this.publish({
          loading, loadPhase: loading.percent === 100 ? 'preparing' : 'transfer',
          completedItems: loading.completedItems, totalItems: loading.totalItems,
        })
      }
      const progress = new AssetSession(manifest, attempt, report)
      this.activeLoad = progress
      report(progress.snapshot)
      if (!current()) return null

      stage = 'webgl-unavailable'
      if (!this.host || !this.prepareRenderer(this.host) || !this.renderer) return stage
      const renderer = this.renderer
      stage = 'asset-load'
      const transferred = () => {
        if (current() && !progress.decoding()) throw new Error('Required transfer missing')
      }
      if (restoringJourney) {
        const journey = this.createJourney(quality, this.navigation.progress)
        this.journey = journey
        await journey.loadVisible(signal, progress)
        if (!current()) { journey.dispose(); return null }
        this.scene.add(journey.root)
      } else if (specimen === 'lab') {
        // Only the multipart decoder has separate prerequisites. The study's
        // two real sections already own a bounded cache; never duplicate it.
        if (assetCodec === 'draco') this.retryPayloads ??= new RetryPayloads(LabScene.manifest(quality, assetCodec))
        else this.retryPayloads = null
        const lab = await LabScene.load(quality, {
          signal, pool: this.pool, progress, network: this.network,
          cachedBytes: this.retryPayloads ?? undefined,
          remember: this.retryPayloads?.remember ?? this.cache.remember,
        }, transferred, assetCodec)
        if (!current()) { lab.dispose(); return null }
        this.lab = lab
        this.scene.add(lab.root)
        applyMaterialVariant(lab.root, this.snapshot.materialVariant)
      } else {
        progress.begin(tracerUrl)
        signal.throwIfAborted()
        const read = transport(signal, this.network)
        const response = await read(() => fetch(tracerUrl, { signal }))
        signal.throwIfAborted()
        if (!response.ok) { progress.fail(tracerUrl); return stage }
        const data = await read(() => response.json()) as { positions: number[]; indices: number[] }
        signal.throwIfAborted()
        progress.complete(tracerUrl)
        transferred()
        if (!current()) return null
        if (!Array.isArray(data.positions) || !Array.isArray(data.indices) ||
          !data.positions.length || data.positions.length % 3 || !data.indices.length || data.indices.length % 3 ||
          !data.positions.every(Number.isFinite) ||
          !data.indices.every(i => Number.isInteger(i) && i >= 0 && i < data.positions.length / 3)) {
          throw new Error('Invalid geometry')
        }
        this.geometry = new THREE.BufferGeometry()
        this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3))
        this.geometry.setIndex(data.indices)
        this.geometry.computeVertexNormals()
        this.material = new THREE.MeshStandardMaterial({ color: '#68a69e', roughness: .48, metalness: .1 })
        this.scene.add(new THREE.Mesh(this.geometry, this.material))
      }
      stage = 'render'
      if (!progress.preparing()) throw new Error('Decode incomplete')
      if (!current()) return null
      this.sizeViewport()
      this.prepareStudy(this.activeLab)
      await compileForDraw(renderer, this.scene, this.camera, signal)
      if (!current()) return null
      if (!progress.compiled()) throw new Error('Compile incomplete')
      if (!current()) return null
      this.draw(true)
      if (!progress.drawn()) throw new Error('Frame incomplete')
      return null
    } catch (error) {
      if (!current()) return null
      if (stage === 'asset-load') this.interrupted = error
      if (stage === 'asset-load' && specimen === 'tracer') this.activeLoad?.fail(tracerUrl)
      this.activeLoad?.fail()
      return this.renderer?.getContext().isContextLost() ? 'context-lost' : stage
    }
  }

  /** One owner for ambient, bounded camera travel and the explicit inspection orbit. */
  private schedule() {
    const flags = this.flags
    const win = this.host?.ownerDocument.defaultView
    if (!win || !this.ready || !ambientRate(flags) || !(this.lab || this.journey || flags.cameraActive)) {
      this.cancelFrame()
    } else if (this.frame === null) {
      const generation = this.recovery.generation
      const id = win.requestAnimationFrame(now => {
        if (this.frame === id && generation === this.recovery.generation) this.tick(now)
      })
      this.frame = id
    }
  }

  private cancelFrame() {
    if (this.frame !== null) this.host?.ownerDocument.defaultView?.cancelAnimationFrame(this.frame)
    this.frame = null
  }

  private tick = (now: number) => {
    this.frame = null
    const flags = this.flags
    if (!this.ready || !ambientRate(flags)) return
    const before = this.navigation.progress
    if (this.measurement) {
      // The clock and RAF still have a single owner. Record raw callback time,
      // not the ordinary bounded animation delta, and never publish per sample.
      if (!this.canMeasure() || !this.visibleCanvas(true)) {
        this.measurement.abort('not-visible-or-active')
      } else {
        this.clocks = advanceClocks(this.clocks, now, flags)
        try {
          this.measurement.tick(now, (progress, probe) => {
            this.navigation = createNavigation(progress)
            this.draw(before !== progress, this.lab, probe)
          })
        } catch { this.drawingFailed(); return }
      }
      this.schedule()
      return
    }
    this.clocks = advanceClocks(this.clocks, now, flags)
    const dt = this.clocks.cameraDeltaSeconds
    const orbit = this.snapshot.orbiting
    if (flags.cameraActive) {
      // Stop at the back instead of wrapping across the scene.
      const input = orbit ? { view: Math.min(1, before + dt * .025) } : undefined
      const next = advanceNavigation(this.navigation, now, dt, flags, input, this.journey ? JOURNEY_VIEWPOINTS : undefined)
      this.navigation = this.journey?.move(before, next) ?? next
    }
    const { progress, target } = this.navigation
    const completedOrbit = orbit && progress === 1
    try { this.draw(before !== progress) }
    catch { this.drawingFailed(); return }

    // Keep useSyncExternalStore stable during ambience. While moving, update the
    // slider at most five times a second and always flush the final position.
    const settled = !orbit && progress === target
    const eligible = this.slow.eligible(this.snapshot, this.host?.ownerDocument, this.measuringView)
    const hintChanged = this.slow.sample(now, eligible && (this.slow.visible || this.visibleCanvas(false))) !== this.snapshot.slowHint
    if (hintChanged || completedOrbit || (this.snapshot.cameraProgress !== progress &&
      (settled || now - this.lastNotification >= notificationInterval))) {
      this.lastNotification = now
      this.publish({ orbiting: orbit && !completedOrbit })
    } else {
      this.schedule()
    }
  }

  private clearTravel() {
    this.navigation = createNavigation(this.navigation.progress)
    this.clocks = { ...this.clocks, cameraDeltaSeconds: 0 }
  }

  private cancelTravel = () => {
    if (!this.flags.cameraActive && this.navigation.progress === this.snapshot.cameraProgress) return
    this.clearTravel()
    this.publish({ orbiting: false })
  }

  private suspend() {
    this.cancelFrame()
    this.input?.reset()
    this.clearTravel()
    this.lastNotification = -Infinity
    this.clocks = { ...this.clocks, lastNowMs: null, ambientDeltaSeconds: 0 }
  }

  private move = (input: NavigationInput) => {
    if (this.measurement) {
      this.measurement.abort('manual-input')
      return false
    }
    const flags = this.flags
    if (!this.ready || cameraBlocked(flags)) return false
    const { progress } = this.navigation
    const direction = input.delta ?? input.step ?? 0
    if (!Number.isFinite(direction) || (input.view !== undefined && !Number.isFinite(input.view))) return false
    if ((direction < 0 && progress === 0) || (direction > 0 && progress === 1)) {
      this.cancelTravel()
      return false
    }
    const direct = input.view !== undefined || input.step !== undefined
    if (!direct && (!direction || flags.reducedMotion)) return false
    const next = advanceNavigation(this.navigation, performance.now(), 0, flags, input,
      this.journey ? JOURNEY_VIEWPOINTS : undefined)
    this.navigation = this.journey?.move(progress, next) ?? next
    if (direct || this.journey?.snapshot.blocked) {
      this.clearTravel()
      this.publish({ orbiting: false }, true)
    } else if (this.snapshot.orbiting) {
      this.publish({ orbiting: false })
    } else {
      this.schedule()
    }
    return true
  }

  setView(view: number) {
    if (!Number.isFinite(view)) return
    this.input?.reset()
    this.move({ view })
  }

  stepView(step: -1 | 1) {
    this.input?.reset()
    this.move({ step })
  }

  setOrbit(orbiting: boolean) {
    if (this.savedLabProgress !== null) return
    if (orbiting && (!this.ready || cameraBlocked(this.flags) || this.snapshot.reducedMotion || this.navigation.progress === 1)) return
    this.input?.reset()
    this.clearTravel()
    this.publish({ orbiting })
  }

  setMode(mode: RuntimeMode, anchor: string | null = null) {
    const readingAnchor = mode === 'reading' ? anchor : null
    if (mode === this.snapshot.mode && readingAnchor === this.snapshot.readingAnchor) return
    this.input?.reset()
    this.clearTravel()
    this.publish({ mode, readingAnchor, orbiting: false })
  }

  setHold(hold: boolean) {
    if (hold === this.snapshot.hold) return
    this.input?.reset()
    this.clearTravel()
    this.publish({ hold, orbiting: false })
  }

  setPaused(paused: boolean) {
    if (paused === this.snapshot.paused) return
    this.suspend()
    this.publish({ paused, orbiting: false })
  }

  setReducedMotion(value: boolean | null) {
    this.motionOverride = value
    this.motionChanged()
  }

  private syncMotionQuery() {
    if (this.motionOverride !== null || !this.host) {
      this.motionQuery?.removeEventListener('change', this.motionChanged)
      this.motionQuery = null
    } else if (!this.motionQuery) {
      this.motionQuery = this.host.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null
      this.motionQuery?.addEventListener('change', this.motionChanged)
    }
    return this.motionOverride ?? this.motionQuery?.matches ?? false
  }

  private motionChanged = () => {
    const reducedMotion = this.syncMotionQuery()
    if (reducedMotion === this.snapshot.reducedMotion) return
    this.suspend()
    this.publish({ reducedMotion, orbiting: false })
  }

  private visibilityChanged = () => {
    const hidden = this.host?.ownerDocument.hidden ?? true
    if (hidden === this.snapshot.hidden) return
    this.suspend()
    this.publish({ hidden, orbiting: false }, !hidden && this.snapshot.anchorStudy && !this.journey && !!this.lab)
  }

  /** A decoration toggle, not a camera command. Also usable while paused. */
  setAnchorStudy(enabled: boolean) {
    if (!this.ready || this.snapshot.hidden || this.journey || !this.lab?.readingSurface) return false
    if (enabled !== this.snapshot.anchorStudy) this.publish({ anchorStudy: enabled }, true)
    return this.ready && this.snapshot.anchorStudy === enabled
  }

  setSpecimen(specimen: 'tracer' | 'lab') {
    if (this.savedLabProgress !== null || specimen === this.snapshot.specimen) return
    this.cache.clear()
    this.navigation = createNavigation()
    this.presentedProgress = 0
    this.snapshot = { ...this.snapshot, specimen }
    if (this.host) void this.recovery.load()
    else this.publish({ orbiting: false, labStats: null, loadPhase: 'transfer' })
  }

  private createJourney(quality: Quality, progress: number) {
    return new SceneLoadCoordinator(quality, progress, {
      cache: this.cache, pool: this.pool, material: this.snapshot.materialVariant, network: this.network,
      barrier: direction => this.input?.barrier(direction),
      prepare: (root, signal, compiled) => {
        const renderer = this.renderer
        if (!renderer) throw new Error('No renderer for adjacent study')
        return prepareNeighbor(renderer, this.scene, root, signal, compileForDraw, compiled)
      },
      notify: (owner, redraw) => {
        if (this.journey === owner && this.ready) this.publish({}, redraw)
      },
    })
  }

  /** An opt-in camera track. Entering never reloads the already displayed lab. */
  async setJourney(enabled: boolean): Promise<boolean> {
    const state = this.snapshot
    if (!this.ready || cameraBlocked(this.flags) || state.specimen !== 'lab' ||
      state.assetCodec !== 'baseline' || state.pendingQuality) return false
    if (enabled === !!this.journey) return true
    this.input?.clearBarrier()
    this.clearTravel()
    if (enabled) {
      if (!this.lab) return false
      const journey = this.createJourney(state.quality, 0)
      this.savedLabProgress = this.presentedProgress
      this.navigation = createNavigation()
      journey.adopt(this.lab)
      this.lab = null
      this.scene.add(journey.root)
      this.journey = journey
      journey.activate()
    } else {
      const journey = this.journey
      if (!journey || this.savedLabProgress === null) return false
      if (!journey.lab && !await journey.prepareExit()) return false
      if (this.journey !== journey || !this.ready || cameraBlocked(this.flags)) return false
      this.lab = journey.takeLab()
      this.scene.add(this.lab.root)
      this.journey = null
      this.navigation = createNavigation(this.savedLabProgress)
      this.savedLabProgress = null
    }
    this.publish({ orbiting: false, labStats: this.statsFor(this.activeLab) }, true)
    return this.ready
  }

  retryJourney() {
    if (this.ready && !this.snapshot.pendingQuality) this.journey?.retry()
  }

  private async setJourneyQuality(previous: SceneLoadCoordinator, quality: Quality) {
    const renderer = this.renderer
    if (!this.ready || !renderer || previous.busy) return false
    if (quality === this.snapshot.quality && !this.qualityRequest && !this.snapshot.qualityError) return true
    this.cancelQuality()
    if (quality === this.snapshot.quality) {
      previous.activate()
      this.publish({ pendingQuality: null, qualityError: null })
      return true
    }

    const generation = this.recovery.generation
    const request = new AbortController()
    const current = () => this.qualityRequest === request && this.recovery.generation === generation
    const blocked = previous.snapshot.blocked
    this.qualityRequest = request
    this.qualityInFlight++
    this.clearTravel()
    this.input?.reset()
    // Invalidate both old transfers before allowing a new variant to compete
    // for network leases. Its visible roots stay intact until the trial draw.
    previous.suspend()
    this.publish({ pendingQuality: quality })
    let committed = false
    let qualityError: string | null = null
    try {
      committed = await prepareQualitySwap({
        signal: request.signal,
        isCurrent: current,
        load: async signal => {
          const candidate = this.createJourney(quality, this.navigation.progress)
          try { await candidate.loadVisible(signal); return candidate }
          catch (error) { candidate.dispose(); throw error }
        },
        validate: async (candidate, signal) => {
          if (candidate.lab) {
            const stats = candidate.lab.getStats()
            const expected = labAsset(quality)
            if (stats.meshes !== expected.meshes || stats.skins !== expected.skins ||
              stats.mappedMaterials !== stats.meshes || !stats.triangles) throw new Error('Incomplete laboratory variant')
          }
          await prepareNeighbor(renderer, this.scene, candidate.root, signal, compileForDraw, () => {})
        },
        commit: candidate => {
          previous.root.visible = false
          candidate.takeDetailFrom(previous)
          this.scene.add(candidate.root)
          try {
            this.draw(false, candidate.lab)
            if (!current()) throw new Error('Superseded quality trial')
          } catch (error) {
            previous.takeDetailFrom(candidate)
            candidate.root.removeFromParent()
            previous.root.visible = true
            if (this.journey === previous && !renderer.getContext().isContextLost()) this.draw(false)
            throw error
          }
          this.journey = candidate
          candidate.activate(blocked)
          this.snapshot = this.live({ ...this.snapshot, quality, pendingQuality: null })
        },
      }) === 'committed'
    } catch {
      qualityError = 'Không đổi được mức chi tiết. Cảnh đang xem vẫn dùng được.'
    } finally {
      this.qualityInFlight--
    }
    if (committed) previous.dispose()
    if (!current()) return false
    this.qualityRequest = null
    if (!committed) previous.activate()
    this.publish({ pendingQuality: null, qualityError })
    return committed
  }

  private cancelQuality() {
    const pending = this.qualityRequest
    this.qualityRequest = null
    pending?.abort()
    this.snapshot = { ...this.snapshot, pendingQuality: null, qualityError: null }
  }

  async setQuality(quality: Quality): Promise<boolean> {
    if (quality !== 'full' && quality !== 'low') return false
    if (this.journey) return this.setJourneyQuality(this.journey, quality)
    if (quality === this.snapshot.quality && !this.qualityRequest && !this.snapshot.qualityError) return true

    // Re-selecting the displayed version supersedes a pending request without a second transfer.
    this.cancelQuality()
    const assetCodec = quality === 'low' ? 'baseline' : this.snapshot.assetCodec
    if (!this.host || this.snapshot.specimen === 'tracer' || quality === this.snapshot.quality) {
      this.publish({ quality, assetCodec })
      return true
    }

    const previous = this.lab
    const renderer = this.renderer
    if (!this.ready || !previous || !renderer) return false
    const generation = this.recovery.generation
    const request = new AbortController()
    const current = () => this.qualityRequest === request && this.recovery.generation === generation
    this.qualityRequest = request
    this.qualityInFlight++
    this.publish({ pendingQuality: quality })

    let committed = false
    let qualityError: string | null = null
    let labStats: RuntimeSnapshot['labStats'] = null
    try {
      committed = await prepareQualitySwap({
        signal: request.signal,
        isCurrent: current,
        load: signal => LabScene.load(quality, { signal, pool: this.pool, remember: this.cache.remember }, () => {}, assetCodec),
        validate: candidate => {
          const expected = labAsset(assetCodec === 'draco' ? 'draco' : quality)
          labStats = candidate.getStats()
          if (labStats.meshes !== expected.meshes || labStats.skins !== expected.skins ||
            labStats.mappedMaterials !== expected.meshes || !(labStats.triangles > 0)) {
            throw new Error('Incomplete laboratory variant')
          }
        },
        commit: candidate => {
          // Sample the live state, not a pose or preference captured before the transfer.
          applyMaterialVariant(candidate.root, this.snapshot.materialVariant)
          const next = this.live({ ...this.snapshot, quality, assetCodec, labStats, pendingQuality: null })
          this.trialFrame(previous, candidate, renderer, current)
          this.lab = candidate
          this.snapshot = next
        },
      }) === 'committed'
    } catch {
      qualityError = 'Không đổi được mức chi tiết. Cảnh đang xem vẫn dùng được.'
    } finally {
      this.qualityInFlight--
    }

    // A new request can begin in the microtask after the synchronous hand-off.
    if (committed) previous.dispose()
    if (!current()) return false
    this.qualityRequest = null
    this.publish({ pendingQuality: null, qualityError })
    return committed
  }

  private trialFrame(previous: LabScene, candidate: LabScene, renderer: THREE.WebGLRenderer, current: () => boolean) {
    const context = renderer.getContext()
    if (context.isContextLost()) throw new Error('Context lost')
    const frame = renderer.info.render.frame
    this.scene.add(candidate.root)
    previous.root.visible = false
    try {
      // Same canvas, camera and lighting. No await before either acceptance or rollback.
      this.draw(false, candidate)
      const stats = renderer.info.render
      if (!current() || context.isContextLost() || stats.frame === frame || !stats.calls || !stats.triangles) {
        throw new Error('No replacement frame')
      }
    } catch (error) {
      candidate.root.removeFromParent()
      previous.root.visible = true
      if (this.lab === previous && this.renderer === renderer && !context.isContextLost()) this.draw(false)
      throw error
    }
  }

  setMaterial(materialVariant: MaterialVariant) {
    if (this.savedLabProgress !== null) return
    if (this.lab) applyMaterialVariant(this.lab.root, materialVariant)
    this.publish({ materialVariant }, true)
  }

  setInspection(patch: Partial<Pick<RuntimeSnapshot, 'inspectionTarget' | 'inspectionDistance' | 'inspectionLight'>>) {
    if (this.savedLabProgress !== null) return
    if (patch.inspectionTarget !== undefined || patch.inspectionDistance !== undefined) {
      if (cameraBlocked(this.flags)) return
      this.input?.reset()
      this.clearTravel()
      this.publish({ ...patch, orbiting: false }, true)
    } else {
      this.publish(patch, true)
    }
  }

  setCodec(assetCodec: 'baseline' | 'draco') {
    if (this.savedLabProgress !== null) return
    if (assetCodec === this.snapshot.assetCodec || (assetCodec === 'draco' && this.snapshot.quality === 'low')) return
    this.publish({ assetCodec })
    if (this.host && this.snapshot.specimen === 'lab') this.reloadAsset()
  }

  reloadAsset() {
    if (this.savedLabProgress !== null) return
    if (!this.host || this.snapshot.specimen !== 'lab') return
    if (this.snapshot.failureReason) void this.retry()
    else void this.recovery.load()
  }

  unloadAsset() {
    if (this.savedLabProgress !== null) return
    if (!this.host || this.snapshot.specimen !== 'lab') return
    this.recovery.unload()
    this.renderer?.renderLists.dispose()
  }

  dismissSlowHint() {
    if (!this.host || !this.snapshot.slowHint) return
    this.slow.dismiss(this.host.ownerDocument)
    this.publish({})
  }

  private visibleCanvas(entire: boolean) {
    const canvas = this.renderer?.domElement
    const host = this.host
    const doc = host?.ownerDocument
    const win = doc?.defaultView
    if (!canvas || !host || !doc || !win || doc.hidden || !canvas.isConnected) return false
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height) return false
    if (!entire) return box.right > 0 && box.bottom > 0 && box.left < win.innerWidth && box.top < win.innerHeight
    if (box.left < -.5 || box.top < -.5 || box.right > win.innerWidth + .5 || box.bottom > win.innerHeight + .5) {
      return false
    }
    const style = win.getComputedStyle(canvas)
    if (style.visibility !== 'visible' || Number(style.opacity) === 0) return false
    // Check for overlays before accepting a frame. No extra observer or RAF.
    for (const [x, y] of [[.5, .5], [.02, .02], [.98, .02], [.02, .98], [.98, .98]]) {
      const hit = doc.elementFromPoint(box.left + box.width * x, box.top + box.height * y)
      if (hit !== host && hit !== canvas) return false
    }
    return true
  }

  private canMeasure() {
    const state = this.snapshot
    return this.measuringView && this.ready && !!this.lab && activeLab(state) && !state.orbiting &&
      !state.anchorStudy && state.inspectionTarget === 'all' && state.inspectionDistance === 'far' &&
      state.inspectionLight === 'lit' && state.assetCodec === 'baseline' && !this.qualityRequest
  }

  /** Explicit, loopback-only reads. No renderer or privileged handle escapes. */
  measurementSnapshot(): MeasurementSnapshot {
    const lab = this.lab, renderer = this.renderer
    if (!this.measuringView || !this.ready || !lab || !renderer || this.journey || !this.timing) {
      throw new Error('measurement-unavailable')
    }
    const state = this.diagnostics()
    const { render, memory, programs } = renderer.info
    return {
      version: 1, timeOrigin: performance.timeOrigin, nowMs: performance.now(),
      specimen: state.specimen, quality: state.quality, materialVariant: state.materialVariant,
      inspectionLight: state.inspectionLight, inspectionDistance: state.inspectionDistance,
      inspectionTarget: state.inspectionTarget, assetCodec: state.assetCodec,
      cameraPose: state.cameraPose, cameraProgress: state.cameraProgress,
      cameraMatrix: state.cameraMatrix, projectionMatrix: state.projectionMatrix, cameraFov: state.cameraFov,
      worldLights: state.worldLights, exposure: renderer.toneMappingExposure,
      viewport: {
        ...this.viewport, dpr: renderer.getPixelRatio(),
        drawingWidth: renderer.domElement.width, drawingHeight: renderer.domElement.height,
      },
      labStats: state.labStats, asset: { ...lab.file, ...lab.metrics },
      resources: describeResources(lab.root),
      renderer: {
        calls: render.calls, triangles: render.triangles,
        geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? null,
      },
      heapBytes: readHeap(performance), timing: this.timing.snapshot(),
    }
  }

  async collectFrameMetrics(): Promise<MeasurementReceipt> {
    if (this.measurement || !this.renderer || !this.canMeasure() || this.navigation.progress !== 0 ||
      this.navigation.target !== 0 || !this.visibleCanvas(true)) throw new Error('measurement-unavailable')
    const sample = collectFrameMetrics({
      gl: this.renderer.getContext() as WebGL2RenderingContext,
      before: this.measurementSnapshot(), snapshot: () => this.measurementSnapshot(),
    })
    this.measurement = sample
    this.schedule()
    try { return await sample.result }
    finally {
      if (this.measurement === sample) {
        this.measurement = null
        if (this.ready) this.publish({})
      }
    }
  }

  diagnostics() {
    const mesh = this.activeLab?.ambientMesh
    const network = this.network.diagnostics()
    const visibilityListeners = this.host ? 1 : 0
    const contextListeners = this.renderer ? 2 : 0
    const motionListeners = this.motionQuery ? 1 : 0
    const inputListeners = this.input?.listenerCount ?? 0
    const activeCallbacks = this.frame === null ? 0 : 1
    return {
      ...this.live(this.snapshot),
      ...this.recovery.diagnostics(),
      rendererCreates: this.rendererCreates, rendererReleases: this.rendererReleases,
      activeRenderers: this.rendererCreates - this.rendererReleases,
      activeCallbacks, activeLoop: activeCallbacks,
      // Controller-owned DOM listeners. Three's internal listeners and the
      // ResizeObserver are not DOM bindings owned by this controller.
      ...network, resumeBytes: this.retryPayloads?.bytes ?? 0, resumeLimit: this.retryPayloads?.limit ?? 0,
      visibilityListeners, contextListeners, motionListeners, inputListeners,
      activeListeners: visibilityListeners + contextListeners + motionListeners + inputListeners + network.networkListeners,
      resizeObservers: this.observer ? 1 : 0,
      qualityInFlight: this.qualityInFlight,
      motionOverride: this.motionOverride,
      worldLights: this.scene.children.filter(child => child instanceof THREE.Light).map(light => ({
        type: light.type, color: '#' + light.color.getHexString(), intensity: light.intensity,
        position: light.position.toArray(),
        groundColor: light instanceof THREE.HemisphereLight ? '#' + light.groundColor.getHexString() : undefined,
      })),
      exposure: this.renderer?.toneMappingExposure ?? null,
      anchor: this.anchors.current,
      worldType: this.ready && !this.snapshot.hidden ? this.worldType?.diagnostics() ?? null : null,
      cameraMatrix: this.camera.matrixWorld.toArray(),
      projectionMatrix: this.camera.projectionMatrix.toArray(),
      cameraFov: this.camera.fov,
      cameraSeconds: this.clocks.cameraSeconds,
      cameraDeltaSeconds: this.clocks.cameraDeltaSeconds,
      cameraTargetProgress: this.navigation.target,
      ambientObject: mesh?.name ?? null,
      ambientMatrix: mesh?.matrixWorld.toArray() ?? null,
      ambientDeltaSeconds: this.clocks.ambientDeltaSeconds,
      ambientIntensity: this.ready && mesh ? ambientRate(this.flags) : 0,
      frameCount: this.frameCount,
      viewport: { ...this.viewport },
      asset: this.activeLab?.metrics,
      residency: {
        ...this.cache.diagnostics(), parked: this.journey?.parked ?? null,
        resident: this.journey?.resident ?? (this.lab ? ['lab'] : []),
        quality: this.journey?.quality ?? this.snapshot.quality,
      },
      memory: this.renderer ? { ...this.renderer.info.memory } : null,
      render: this.renderer ? { ...this.renderer.info.render } : null,
      programs: this.renderer?.info.programs?.length,
      resources: this.pool.size, owners: this.pool.ownerCount,
    }
  }

  private releaseStudy() {
    this.worldType?.dispose()
    this.worldType = null
    this.lastAnchor = null
  }

  private prepareStudy(lab: LabScene | null) {
    if (!this.snapshot.anchorStudy || this.journey || !lab?.readingSurface) {
      if (this.worldType) this.releaseStudy()
      return null
    }
    if (this.snapshot.hidden) return null
    this.worldType ??= new TypeInWorld(this.scene, this.pool)
    return this.worldType
  }

  private draw(updateCamera: boolean, lab = this.activeLab, probe?: DrawProbe) {
    const renderer = this.renderer
    if (!renderer || renderer.getContext().isContextLost()) throw new Error('No active context')
    const frame = renderer.info.render.frame
    if (updateCamera) {
      const pose = poseAt(this.snapshot, this.navigation.progress)
      this.camera.position.fromArray(pose.position)
      this.camera.lookAt(...pose.target)
      this.camera.updateMatrixWorld(true)
      const { inspectionTarget, inspectionDistance } = this.snapshot
      this.camera.fov = this.journey ? journeyFov(this.navigation.progress, this.camera.aspect)
        : lab && inspectionTarget === 'all'
          ? lab.overviewFov(this.camera, overviewDistance[inspectionDistance], inspectionDistance === 'near')
          : 45
      this.camera.updateProjectionMatrix()
    }
    lab?.sampleAmbient(this.clocks.ambientSeconds)
    if (this.keyLight) this.keyLight.intensity = this.snapshot.inspectionLight === 'lit' ? 3 : .15
    const study = this.prepareStudy(lab)
    if (study && lab?.readingSurface) study.place(lab.readingSurface, this.camera)
    if (this.measuringView) countFrame(renderer, () => renderer.render(this.scene, this.camera), probe)
    else renderer.render(this.scene, this.camera)
    const stats = renderer.info.render
    if (renderer.getContext().isContextLost() || stats.frame === frame || !stats.calls || !stats.triangles) {
      throw new Error('No visible frame')
    }
    this.presentedProgress = this.navigation.progress
    this.presentedClocks = this.clocks
    this.frameCount++
    // Project the exact camera and object matrices used by this draw. No
    // second loop, no React tick, and no provisional quality-frame event.
    this.lastAnchor = study && lab
      ? study.projector.project(study.divider.position, this.camera, lab.root, this.viewport)
      : null
    if (this.ready && lab === this.activeLab) this.anchors.publish(this.lastAnchor)
  }

  private sizeViewport() {
    if (!this.renderer || !this.host) return
    const width = this.host.clientWidth || this.viewport.width || 1
    const height = this.host.clientHeight || this.viewport.height || 1
    this.viewport = { width, height }
    this.renderer.setSize(width, height)
    this.camera.aspect = width / height
  }

  private resize = () => {
    if (!this.ready) return
    this.measurement?.abort('resize')
    try { this.sizeViewport(); this.draw(true) }
    catch { this.drawingFailed() }
  }

  private drawingFailed() {
    this.recovery.fail(this.renderer?.getContext().isContextLost() ? 'context-lost' : 'render')
  }

  private contextLost = (event: Event) => {
    if (event.currentTarget !== this.renderer?.domElement) return
    event.preventDefault()
    this.recovery.fail('context-lost')
  }

  private contextRestored = (event: Event) => {
    if (event.currentTarget === this.renderer?.domElement && this.snapshot.lifecycle === 'context-lost') {
      void this.retry()
    }
  }

  private releaseScene() {
    this.measurement?.abort('scene-retired')
    this.measurement = null
    this.timing = null
    this.slow.clear()
    this.releaseStudy()
    this.anchors.publish(null)
    this.geometry?.dispose()
    this.geometry = null
    this.material?.dispose()
    this.material = null
    this.journey?.dispose()
    this.journey = null
    this.lab?.dispose()
    this.lab = null
    this.scene.clear()
    this.keyLight = null
  }

  private releaseRenderer() {
    const renderer = this.renderer
    if (!renderer) return
    this.renderer = null
    const canvas = renderer.domElement
    canvas.removeEventListener('webglcontextlost', this.contextLost)
    canvas.removeEventListener('webglcontextrestored', this.contextRestored)
    canvas.remove()
    renderer.dispose()
    this.rendererReleases++
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
  }

  dispose() {
    if (this.recovery.state.lifecycle === 'disposed') return
    this.network.dispose()
    this.recovery.destroy()
    this.input?.dispose()
    this.input = null
    this.host?.ownerDocument.removeEventListener('visibilitychange', this.visibilityChanged)
    this.motionQuery?.removeEventListener('change', this.motionChanged)
    this.motionQuery = null
    this.observer?.disconnect()
    this.observer = null
    this.releaseRenderer()
    this.host = null
  }
}
