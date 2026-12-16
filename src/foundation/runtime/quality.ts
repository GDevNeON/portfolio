type QualitySwap<T> = {
  signal: AbortSignal
  isCurrent: () => boolean
  load: (signal: AbortSignal) => Promise<T>
  validate: (candidate: T, signal: AbortSignal) => void | Promise<void>
  // Unlike void, undefined excludes async callbacks from the atomic hand-off.
  commit: (candidate: T) => undefined
}

/**
 * Own only the fresh candidate. The controller keeps the displayed scene and
 * live camera/clock state, rolls back a failed trial frame before throwing,
 * and retires the previous scene only on 'committed'. A decoder can finish
 * even after cancellation, so check both the signal and the request generation.
 */
export async function prepareQualitySwap<T extends { dispose(): void }>({
  signal, isCurrent, load, validate, commit,
}: QualitySwap<T>): Promise<'committed' | 'cancelled'> {
  const current = () => !signal.aborted && isCurrent()
  if (!current()) return 'cancelled'

  let candidate: T | undefined
  try {
    candidate = await load(signal)
    if (!current()) return 'cancelled'
    await validate(candidate, signal)
    if (!current()) return 'cancelled'

    commit(candidate)
    candidate = undefined // Ownership transferred synchronously.
    return 'committed'
  } catch (error) {
    // A superseded failure must not replace the new request's status.
    if (!current()) return 'cancelled'
    throw error
  } finally {
    candidate?.dispose()
  }
}
