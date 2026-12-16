/** Online/offline are hints. Only a rejected transport schedules recovery. */
export type NetworkState = Readonly<{ offline: boolean; resuming: boolean; resumed: boolean }>

export function subscribeNetworkState(win: Window, change: (offline: boolean) => void) {
  const online = () => change(false)
  const offline = () => change(true)
  win.addEventListener('online', online)
  win.addEventListener('offline', offline)
  return () => {
    win.removeEventListener('online', online)
    win.removeEventListener('offline', offline)
  }
}

class InterruptedTransfer extends Error {
  readonly revision: number
  constructor(revision: number, cause: unknown) {
    super('Transfer interrupted', { cause })
    this.revision = revision
  }
}

/**
 * Capture the connection epoch before fetch, not when the body reader rejects.
 * Only wrap the actual I/O. HTTP errors, clean but malformed payloads, failed
 * integrity checks, decoder errors and deliberate cancellation are not outages.
 */
export function transport(signal: AbortSignal, hints?: NetworkHints) {
  const revision = hints?.revision
  return async <T>(read: () => Promise<T>): Promise<T> => {
    signal.throwIfAborted()
    try { return await read() }
    catch (error) {
      signal.throwIfAborted()
      if (revision === undefined || (typeof error === 'object' && error && 'name' in error &&
        (error.name === 'AbortError' || error.name === 'SyntaxError'))) throw error
      throw new InterruptedTransfer(revision, error)
    }
  }
}

type Missing = { revision: number; resume: () => void }

/**
 * No retry loop or independent generation here. A single connection edge
 * releases each interested owner's existing retry path at most once.
 */
export class NetworkHints {
  private unsubscribe?: () => void
  private readonly changed: () => void
  private readonly missing = new Map<object, Missing>()
  private readonly active = new Set<object>()
  private readonly notice = new Set<object>()
  private timer?: ReturnType<typeof setTimeout>
  private offline = false
  private epoch = 0
  private total = 0

  constructor(changed: () => void) { this.changed = changed }

  get revision() { return this.epoch }

  get snapshot(): NetworkState {
    return {
      offline: this.offline,
      resuming: !!this.notice.size && !!this.active.size,
      resumed: !!this.notice.size && !this.active.size,
    }
  }

  diagnostics() {
    return {
      networkListeners: this.unsubscribe ? 2 : 0,
      automaticResumes: this.total,
      missingTransfers: this.missing.size,
    }
  }

  connect(win: Window | null) {
    this.dispose()
    if (!win) return
    this.offline = win.navigator.onLine === false
    this.unsubscribe = subscribeNetworkState(win, offline => {
      if (this.offline === offline) return
      this.offline = offline
      if (offline) this.dismiss()
      else {
        this.epoch++
        for (const owner of this.missing.keys()) this.resume(owner)
      }
      this.changed()
    })
  }

  failed(owner: object, error: unknown, resume: () => void) {
    const alreadyRetried = this.active.has(owner)
    this.cancel(owner)
    if (!this.unsubscribe || !(error instanceof InterruptedTransfer)) return false
    // Another interrupted read can retain verified prerequisites for a manual
    // retry. It must not register a second automatic attempt.
    if (alreadyRetried) return true
    const record = { revision: error.revision, resume }
    this.missing.set(owner, record)
    // The browser can announce a restored connection before a reader fails.
    // Wait until the failure is public and let a synchronous manual retry win.
    if (record.revision < this.epoch) queueMicrotask(() => {
      if (this.missing.get(owner) === record) this.resume(owner)
    })
    return true
  }

  private resume(owner: object) {
    const missing = this.missing.get(owner)
    if (!missing || this.offline || missing.revision >= this.epoch) return
    this.missing.delete(owner)
    this.total++
    this.active.add(owner)
    this.notice.add(owner)
    clearTimeout(this.timer)
    this.timer = setTimeout(() => { this.dismiss(); this.changed() }, 3_000)
    missing.resume()
  }

  complete(owner: object) {
    this.missing.delete(owner)
    this.active.delete(owner)
    // Keep only the short, completed message until the original deadline.
  }

  cancel(owner: object) {
    this.complete(owner)
    // One message covers a whole reconnect batch. A sibling's successful
    // transfer must not leave a stale success notice beside a failure.
    if (this.notice.has(owner)) this.dismiss()
  }

  private dismiss() {
    clearTimeout(this.timer)
    this.timer = undefined
    this.notice.clear()
  }

  dispose() {
    this.unsubscribe?.()
    this.unsubscribe = undefined
    this.dismiss()
    this.missing.clear()
    this.active.clear()
    this.offline = false
  }
}

/**
 * The multipart Draco request is outside study residency. Hold only the
 * verified files from this manifest through an interrupted attempt. Never
 * retain partial bytes, alternative variants or copies of the same hash.
 */
export class RetryPayloads {
  private readonly sizes = new Map<string, number>()
  private readonly verified = new Map<string, ArrayBuffer>()
  readonly limit: number

  constructor(files: readonly { hash: string; bytes: number }[]) {
    for (const { hash, bytes } of files) {
      if (!/^[a-f0-9]{64}$/.test(hash) || !Number.isSafeInteger(bytes) || bytes < 1 ||
        (this.sizes.has(hash) && this.sizes.get(hash) !== bytes)) throw new Error('Invalid retry manifest')
      this.sizes.set(hash, bytes)
    }
    this.limit = [...this.sizes.values()].reduce((n, size) => n + size, 0)
  }

  get(hash: string) { return this.verified.get(hash) }
  get bytes() { return [...this.verified.values()].reduce((n, buffer) => n + buffer.byteLength, 0) }

  remember = (hash: string, data: ArrayBuffer) => {
    if (this.sizes.get(hash) === data.byteLength) this.verified.set(hash, data)
  }
}
