// Installed only on ephemeral Playwright pages. Keep network, parsing and
// successful WebGL draws native. Expose no new global in the application.
export function instrumentProgress({ holdCompile, holdDigest, fullSize }) {
  const clock = () => performance.now()
  const stats = {
    khrNative: null, completionChecks: 0, readyChecks: 0, blockedChecks: 0,
    firstCheck: null, firstReady: null, releasedAt: null, draws: 0, firstDraw: null,
    digestHeld: false, digestReleased: false,
  }
  const events = [], visible = [], live = [], listeners = new Set()
  const changed = () => { for (const fn of listeners) fn() }
  let controller, disconnect, observer, lastState, lastVisible, lastNotice
  const proto = WebGL2RenderingContext.prototype
  const extension = proto.getExtension
  const parameter = proto.getProgramParameter
  const completion = 0x91b1
  proto.getExtension = function (name) {
    const native = extension.apply(this, arguments)
    if (name !== 'KHR_parallel_shader_compile') return native
    stats.khrNative = Boolean(native)
    // Without the extension, gate only completion on this page. Never fake
    // linking. Verify the unmodified native path separately before this case.
    return holdCompile && !native ? { COMPLETION_STATUS_KHR: completion } : native
  }
  if (holdCompile) {
    proto.getProgramParameter = function (program, key) {
      if (key !== completion) return parameter.apply(this, arguments)
      const ready = parameter.call(this, program, stats.khrNative ? key : this.LINK_STATUS)
      stats.firstCheck ??= clock()
      stats.completionChecks++
      if (ready) {
        stats.firstReady ??= clock()
        stats.readyChecks++
      }
      if (holdCompile) stats.blockedChecks++
      if (stats.blockedChecks === 1 || stats.readyChecks === 1) changed()
      return !holdCompile && ready
    }
  }
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const draw = proto[name]
    proto[name] = function () {
      const result = draw.apply(this, arguments)
      if (this.canvas?.matches?.('.runtimeHost canvas')) {
        stats.firstDraw ??= clock()
        stats.draws++
      }
      return result
    }
  }

  // Independently audit actual reader results without cloning, draining,
  // re-chunking or replacing the stream delivered to the real loader.
  const bodies = []
  const seen = new WeakSet()
  const body = Object.getOwnPropertyDescriptor(Response.prototype, 'body')
  Object.defineProperty(Response.prototype, 'body', {
    ...body,
    get() {
      const stream = body.get.call(this)
      if (!stream || seen.has(stream) || !this.url.startsWith(location.origin + '/foundation/')) return stream
      const url = new URL(this.url).pathname
      if (!/\.(glb|js|wasm)$/.test(url)) return stream
      seen.add(stream)
      const readerFor = stream.getReader
      stream.getReader = function () {
        const reader = readerFor.apply(this, arguments)
        const read = reader.read
        const row = { url, reads: [], total: 0 }
        bodies.push(row)
        reader.read = async function () {
          const result = await read.apply(this, arguments)
          if (result.done) row.finished = clock()
          else {
            row.total += result.value.byteLength
            row.reads.push({ at: clock(), bytes: result.value.byteLength, cumulative: row.total })
          }
          return result
        }
        return reader
      }
      return stream
    },
  })
  const json = Response.prototype.json
  Response.prototype.json = async function () {
    if (this.url !== location.origin + '/foundation/lab/tracer.geometry.json') return json.apply(this, arguments)
    const row = { url: new URL(this.url).pathname, started: clock() }
    bodies.push(row)
    changed()
    const result = await json.apply(this, arguments)
    row.finished = clock()
    return result
  }

  // Withhold only the delivery of the native SHA result. This deliberately
  // unabortable work tests generation checks independently of fetch aborts.
  const digestGate = Promise.withResolvers()
  if (holdDigest) {
    const digest = SubtleCrypto.prototype.digest
    SubtleCrypto.prototype.digest = async function (algorithm, bytes) {
      const result = await digest.apply(this, arguments)
      if (bytes.byteLength === fullSize && !stats.digestHeld) {
        stats.digestHeld = true
        changed()
        await digestGate.promise
        stats.digestReleased = true
        changed()
      }
      return result
    }
  }

  function record() {
    const d = controller.diagnostics()
    const value = { lifecycle: d.lifecycle, loadPhase: d.loadPhase, generation: d.generation,
      loading: d.loading, activeLoads: d.activeLoads, frameCount: d.frameCount }
    const key = JSON.stringify(value)
    if (key !== lastState) {
      events.push({ at: clock(), draws: stats.draws, ...structuredClone(value) })
      lastState = key
    }
    changed()
  }
  function recordDom() {
    const screen = document.querySelector('[data-testid="loading-screen"]')
    const bar = screen?.querySelector('progress')
    const status = document.getElementById('study-status')
    if (bar) {
      const row = {
        generation: Number(screen.dataset.generation), phase: screen.dataset.phase,
        step: screen.dataset.step, value: bar.value, max: bar.max, basis: screen.dataset.basis,
        percent: screen.querySelector('[data-testid="loading-percent"]')?.textContent.trim(),
      }
      const key = JSON.stringify(row)
      if (key !== lastVisible) visible.push({ at: clock(), ...row })
      lastVisible = key
    }
    const copy = status?.textContent.trim()
    if (copy && copy !== lastNotice) {
      live.push({ at: clock(), text: copy })
      lastNotice = copy
    }
    changed()
  }
  function matches(check) {
    const d = controller.diagnostics(), l = d.loading
    if (!l || Object.entries(check.state ?? {}).some(([k, v]) => l[k] !== v)) return false
    if (Object.entries(check.runtime ?? {}).some(([k, v]) => d[k] !== v)) return false
    if (check.blocked && !(stats.blockedChecks && stats.readyChecks)) return false
    if (check.json && !bodies.some(row => row.started && !row.finished)) return false
    if (check.digest && !stats.digestHeld) return false
    if (check.after && l.generation <= check.after) return false
    const screen = document.querySelector('[data-testid="loading-screen"]')
    if (check.bar && (!screen || Number(screen.dataset.generation) !== l.generation ||
        screen.dataset.phase !== l.phase || screen.dataset.step !== l.step ||
        screen.querySelector('progress')?.value !== l.percent ||
        screen.querySelector('[data-testid="loading-percent"]')?.textContent.trim() !== l.percent + '%')) return false
    if (check.slow && !document.querySelector('#loading-slow')) return false
    if (check.ui && document.querySelector('#study-status')?.dataset.phase !== check.ui) return false
    return true
  }
  window.__progressAudit = {
    start() {
      controller = window.__foundation
      disconnect = controller.subscribe(record)
      observer = new MutationObserver(recordDom)
      observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
      record()
      recordDom()
    },
    releaseCompile() { stats.releasedAt = clock(); holdCompile = false },
    releaseDigest() { digestGate.resolve() },
    wait(check) {
      if (matches(check)) return true
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          listeners.delete(onChange)
          const d = controller.diagnostics()
          reject(new Error('Loading event missing ' + JSON.stringify({ check, loading: d.loading, stats })))
        }, 41000)
        function onChange() {
          if (!matches(check)) return
          clearTimeout(timeout)
          listeners.delete(onChange)
          resolve(true)
        }
        listeners.add(onChange)
      })
    },
    stats: () => ({ ...stats, at: clock() }),
    finish() {
      observer?.disconnect()
      disconnect?.()
      digestGate.resolve()
      holdCompile = false
      return { stats, events, live, visible, bodies }
    },
  }
}
