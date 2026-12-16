// Playwright-only hooks. Observe real reads, hash completions, WebGL frames,
// input and the live UI. Do not create a second render loop in the page.
export function observeBoundary(manifest) {
  const now = () => performance.now()
  const diagnostics = () => window.__foundation.diagnostics()
  const digests = [], holds = [], states = [], visible = [], inputs = [], windows = [], failures = []
  let disconnect, observer, previousState, previousDisplay, run, wheelTimer, reverse
  const digest = SubtleCrypto.prototype.digest
  SubtleCrypto.prototype.digest = async function (algorithm, buffer) {
    const result = await digest.apply(this, arguments)
    if (manifest.some(file => file.bytes === buffer.byteLength)) {
      const hash = Array.from(new Uint8Array(result), b => b.toString(16).padStart(2, '0')).join('')
      const file = manifest.find(item => item.sha256 === hash)
      const row = { at: now(), url: file?.path ?? null, hash, length: buffer.byteLength }
      digests.push(row)
      const held = holds.find(gate => gate.url === row.url && !gate.row)
      if (held) {
        held.row = row
        row.gate = held.id
        // Simulate late delivery only. Never substitute an integrity result.
        await held.gate.promise
        row.releasedAt = now()
      }
    }
    return result
  }

  function record() {
    const d = diagnostics()
    const snapshot = { journey: d.journey, residency: d.residency, quality: d.quality, pending: d.pendingQuality }
    const key = JSON.stringify(snapshot)
    if (key === previousState) return
    previousState = key
    states.push({ at: now(), p: d.cameraProgress, target: d.cameraTargetProgress,
      owners: d.owners, resources: d.resources, ...structuredClone(snapshot) })
    if (reverse?.before && !reverse.announced && d.journey?.status === 'available') {
      reverse.announced = now()
      queueMicrotask(() => {
        if (!reverse.stopped) {
          emitWheel('tail')
          wheelTimer = setTimeout(() => { if (!reverse.stopped) emitWheel('end') }, 20)
        }
      })
    }
  }
  function display() {
    const status = document.querySelector('[data-testid=journey-status]')
    const bar = status?.querySelector('#journey-progress')
    if (!status || !bar) return
    const row = {
      state: status.dataset.state, section: status.dataset.section,
      value: bar.value, max: bar.max, label: bar.getAttribute('aria-label'),
      percent: status.querySelector('[data-testid=journey-percent]')?.textContent.trim(),
      description: bar.getAttribute('aria-describedby'),
    }
    const key = JSON.stringify(row)
    if (key === previousDisplay) return
    previousDisplay = key
    visible.push({ at: now(), ...row })
  }

  // Ignore the CSS outline when sampling a viewport PNG. The laboratory's
  // canvas has a known sRGB clear color; also reject flat frames of any color.
  function count(image, margin = 0) {
    const { data, width, height } = image
    let total = 0, foreground = 0, darkest = 255, lightest = 0
    for (let y = margin; y < height - margin; y++) {
      for (let x = margin; x < width - margin; x++) {
        const i = (y * width + x) * 4
        const r = data[i], g = data[i + 1], b = data[i + 2]
        total++
        if (data[i + 3] < 128) continue
        if (Math.max(Math.abs(r - 36), Math.abs(g - 59), Math.abs(b - 58)) > 12) foreground++
        const luma = Math.round(.2126 * r + .7152 * g + .0722 * b)
        darkest = Math.min(darkest, luma)
        lightest = Math.max(lightest, luma)
      }
    }
    return { width, height, total, foreground, contrast: lightest - darkest }
  }
  const grid = new OffscreenCanvas(96, 48)
  const buffer = grid.getContext('2d', { willReadFrequently: true })
  const clear = WebGL2RenderingContext.prototype.clear
  let pending
  WebGL2RenderingContext.prototype.clear = function (mask) {
    const result = clear.apply(this, arguments)
    if (!run || !(mask & this.COLOR_BUFFER_BIT) || !this.canvas?.matches?.('.runtimeHost canvas')) return result
    if (this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)) {
      // A synchronous offscreen warm-up can stall timers for more than 180ms.
      // Start just after this draw stack unwinds, not during the GPU probe.
      // The coordinator still awaits its promise. Use real event timestamps.
      if (reverse && !reverse.queued && !reverse.stopped) {
        const viewport = this.getParameter(this.VIEWPORT)
        if (viewport[2] === 32 && viewport[3] === 32) {
          reverse.queued = now()
          queueMicrotask(() => {
            if (reverse.stopped) return
            reverse.defaultRestored = this.getParameter(this.DRAW_FRAMEBUFFER_BINDING) === null
            if (reverse.defaultRestored) emitWheel('before')
          })
        }
      }
      return result
    }
    if (pending) return result
    const canvas = this.canvas
    const segment = run
    const start = window.__progressAudit.stats().draws
    // Several synchronous clears in one stack are not separate presented
    // frames. Sample the final color target before control returns to the UA.
    pending = true
    queueMicrotask(() => {
      pending = false
      try {
        const d = diagnostics()
        const drawCalls = window.__progressAudit.stats().draws - start
        buffer.clearRect(0, 0, grid.width, grid.height)
        buffer.drawImage(canvas, 0, 0, grid.width, grid.height)
        const pixels = count(buffer.getImageData(0, 0, grid.width, grid.height))
        const line = [now(), d.frameCount, d.cameraProgress, d.cameraTargetProgress, drawCalls,
          pixels.foreground, pixels.contrast]
        segment.frames.push(line)
        const flags = []
        if (!canvas.isConnected || !canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
            !canvas.clientWidth || !canvas.clientHeight) flags.push('hidden')
        if (!drawCalls || pixels.foreground < 5 || pixels.contrast < 16) flags.push('blank')
        if (segment.lock && (d.cameraProgress !== segment.lock.p || d.cameraTargetProgress !== segment.lock.p ||
            d.cameraMatrix.some((value, i) => value !== segment.lock.matrix[i]))) flags.push('camera-drift')
        if (flags.length) failures.push({ label: segment.label, line, flags })
      } catch (error) { failures.push({ label: segment.label, error: String(error) }) }
    })
    return result
  }

  function captureInput(event) {
    if (!run || !event.target?.closest?.('.runtimeHost')) return
    const point = event.touches?.[0] ?? event
    inputs.push({ at: now(), label: run.label, type: event.type, trusted: event.isTrusted,
      stamp: event.timeStamp, delta: event.deltaY, key: event.key, repeat: event.repeat,
      y: point.clientY, buttons: event.buttons, blocked: event.defaultPrevented })
  }
  const types = ['keydown', 'keyup', 'wheel', 'pointerdown', 'pointerup', 'pointermove',
    'touchstart', 'touchmove', 'touchend', 'touchcancel']
  function emitWheel(phase) {
    const target = document.querySelector('.runtimeHost canvas')
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: reverse.deltaY })
    const state = () => {
      const d = diagnostics()
      return { status: d.journey?.status, blocked: d.journey?.blocked, p: d.cameraProgress, target: d.cameraTargetProgress }
    }
    reverse[phase] = { at: now(), stamp: event.timeStamp, ...state() }
    target.dispatchEvent(event)
    reverse[phase].post = { at: now(), prevented: event.defaultPrevented, ...state() }
  }
  const stopWheels = () => {
    clearTimeout(wheelTimer)
    if (reverse) reverse.stopped = true
  }
  const end = () => {
    if (run) run.ended = now()
    run = undefined
  }
  window.__boundaryAudit = {
    start() {
      disconnect = window.__foundation.subscribe(record)
      observer = new MutationObserver(display)
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
      for (const type of types) document.addEventListener(type, captureInput, { passive: true })
      record()
      display()
    },
    begin(label, fixed) {
      end()
      const d = diagnostics()
      const lock = fixed ? { p: d.cameraProgress, matrix: [...d.cameraMatrix] } : null
      run = { label, started: now(), lock, frames: [] }
      windows.push(run)
    },
    end,
    arm(id, url) { holds.push({ id, url, gate: Promise.withResolvers() }) },
    held(id) { return holds.some(h => h.id === id && h.row && !h.row.releasedAt) },
    release(id) {
      const hold = holds.find(item => item.id === id)
      if (!hold?.row) throw new Error('No held digest: ' + id)
      hold.gate.resolve()
    },
    // One input at the last closed point, two continuations after release.
    // No clock override, mocked response to the renderer or stale events.
    wheels(deltaY) {
      if (reverse) throw new Error('Wheel series already armed')
      reverse = { deltaY, armedAt: now(), stopped: false }
    },
    stopWheels,
    async pixels(encoded) {
      const raw = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
      const image = await createImageBitmap(new Blob([raw], { type: 'image/png' }))
      try {
        const copy = new OffscreenCanvas(image.width, image.height)
        const view = copy.getContext('2d')
        view.drawImage(image, 0, 0)
        return count(view.getImageData(0, 0, image.width, image.height), 2)
      } finally { image.close() }
    },
    finish() {
      end()
      stopWheels()
      for (const hold of holds) hold.gate.resolve()
      for (const type of types) document.removeEventListener(type, captureInput)
      observer?.disconnect()
      disconnect?.()
      return { states, visible, digests, inputs, windows, failures, reverse,
        columns: ['atMs', 'frame', 'progress', 'target', 'drawCalls', 'nonBackgroundOf4608', 'lumaRange'] }
    },
  }
}
