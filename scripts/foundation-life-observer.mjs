import assert from 'node:assert/strict'
import path from 'node:path'
import { settleLayout } from './foundation-settings-proof.mjs'

// Test context only. Independently count the actual callbacks, contexts and
// event targets. Never infer a live renderer from the number of DOM nodes alone.
export function instrument(blockCreation) {
  const records = []
  const hosts = new Map()
  const contexts = []
  const pending = new Map()
  let current = null
  const totals = { visibilityBound: 0, visibilityRemoved: 0, contextCreations: 0, blocked: 0, draws: 0 }
  // Each runtime owns precisely one network hint listener of each kind.
  // Track native add/remove separately so a remount cannot mask leaks.
  const network = { online: { added: 0, removed: 0 }, offline: { added: 0, removed: 0 } }
  function kind(target, type) {
    if (target === window && (type === 'online' || type === 'offline')) return type
    if (target === document && type === 'visibilitychange') return 'visibility'
    if (target === document && type === 'focusin') return 'documentFocus'
    if (target === window && ['blur', 'focus'].includes(type)) return 'windowFocus'
    if (target instanceof HTMLCanvasElement && ['webglcontextlost', 'webglcontextrestored'].includes(type)) return type
    if (target instanceof MediaQueryList && target.media.includes('prefers-reduced-motion') && type === 'change') return 'motion'
    if (target instanceof HTMLElement && target.matches('.runtimeHost')) return 'host'
  }
  for (const method of ['addEventListener', 'removeEventListener']) {
    const original = EventTarget.prototype[method]
    EventTarget.prototype[method] = function (type, fn, options) {
      const result = original.apply(this, arguments)
      const bucket = kind(this, type)
      if (!bucket || !fn || options?.once) return result
      const capture = typeof options === 'boolean' ? options : Boolean(options?.capture)
      const i = records.findIndex(r => r.target === this && r.type === type && r.fn === fn && r.capture === capture)
      if (method === 'addEventListener' && i < 0) {
        records.push({ target: this, fn, type, capture, bucket })
        if (bucket === 'visibility') totals.visibilityBound++
        if (network[bucket]) network[bucket].added++
      } else if (method === 'removeEventListener' && i >= 0) {
        records.splice(i, 1)
        if (bucket === 'visibility') totals.visibilityRemoved++
        if (network[bucket]) network[bucket].removed++
      }
      return result
    }
  }
  for (const method of ['observe', 'unobserve', 'disconnect']) {
    const original = ResizeObserver.prototype[method]
    ResizeObserver.prototype[method] = function (element) {
      const result = original.apply(this, arguments)
      if (method === 'observe' && element.matches('.runtimeHost')) hosts.set(this, element)
      if (method === 'disconnect' || (method === 'unobserve' && hosts.get(this) === element)) hosts.delete(this)
      return result
    }
  }
  const get = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type) {
    if (type !== 'webgl2' && type !== 'webgl') return get.apply(this, arguments)
    if (blockCreation) { totals.blocked++; return null }
    const gl = get.apply(this, arguments)
    if (gl && !contexts.some(ref => ref.deref() === gl)) {
      contexts.push(new WeakRef(gl))
      totals.contextCreations++
    }
    return gl
  }

  // Count the next frame scheduled by a drawing callback. A controller may
  // use a fresh closure each frame to guard its generation, so callback
  // identity is not a stable key. Exclude unrelated UI and readiness checks.
  const raf = window.requestAnimationFrame.bind(window)
  const cancel = window.cancelAnimationFrame.bind(window)
  window.requestAnimationFrame = callback => {
    const id = raf(time => {
      pending.delete(id)
      current = { drew: false }
      try { callback.call(window, time) } finally { current = null }
    })
    pending.set(id, current)
    return id
  }
  window.cancelAnimationFrame = id => { pending.delete(id); cancel(id) }
  const proto = window.WebGL2RenderingContext?.prototype
  for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    if (!proto?.[method]) continue
    const original = proto[method]
    proto[method] = function () {
      totals.draws++
      if (current) current.drew = true
      return original.apply(this, arguments)
    }
  }
  window.__lifeAudit = {
    allowCreation() { blockCreation = false },
    read() {
      const listeners = {}
      for (const item of records) listeners[item.bucket] = (listeners[item.bucket] || 0) + 1
      const live = contexts.map(ref => ref.deref()).filter(gl => gl && !gl.isContextLost())
      return {
        ...totals, listeners, network, observers: hosts.size, liveContexts: live.length,
        detachedContexts: live.filter(gl => !gl.canvas.isConnected).length,
        pendingDraws: [...pending.values()].filter(origin => origin?.drew).length,
      }
    },
  }
}

export async function start(p, url, blocked = false) {
  await p.page.addInitScript(instrument, blocked)
  await p.page.emulateMedia({ reducedMotion: 'no-preference' })
  await p.page.goto(new URL('/foundation.html', url).href, { waitUntil: 'domcontentloaded' })
  await p.page.locator(blocked ? '#study-status[data-phase=error]' : '#study-status[data-phase=ready]').waitFor()
  await settleLayout(p.page)
}

function inspect() {
  const state = window.__foundation.diagnostics()
  const anchor = state.readingAnchor && document.getElementById(state.readingAnchor)
  const focus = document.activeElement
  return {
    ...state, native: window.__lifeAudit.read(),
    canvasCount: document.querySelectorAll('canvas').length, scrollY,
    anchorTop: anchor ? anchor.getBoundingClientRect().top : null,
    focus: focus.dataset.action ?? focus.dataset.testid ?? (focus.id || focus.tagName),
    focusTop: focus.getBoundingClientRect().top,
    uiAnchor: document.querySelector('main').dataset.readingAnchor || null,
  }
}

export function lifecycleProbe(page, evidence, proof) {
  const take = async id => {
    const d = await page.evaluate(inspect)
    proof.frames[id] = d
    assert.equal(d.activeCallbacks, d.activeLoop, id + ': one callback owner')
    assert.equal(d.visibilityListeners, 1)
    assert.equal(d.resizeObservers, 1)
    assert.equal(d.motionListeners, d.motionOverride === null ? 1 : 0)
    assert.equal(d.networkListeners, 2)
    for (const type of ['online', 'offline']) {
      const { added, removed } = d.native.network[type]
      assert.equal(added - removed, 1, id + ': exactly one live ' + type + ' handler')
      assert.equal(d.native.listeners[type], 1, id + ': native ' + type)
    }
    assert.equal(d.activeListeners, d.inputListeners + d.motionListeners + d.contextListeners +
      d.visibilityListeners + d.networkListeners)
    assert.equal(d.native.observers, 1, id + ': live ResizeObserver subscriptions')
    assert.equal(d.native.detachedContexts, 0)
    const listeners = d.native.listeners
    assert.equal(listeners.visibility, d.visibilityListeners, id + ': one visibility handler')
    assert.equal(listeners.motion ?? 0, d.motionListeners, id + ': OS motion subscription')
    assert.ok(listeners.host > 0 && d.inputListeners > 0)
    assert.equal(listeners.host + listeners.documentFocus + listeners.windowFocus, d.inputListeners,
      id + ': native host, document and window bindings match the input adapter')
    // Three attaches one internal pair in addition to the controller's own pair.
    const perEvent = d.contextListeners / 2 + d.activeRenderers
    assert.equal(listeners.webglcontextlost ?? 0, perEvent, id + ': context loss listeners')
    assert.equal(listeners.webglcontextrestored ?? 0, perEvent, id + ': restoration listeners')
    return d
  }
  const image = async name => {
    const file = name + '.png'
    await page.screenshot({ path: path.join(evidence, file), timeout: 15000 })
    proof.screens.push(file)
  }
  return { page, take, image, proof }
}

export function ready(d, loop = 1) {
  assert.equal(d.lifecycle, 'ready')
  assert.equal(d.loadPhase, 'ready')
  assert.equal(d.failureReason, null)
  assert.equal(d.activeLoads, 0)
  assert.equal(d.activeRenderers, 1)
  assert.equal(d.rendererCreates - d.rendererReleases, 1)
  assert.equal(d.canvasCount, 1)
  assert.equal(d.native.liveContexts, 1)
  assert.equal(d.contextListeners, 2)
  assert.equal(d.inputListeners, 17)
  assert.equal(d.activeListeners, 22 + d.motionListeners, '23 in device mode, 22 with an explicit motion preference')
  assert.equal(d.activeCallbacks, loop)
  assert.equal(d.native.pendingDraws, loop, 'Only one real rendering callback, or none while frozen')
  assert.equal(d.owners, 1)
  assert.ok(d.resources > 0 && d.labStats.meshes === 17 && d.frameCount > 0 && d.native.draws > 0)
}

export function stableBindings(a, b) {
  for (const key of ['visibilityListeners', 'contextListeners', 'resizeObservers', 'motionListeners',
    'inputListeners', 'networkListeners', 'activeListeners', 'activeRenderers']) assert.equal(a[key], b[key], 'Stable ' + key)
  assert.deepEqual(b.native.listeners, a.native.listeners, 'No accumulating listeners on any observed target')
}

export async function heldTransfer(page, path, run) {
  const gate = Promise.withResolvers()
  const complete = Promise.withResolvers()
  const requested = page.waitForRequest(path, { timeout: 25000 }).catch(error => error)
  await page.route(path, async route => {
    await gate.promise
    try { await route.continue(); complete.resolve() }
    catch (error) { complete.resolve(String(error)) }
  }, { times: 1 })
  const wait = async () => {
    const request = await requested
    if (request instanceof Error) throw request
    return new URL(request.url()).pathname
  }
  try {
    await run(wait)
  } finally { gate.resolve() }
  const error = await complete.promise
  if (error) assert.match(error, /aborted|cancelled/i)
}
