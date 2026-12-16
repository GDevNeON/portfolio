import * as THREE from 'three'
import { BoundaryStudy } from '../lab/BoundaryStudy'
import { LabScene } from '../lab/LabScene'
import { applyMaterialVariant, type MaterialVariant } from '../lab/materialVariants'
import { readVerifiedPayload, type LoadSession } from '../runtime/loadGltf'
import { gateJourney, type NavigationState } from '../runtime/navigation'
import type { ResourcePool } from '../runtime/ResourcePool'
import type { JourneyState, Quality } from '../runtime/types'
import { AssetSession, type LoadState } from './AssetSession'
import type { NetworkHints } from './network'
import { residencyAt, type Section, type StudyCache } from './residency'

type Services = {
  cache: StudyCache
  network?: NetworkHints
  pool: ResourcePool
  material: MaterialVariant
  prepare: (root: THREE.Group, signal: AbortSignal, compiled: () => void) => Promise<void>
  notify: (owner: SceneLoadCoordinator, redraw: boolean) => void
  barrier: (direction: -1 | 1) => void
}

type Neighbor = {
  section: Section
  generation: number
  request: AbortController
  progress: AssetSession
  download: Promise<boolean>
  warming?: Promise<boolean>
  parked: boolean
  failed: boolean
  retry: boolean
}

/**
 * The laboratory has two real sections, not two finished portfolio scenes.
 * Reversible hand-off: this group can be prepared privately while the previous
 * quality keeps drawing. It owns everything attached to it until takeLab().
 */
export class SceneLoadCoordinator {
  readonly root = new THREE.Group()
  readonly quality: Quality
  private readonly services: Services
  private currentLab: LabScene | null = null
  private annex: BoundaryStudy | null = null
  private detail: BoundaryStudy | null = null
  private detailRequest: AbortController | null = null
  private detailData: Promise<boolean> | null = null
  private addingDetail: BoundaryStudy | null = null
  private readonly warnings = new Set<string>()
  private readonly detailOwner = {}
  private neighbor: Neighbor | null = null
  private last: LoadState | null = null
  private position: number
  private stopped = true
  private disposed = false
  private returning = false
  private waiting = false
  private available = false

  constructor(quality: Quality, position: number, services: Services) {
    this.quality = quality
    this.position = position
    this.services = services
  }

  get lab() { return this.currentLab }
  get busy() { return this.returning }
  get parked() { return this.neighbor?.parked ? this.neighbor.section : null }
  get resident() {
    const names: string[] = []
    if (this.currentLab) names.push('lab')
    if (this.annex) names.push('annex')
    if (this.detail) names.push('detail')
    return names
  }

  get snapshot(): JourneyState {
    const section = this.position < .5 ? 'lab' : 'annex'
    const neighbor = this.neighbor
    return {
      section,
      direction: this.currentLab && (!this.annex || section === 'lab') ? 1 : -1,
      blocked: this.waiting, busy: this.returning,
      retryFailed: !!neighbor?.failed && neighbor.retry,
      status: neighbor?.failed ? 'error' : this.waiting ? 'waiting' : this.available ? 'available'
        : this.annex && this.currentLab ? 'ready' : 'prefetching',
      loading: neighbor?.progress.snapshot ?? this.last,
      warningIds: [...this.warnings],
    }
  }

  static manifest(quality: Quality, progress: number) {
    const { needLab, needAnnex } = residencyAt(progress)
    return [
      ...(needLab ? LabScene.manifest(quality, 'baseline') : []),
      ...(needAnnex ? [BoundaryStudy.manifest(quality)] : []),
    ]
  }

  private session(signal: AbortSignal, progress?: AssetSession): LoadSession {
    const { cache, pool, network } = this.services
    return { signal, pool, progress, network, cachedBytes: cache, remember: cache.remember, transfer: cache.transfer }
  }

  adopt(lab: LabScene) {
    this.currentLab = lab
    this.root.add(lab.root)
  }

  // Restore or replace exactly the visible portion. An offscreen neighbour
  // cannot hold the primary frame hostage during a variant change.
  async loadVisible(signal: AbortSignal, progress?: AssetSession) {
    const { needLab, needAnnex } = residencyAt(this.position)
    const files = SceneLoadCoordinator.manifest(this.quality, this.position)
    for (const file of files) await readVerifiedPayload(file, this.session(signal, progress))
    signal.throwIfAborted()
    if (progress && !progress.decoding()) throw new Error('Visible payload missing')
    const session = this.session(signal)
    if (needLab) {
      const lab = await LabScene.load(this.quality, session, () => {})
      if (this.disposed || signal.aborted) { lab.dispose(); throw new Error('Retired laboratory') }
      this.adopt(lab)
      applyMaterialVariant(lab.root, this.services.material)
    }
    if (needAnnex) {
      const annex = await BoundaryStudy.load(this.quality, session)
      if (this.disposed || signal.aborted) { annex.dispose(); throw new Error('Retired annex') }
      this.annex = annex
      this.root.add(annex.root)
    }
  }

  activate(blocked = this.waiting) {
    if (this.disposed) return
    this.stopped = false
    this.waiting = blocked && !(this.currentLab && this.annex)
    this.reconcile()
  }

  private changed(redraw = false) {
    if (!this.stopped) this.services.notify(this, redraw)
  }

  move(before: number, proposed: NavigationState) {
    const { navigation, blocked } = gateJourney(before, proposed, !!this.currentLab, !!this.annex)
    if (blocked !== null) {
      this.waiting = true
      this.services.barrier(blocked)
    } else if (navigation.progress !== before || navigation.target !== before) {
      this.waiting = false
      this.available = false
    }
    this.position = navigation.progress
    this.reconcile()
    return navigation
  }

  private reconcile() {
    if (this.stopped) return
    const policy = residencyAt(this.position)
    if (policy.releaseAnnex && this.currentLab && this.annex) {
      this.detail?.dispose()
      this.detail = null
      this.annex.dispose()
      this.annex = null
    }
    if (policy.releaseLab && this.annex && this.currentLab && !this.returning) {
      this.currentLab.dispose()
      this.currentLab = null
    }
    if (!this.neighbor && (!this.annex || !this.currentLab)) this.prefetch(this.annex ? 'lab' : 'annex')
    // The optional request shares the two transfer leases. It never gates the path.
    this.prefetchDetail()
    const job = this.neighbor
    if (job && this.needsWarmup(job)) void this.warm(job)
    if (this.annex) void this.installDetail(this.annex)
  }

  private needsWarmup(job: Neighbor) {
    const policy = residencyAt(this.position)
    return this.returning || (job.section === 'annex' ? policy.prepareAnnex : policy.prepareLab)
  }

  private file(section: Section) {
    return section === 'lab' ? LabScene.manifest(this.quality, 'baseline')[0] : BoundaryStudy.manifest(this.quality)
  }

  private active(job: Neighbor) {
    return !this.stopped && this.neighbor === job && !job.request.signal.aborted
  }

  private tracker(section: Section, generation: number, request: AbortController) {
    const current = () => !request.signal.aborted && !this.stopped
    return new AssetSession([this.file(section)], { generation, signal: request.signal, current },
      state => { if (current() && state.phase !== 'ready' && state.phase !== 'error') this.changed() })
  }

  private prefetch(section: Section, retry = false) {
    const generation = this.services.cache.nextGeneration()
    const request = new AbortController()
    // A microtask lets moving callers commit their updated pose first.
    const download = Promise.resolve().then(async () => {
      if (!this.active(job)) return false
      try {
        await readVerifiedPayload(this.file(section), this.session(request.signal, job.progress))
        if (!this.active(job)) return false
        this.services.network?.complete(this)
        // A byte-only neighbor can sit here indefinitely: do not report an
        // artificial slow decode while deliberately outside the GPU window.
        if (!this.needsWarmup(job)) this.park(job)
        return true
      } catch (error) {
        this.fail(job, error)
        return false
      }
    })
    const job: Neighbor = {
      generation, section, request, download, retry, parked: false, failed: false,
      progress: this.tracker(section, generation, request),
    }
    this.neighbor = job
  }

  private park(job: Neighbor) {
    job.progress.dispose()
    job.parked = true
    this.changed()
  }

  private fail(job: Neighbor, error?: unknown) {
    if (!this.active(job)) return
    this.services.network?.failed(this, error, () => this.restart(job))
    job.failed = true
    job.progress.fail()
    this.changed()
  }

  private warm(job: Neighbor) {
    if (job.failed) return Promise.resolve(false)
    job.warming ??= this.install(job).finally(() => { job.warming = undefined })
    return job.warming
  }

  private async install(job: Neighbor) {
    let source: LabScene | BoundaryStudy | undefined
    try {
      if (!await job.download || !this.active(job) || !this.needsWarmup(job)) return false
      const { request, section, generation } = job
      if (job.parked) {
        job.progress = this.tracker(section, generation, request)
        job.parked = false
        // This generation already read and verified the entire manifest above.
        job.progress.complete(this.file(section).id, true)
      }
      const session = this.session(request.signal)
      if (!job.progress.decoding()) throw new Error('Missing neighbour transfer')
      source = section === 'annex' ? await BoundaryStudy.load(this.quality, session)
        : await LabScene.load(this.quality, session, () => {})
      if (!this.active(job)) return false
      if (source instanceof LabScene) applyMaterialVariant(source.root, this.services.material)
      if (!job.progress.preparing()) throw new Error('Incomplete neighbour decode')
      await this.services.prepare(source.root, request.signal, () => {
        if (!job.progress.compiled()) throw new Error('Incomplete neighbour compile')
      })
      if (!this.active(job)) return false
      if (!this.needsWarmup(job)) { this.park(job); return false }
      if (!job.progress.drawn()) throw new Error('Incomplete neighbour draw')
      if (source instanceof LabScene) this.adopt(source)
      else { this.annex = source; this.root.add(source.root) }
      source = undefined
      this.last = job.progress.snapshot
      this.neighbor = null
      if (this.waiting) this.services.barrier(section === 'annex' ? 1 : -1)
      this.available = this.waiting
      this.waiting = false
      if (this.annex) void this.installDetail(this.annex)
      this.changed()
      return true
    } catch {
      this.fail(job)
      return false
    } finally {
      source?.dispose()
    }
  }

  private prefetchDetail() {
    if (this.detailData || this.detail || this.warnings.size) return
    const request = new AbortController()
    this.detailRequest = request
    const detail = BoundaryStudy.manifest('detail')
    this.detailData = Promise.resolve().then(async () => {
      try {
        await readVerifiedPayload(detail, this.session(request.signal))
        if (this.detailRequest !== request || request.signal.aborted) return false
        this.services.network?.complete(this.detailOwner)
        this.changed()
        return true
      } catch (error) {
        if (this.detailRequest === request) {
          this.warnings.add(detail.id)
          this.services.network?.failed(this.detailOwner, error, () => {
            if (this.stopped || request !== this.detailRequest) return
            this.warnings.delete(detail.id)
            this.detailData = null
            this.addingDetail = null
            this.prefetchDetail()
            if (this.annex) void this.installDetail(this.annex)
            this.changed()
          })
          this.changed()
        }
        return false
      }
    })
  }

  private async installDetail(annex: BoundaryStudy) {
    if (!this.detailData || this.detail || this.addingDetail === annex || this.warnings.size) return
    const request = this.detailRequest
    if (!request) return
    const current = () => request === this.detailRequest && this.annex === annex && !this.detail && !this.stopped
    this.addingDetail = annex
    let detail: BoundaryStudy | undefined
    try {
      if (!await this.detailData || !current()) return
      detail = await BoundaryStudy.load('detail', this.session(request.signal))
      if (!current()) return
      await this.services.prepare(detail.root, request.signal, () => {})
      if (!current()) return
      this.detail = detail
      this.root.add(detail.root)
      detail = undefined
      this.changed(true)
    } catch {
      if (current()) {
        this.services.network?.cancel(this.detailOwner)
        this.warnings.add(BoundaryStudy.manifest('detail').id)
        this.changed()
      }
    } finally {
      if (this.addingDetail === annex && this.detailRequest === request) this.addingDetail = null
      detail?.dispose()
    }
  }

  retry() {
    if (this.stopped || this.returning || !this.neighbor?.failed) return
    this.services.network?.cancel(this)
    this.restart(this.neighbor)
  }

  private restart(job: Neighbor) {
    if (!this.active(job) || !job.failed) return
    this.cancelNeighbor()
    this.prefetch(job.section, true)
    this.reconcile()
    this.changed()
  }

  async prepareExit() {
    if (this.currentLab) return true
    if (this.stopped || this.returning || !this.neighbor) return false
    this.returning = true
    this.changed()
    try { return await this.warm(this.neighbor) }
    finally { this.returning = false; this.changed() }
  }

  // Identical authored anchor and payload for both qualities. Move the
  // existing owner with the trial frame, or move it back on rollback.
  takeDetailFrom(previous: SceneLoadCoordinator) {
    if (!this.annex || this.detail || !previous.detail) return
    this.detail = previous.detail
    previous.detail = null
    this.root.add(this.detail.root)
  }

  takeLab() {
    if (!this.currentLab) throw new Error('Laboratory not restored')
    const lab = this.currentLab
    this.currentLab = null
    lab.root.removeFromParent()
    this.dispose()
    return lab
  }

  private cancelNeighbor() {
    const job = this.neighbor
    this.neighbor = null
    job?.request.abort()
    job?.progress.dispose()
  }

  suspend() {
    this.stopped = true
    this.services.network?.cancel(this)
    this.services.network?.cancel(this.detailOwner)
    this.cancelNeighbor()
    const detail = this.detailRequest
    this.detailRequest = null
    this.detailData = null
    this.addingDetail = null
    detail?.abort()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.suspend()
    this.currentLab?.dispose()
    this.annex?.dispose()
    this.detail?.dispose()
    this.currentLab = this.annex = this.detail = null
    this.root.removeFromParent()
  }
}
