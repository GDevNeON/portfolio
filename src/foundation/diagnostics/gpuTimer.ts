type Extension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
type Frame = { gpuMs: number | null }
type Ticket = { query: WebGLQuery; frame: Frame }

export type GpuSummary = {
  supported: boolean
  disjointCount: number
  submitted: number
  received: number
  discarded: number
  unresolved: number
  skipped: number
  reason: string | null
}

/** Owned only by a finite sample. Results are read on subsequent render
 * callbacks, never via finish(), a busy wait, or a second scheduling loop. */
export class GpuTimer {
  private readonly gl: WebGL2RenderingContext
  private ext: Extension | null = null
  private queue: Ticket[] = []
  private accepted: Frame[] = []
  private report: GpuSummary = {
    supported: false, disjointCount: 0, submitted: 0, received: 0,
    discarded: 0, unresolved: 0, skipped: 0, reason: null,
  }
  private closed = false

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    try {
      this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Extension | null
      this.report.supported = !!this.ext
      if (!this.ext) this.report.reason = 'unsupported'
    } catch { this.report.reason = 'extension-unavailable' }
  }

  private drop(query: WebGLQuery) {
    try { this.gl.deleteQuery(query) } catch { /* A lost context may have already retired all handles. */ }
  }

  private invalidate(reason: string) {
    // Conservative: no timings from this run survive a disjoint clock.
    if (reason === 'disjoint') this.report.disjointCount++
    for (const frame of this.accepted) frame.gpuMs = null
    for (const ticket of this.queue) this.drop(ticket.query)
    this.accepted.length = 0
    this.queue.length = 0
    this.report.received = 0
    this.report.discarded = this.report.submitted
    this.report.reason = reason
    this.ext = null
  }

  collect() {
    const { gl, ext } = this
    if (!ext || this.closed) return
    try {
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return this.invalidate('disjoint')
      for (let i = 0; i < 16 && this.queue.length; i++) {
        const { query, frame } = this.queue[0]
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break
        if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return this.invalidate('disjoint')
        const ns: unknown = gl.getQueryParameter(query, gl.QUERY_RESULT)
        this.queue.shift()
        this.drop(query)
        if (typeof ns === 'number' && Number.isFinite(ns) && ns > 0) {
          frame.gpuMs = ns / 1e6
          this.accepted.push(frame)
          this.report.received++
        } else this.report.discarded++
      }
    } catch { this.invalidate('query-unavailable') }
  }

  draw(frame: Frame, render: () => void) {
    this.collect()
    const { gl, ext } = this
    if (!ext || this.closed) { render(); return }
    let query: WebGLQuery | null = null
    try {
      if (this.queue.length < 16 && !gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) {
        query = gl.createQuery()
        if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
      }
    } catch {
      if (query) this.drop(query)
      query = null
      this.invalidate('query-unavailable')
    }
    if (!query) { this.report.skipped++; render(); return }
    this.report.submitted++
    try { render() }
    finally {
      try {
        gl.endQuery(ext.TIME_ELAPSED_EXT)
        if (this.closed) this.drop(query)
        else this.queue.push({ query, frame })
      } catch {
        this.drop(query)
        this.invalidate('query-unavailable')
      }
    }
  }

  get pending() { return this.queue.length }

  close(): GpuSummary {
    if (!this.closed) {
      this.collect()
      this.report.unresolved = this.queue.length
      for (const ticket of this.queue) this.drop(ticket.query)
      this.queue.length = 0
      this.accepted.length = 0
      if (!this.report.reason && !this.report.received) this.report.reason = 'no-valid-samples'
      this.closed = true
    }
    return { ...this.report }
  }
}
