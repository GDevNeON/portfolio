import { performanceBudget } from '../config/performanceBudget'
import type { RecoveryAttempt } from '../runtime/lifecycle'
import type { AssetManifestEntry, AssetProgress, LoadState } from './loadState'
import { computeProgress, freezeManifest } from './progress'

export type { AssetManifestEntry, LoadState } from './loadState'

const defaults = performanceBudget.loader
type Delays = Readonly<Record<keyof typeof defaults, number>>
type Options = Partial<Delays>
type Stage = Pick<LoadState, 'phase' | 'step'>

/**
 * Exactly one immutable manifest per recovery generation. No second retry owner.
 * Stopping the owner cancels this clock as well as any in-flight notifications.
 */
export class AssetSession {
  private state: LoadState
  private readonly attempt: RecoveryAttempt
  private readonly notify: (state: LoadState) => void
  private readonly delays: Delays
  private timer: ReturnType<typeof setTimeout> | undefined
  private closed = false

  constructor(
    entries: readonly AssetManifestEntry[],
    attempt: RecoveryAttempt,
    notify: (state: LoadState) => void,
    options: Options = {},
  ) {
    this.attempt = attempt
    this.notify = notify
    this.delays = { ...defaults, ...options }
    const assets = freezeManifest(entries)
    this.state = Object.freeze({
      generation: attempt.generation, phase: 'queued', step: 'queue', slow: null,
      assets, warningIds: Object.freeze([]), ...computeProgress(assets),
    })
    if (this.active()) {
      attempt.signal.addEventListener('abort', this.dispose, { once: true })
      this.armTimer()
    }
  }

  get snapshot() { return this.state }

  private active() {
    return !this.closed && !this.attempt.signal.aborted && this.attempt.current()
  }

  dispose = () => {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.timer)
    this.attempt.signal.removeEventListener('abort', this.dispose)
  }

  private armTimer() {
    clearTimeout(this.timer)
    const preparing = this.state.percent === 100
    this.timer = setTimeout(() => {
      if (!this.active()) return
      this.state = Object.freeze({ ...this.state, slow: preparing ? 'preparing' : 'stalled' })
      this.notify(this.state)
    }, preparing ? this.delays.preparingMs : this.delays.stalledMs)
  }

  private update(patch: Partial<LoadState>, progressed = false) {
    const next = { ...this.state, ...patch }
    const terminal = next.phase === 'ready' || next.phase === 'error'
    // Once the payload is present, a single deadline spans verify, decode and compile.
    const restart = progressed && this.state.percent < 100
    this.state = Object.freeze({ ...next, slow: terminal || restart ? null : this.state.slow })
    if (terminal) this.dispose()
    else if (restart) this.armTimer()
    this.notify(this.state)
    return true
  }

  private pending(id: string) {
    if (!this.active()) return
    const asset = this.state.assets.find(item => item.id === id)
    if (asset && asset.status !== 'complete' && asset.status !== 'failed') return asset
  }

  private record(asset: AssetProgress, patch: Partial<AssetProgress>) {
    const changed = Object.freeze({ ...asset, ...patch })
    const assets = Object.freeze(this.state.assets.map(item => item === asset ? changed : item))
    if (!asset.required) {
      const warningIds = changed.status === 'failed'
        ? Object.freeze([...this.state.warningIds, asset.id]) : this.state.warningIds
      return this.update({ assets, warningIds })
    }
    const stage: Stage = changed.status === 'failed'
      ? { phase: 'error', step: this.state.step }
      : { phase: 'transferring', step: changed.status === 'verifying' ? 'verify' : 'transfer' }
    return this.update({ assets, ...computeProgress(assets), ...stage }, true)
  }

  begin(id: string) {
    const asset = this.pending(id)
    if (asset?.status !== 'queued') return false
    return this.record(asset, { status: 'transferring' })
  }

  /** Streams report cumulative lengths. Duplicate or reordered events cannot inflate progress. */
  received(id: string, bytes: number) {
    const asset = this.pending(id)
    if (asset?.status !== 'transferring' || !Number.isSafeInteger(bytes) || bytes <= asset.receivedBytes) return false
    if (asset.bytes !== undefined && bytes > asset.bytes) {
      this.fail(id)
      return false
    }
    return this.record(asset, { receivedBytes: bytes })
  }

  verifying(id: string) {
    const asset = this.pending(id)
    if (asset?.status !== 'transferring') return false
    return this.record(asset, { status: 'verifying' })
  }

  /** Called only after the integrity check, including when reusing downloaded bytes. */
  complete(id: string, fromCache = false) {
    const asset = this.pending(id)
    if (!asset || (!fromCache && asset.status === 'queued')) return false
    if (!fromCache && asset.bytes !== undefined && asset.receivedBytes !== asset.bytes) {
      this.fail(id)
      return false
    }
    return this.record(asset, { status: 'complete', fromCache })
  }

  fail(id?: string) {
    if (id === undefined) return this.active() && this.update({ phase: 'error' })
    const asset = this.pending(id)
    return !!asset && this.record(asset, { status: 'failed' })
  }

  decoding() {
    const { phase, completedItems, totalItems } = this.state
    if (!this.active() || (phase !== 'queued' && phase !== 'transferring') || completedItems !== totalItems) return false
    return this.update({ phase: 'decoding', step: 'decode' })
  }

  preparing() {
    return this.active() && this.state.phase === 'decoding' && this.update({ phase: 'preparing', step: 'compile' })
  }

  compiled() {
    return this.active() && this.state.step === 'compile' && this.update({ step: 'draw' })
  }

  drawn() {
    return this.active() && this.state.step === 'draw' && this.update({ phase: 'ready', step: null })
  }
}
