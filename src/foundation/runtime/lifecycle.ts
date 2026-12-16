export type LifecycleState = 'idle' | 'loading' | 'ready' | 'context-lost' | 'recovering' | 'failed' | 'disposed'
export type FailureReason = 'webgl-unavailable' | 'context-lost' | 'asset-load' | 'render'
export type LifecycleStatus = Readonly<{
  lifecycle: LifecycleState
  failureReason: FailureReason | null
  retryFailed: boolean
}>

export type RecoveryAttempt = Readonly<{
  signal: AbortSignal
  generation: number
  current(): boolean
}>

type Pending = {
  controller: AbortController
  promise: Promise<boolean>
  finish: (ready: boolean) => void
}

const initial: LifecycleStatus = { lifecycle: 'idle', failureReason: null, retryFailed: false }

/**
 * One generation owns the complete transfer, decode and first frame. Cancellation
 * settles its callers immediately. Unabortable work still counts until it exits;
 * a decoded asset must be released by the worker if current() is then false.
 */
export class RecoveryCoordinator {
  private status = initial
  private pending: Pending | null = null
  private serial = 0
  private attempts = 0
  private recoveries = 0
  private running = 0
  private lastFailure: FailureReason | null = null
  private readonly prepare: (attempt: RecoveryAttempt) => Promise<FailureReason | null>
  private readonly notify: (status: LifecycleStatus) => void

  constructor(
    prepare: (attempt: RecoveryAttempt) => Promise<FailureReason | null>,
    notify: (status: LifecycleStatus) => void,
  ) {
    this.prepare = prepare
    this.notify = notify
  }

  get generation() { return this.serial }
  get state() { return this.status }
  diagnostics() {
    return {
      generation: this.serial, loadAttempts: this.attempts, recoveryAttempts: this.recoveries,
      activeLoads: this.running, lastFailureReason: this.lastFailure,
    }
  }

  private transition(status: LifecycleStatus) {
    this.status = status
    this.notify(status)
  }

  private invalidate() {
    const previous = this.pending
    this.pending = null
    this.serial++
    previous?.controller.abort()
    previous?.finish(false)
  }

  /** Explicit mount or asset replacement. Only this operation can revive a disposed owner. */
  load() { return this.begin(false) }

  retry() {
    if (this.pending) return this.pending.promise
    const state = this.status.lifecycle
    if (state === 'context-lost' || state === 'failed') return this.begin(true)
    return Promise.resolve(state === 'ready')
  }

  private begin(recovery: boolean) {
    this.invalidate()
    const generation = this.serial
    const controller = new AbortController()
    let finish!: (ready: boolean) => void
    const promise = new Promise<boolean>(resolve => { finish = resolve })
    const attempt = { signal: controller.signal, generation, current: () => this.serial === generation }
    this.pending = { controller, promise, finish }
    this.attempts++
    if (recovery) this.recoveries++
    this.transition({
      lifecycle: recovery ? 'recovering' : 'loading',
      failureReason: recovery ? this.status.failureReason : null,
      retryFailed: false,
    })
    void this.execute(attempt, finish)
    return promise
  }

  private async execute(attempt: RecoveryAttempt, finish: Pending['finish']) {
    // Let StrictMode retire its provisional mount before acquiring a GPU context.
    await Promise.resolve()
    if (!attempt.current()) return
    let failure: FailureReason | null
    this.running++
    try { failure = await this.prepare(attempt) }
    catch { failure = 'render' }
    finally { this.running-- }
    if (!attempt.current()) return
    if (failure) { this.fail(failure); return }
    this.pending = null
    this.transition({ ...initial, lifecycle: 'ready' })
    finish(true)
  }

  fail(reason: FailureReason) {
    const state = this.status.lifecycle
    if (state === 'idle' || state === 'disposed' || state === 'context-lost') return
    this.invalidate()
    this.lastFailure = reason
    this.transition({
      lifecycle: reason === 'context-lost' ? 'context-lost' : 'failed',
      failureReason: reason, retryFailed: state === 'recovering',
    })
  }

  unload() {
    if (this.status.lifecycle === 'disposed' || this.status.lifecycle === 'idle') return
    this.invalidate()
    this.transition(initial)
  }

  destroy() {
    if (this.status.lifecycle === 'disposed') return
    this.invalidate()
    this.transition({ ...initial, lifecycle: 'disposed' })
  }
}
