import { performanceBudget } from '../config/performanceBudget'
import { JOURNEY_VIEWPOINTS } from '../runtime/navigation'

export type Section = 'lab' | 'annex'
type File = { sha256: string; bytes: number }

/**
 * Only these finite baseline payloads can be retained. Full and low share one
 * optional detail. The cap is their real combined size, not a device budget.
 * Network leases last through the final read/cancellation, even across swaps.
 */
export class StudyCache {
  private readonly sizes = new Map<string, number>()
  private readonly bytes = new Map<string, ArrayBuffer>()
  private readonly queue: Array<() => void> = []
  private active = 0
  private peak = 0
  private generation = 0
  readonly limit: number

  constructor(files: readonly File[]) {
    for (const { sha256, bytes } of files) {
      if (!/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(bytes) || bytes < 1 ||
        (this.sizes.has(sha256) && this.sizes.get(sha256) !== bytes)) throw new Error('Invalid cache manifest')
      this.sizes.set(sha256, bytes)
    }
    this.limit = [...this.sizes.values()].reduce((n, size) => n + size, 0)
  }

  get(hash: string) { return this.bytes.get(hash) }

  // Only invoked by readVerifiedPayload, after validating length and SHA-256.
  remember = (hash: string, bytes: ArrayBuffer) => {
    if (this.sizes.get(hash) === bytes.byteLength) this.bytes.set(hash, bytes)
  }

  transfer = <T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> =>
    new Promise((resolve, reject) => {
      signal.throwIfAborted()
      const remove = () => {
        const at = this.queue.indexOf(start)
        if (at >= 0) this.queue.splice(at, 1)
        reject(signal.reason)
      }
      const start = () => {
        signal.removeEventListener('abort', remove)
        this.active++
        this.peak = Math.max(this.peak, this.active)
        Promise.resolve().then(() => { signal.throwIfAborted(); return run() }).then(resolve, reject)
          .finally(() => { this.active--; this.queue.shift()?.() })
      }
      if (this.active < performanceBudget.maxTransfers) start()
      else {
        this.queue.push(start)
        signal.addEventListener('abort', remove, { once: true })
      }
    })

  nextGeneration() { return ++this.generation }
  clear() { this.bytes.clear() }
  diagnostics() {
    return {
      generation: this.generation,
      cacheLimit: this.limit,
      cacheBytes: [...this.bytes.values()].reduce((size, bytes) => size + bytes.byteLength, 0),
      cachedHashes: [...this.bytes.keys()],
      activeTransfers: this.active, queuedTransfers: this.queue.length, peakTransfers: this.peak,
    }
  }
}

// The shoulder between a section's own endpoint and the gate is deliberately
// hysteretic. Reversing a pixel on either side must not churn GPU allocations.
export function residencyAt(progress: number) {
  const [, left, , right] = JOURNEY_VIEWPOINTS
  return {
    needLab: progress < right,
    needAnnex: progress > left,
    prepareLab: progress <= .90,
    prepareAnnex: progress >= .10,
    releaseLab: progress >= .96,
    releaseAnnex: progress <= .04,
  }
}
