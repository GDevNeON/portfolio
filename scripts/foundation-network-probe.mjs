import assert from 'node:assert/strict'
import path from 'node:path'
import { settleLayout } from './foundation-settings-proof.mjs'

export const copy = {
  vi: {
    offline: 'Mất kết nối. Bạn vẫn xem được phần đã tải.',
    resuming: 'Đã kết nối lại. Đang tải tiếp.',
    resumed: 'Đã kết nối lại.',
    optional: 'Một chi tiết chưa tải được. Bạn có thể tiếp tục xem cảnh.',
    failed: 'Cảnh gặp sự cố khi mở. Thử tải lại cảnh hoặc đọc nội dung bên dưới.',
    repeated: 'Lần thử này chưa mở được cảnh. Bạn vẫn có thể đọc nội dung bên dưới.',
    retry: 'Thử lại cảnh',
  },
  en: {
    offline: 'You’re offline. Loaded content is still available.',
    resuming: 'Connection restored. Loading resumed.',
    resumed: 'Connection restored.',
    optional: 'One detail couldn’t load. You can keep exploring the scene.',
    failed: 'This scene couldn’t open. Retry the scene or read the content below.',
    repeated: 'The retry couldn’t open the scene. You can still read the content below.',
    retry: 'Retry scene',
  },
}

function reached(check) {
  const d = window.__foundation?.diagnostics()
  const status = document.querySelector('#study-status')
  if (!d || !status) return false
  if (check.network && status.dataset.network !== check.network) return false
  if (check.lifecycle && d.lifecycle !== check.lifecycle) return false
  if (check.phase && (d.loadPhase !== check.phase || status.dataset.phase !== check.phase)) return false
  if (check.after !== undefined && d.generation <= check.after) return false
  if (check.card && document.querySelector('[data-testid=runtime-recovery]')?.dataset.state !== check.card) return false
  if (check.p !== undefined && (d.cameraProgress !== check.p || d.cameraTargetProgress !== check.p)) return false
  if (check.loaded !== undefined && d.loading?.loaded !== check.loaded) return false
  if (check.transferred !== undefined && d.journey?.loading?.loaded !== check.transferred) return false
  if (check.journey && (d.journey?.status !== check.journey ||
    document.querySelector('[data-testid=journey-status]')?.dataset.state !== check.journey)) return false
  if (check.missing !== undefined && d.missingTransfers !== check.missing) return false
  if (check.resumes !== undefined && d.automaticResumes !== check.resumes) return false
  if (check.warning && !document.querySelector('[data-testid=detail-warning]')) return false
  if (check.resident && !check.resident.every(name => d.residency.resident.includes(name))) return false
  return true
}

function snapshot() {
  const d = window.__foundation.diagnostics()
  const status = document.querySelector('#study-status')
  const card = document.querySelector('[data-testid=runtime-recovery]')
  const journey = document.querySelector('[data-testid=journey-status]')
  const clean = node => node?.innerText.replace(/\s+/g, ' ').trim()
  const el = document.activeElement
  const anchor = d.readingAnchor && document.getElementById(d.readingAnchor)
  const network = window.__lifeAudit?.read()
  return {
    at: performance.now(), lifecycle: d.lifecycle, loadPhase: d.loadPhase, generation: d.generation,
    loadAttempts: d.loadAttempts, recoveryAttempts: d.recoveryAttempts, activeLoads: d.activeLoads,
    failureReason: d.failureReason, retryFailed: d.retryFailed, quality: d.quality, codec: d.assetCodec,
    network: d.network, automaticResumes: d.automaticResumes, missingTransfers: d.missingTransfers,
    resumeBytes: d.resumeBytes, resumeLimit: d.resumeLimit, online: navigator.onLine,
    loading: d.loading, journey: d.journey, residency: d.residency,
    p: d.cameraProgress, target: d.cameraTargetProgress, pose: d.cameraPose, frameCount: d.frameCount,
    matrix: d.cameraMatrix, projection: d.projectionMatrix, viewport: d.viewport, ambient: d.ambientSeconds,
    mode: d.mode, anchor: d.readingAnchor, anchorTop: anchor ? anchor.getBoundingClientRect().top : null,
    paused: d.paused, reduced: d.reducedMotion, hold: d.hold, hidden: d.hidden,
    inputListeners: d.inputListeners, visibilityListeners: d.visibilityListeners, motionListeners: d.motionListeners,
    networkListeners: d.networkListeners, contextListeners: d.contextListeners, activeListeners: d.activeListeners,
    renderers: d.activeRenderers, loop: d.activeLoop, canvas: document.querySelectorAll('.runtimeHost canvas').length,
    calls: d.render?.calls, triangles: d.render?.triangles, owners: d.owners, resources: d.resources,
    memory: d.memory, native: network,
    ui: {
      locale: document.querySelector('main').lang, message: clean(status), role: status?.getAttribute('role'),
      liveCount: document.querySelectorAll('#study-status').length, atomic: status?.getAttribute('aria-atomic'),
      network: status?.dataset.network, notice: clean(document.querySelector('[data-testid=network-status]')),
      card: card?.dataset.state, retry: clean(card?.querySelector('[data-action=retry-runtime]')),
      retryDisabled: card?.querySelector('[data-action=retry-runtime]')?.getAttribute('aria-disabled'),
      journey: clean(journey), optional: clean(journey?.querySelector('[data-testid=detail-warning]')),
      percent: clean(journey?.querySelector('[data-testid=journey-percent]')),
      focus: el.dataset.action ?? el.dataset.testid ?? (el.id || el.closest('article')?.id || el.tagName),
      focusTop: el.getBoundingClientRect().top, focusBottom: el.getBoundingClientRect().bottom,
      scroll: scrollY, width: innerWidth, height: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth,
    },
  }
}

function audit(frame, locale) {
  const n = frame.network
  const ui = frame.ui
  assert.equal(ui.locale, locale)
  assert.equal(ui.liveCount, 1)
  assert.equal(ui.role, 'status')
  assert.equal(ui.atomic, 'true')
  assert.ok(ui.overflow <= 1, 'No horizontal overflow, including translated failures')
  const flags = ['offline', 'resuming', 'resumed'].filter(key => n[key])
  assert.ok(flags.length <= 1)
  assert.equal(ui.network, flags[0] ?? 'online')
  assert.equal(ui.notice, flags[0] ? copy[locale][flags[0]] : undefined)
  assert.equal(n.offline, !frame.online)
  assert.equal(frame.networkListeners, 2)
  assert.equal(frame.activeListeners, frame.inputListeners + frame.motionListeners + frame.visibilityListeners +
    frame.networkListeners + frame.contextListeners)
  if (frame.native) {
    for (const type of ['online', 'offline']) {
      const totals = frame.native.network[type]
      assert.equal(totals.added - totals.removed, 1, type + ' subscription')
      assert.equal(frame.native.listeners[type], 1)
    }
  }
  assert.ok(frame.resumeBytes >= 0 && frame.resumeBytes <= frame.resumeLimit)
  assert.ok(Number.isInteger(frame.missingTransfers) && frame.missingTransfers >= 0)
  assert.ok(Number.isInteger(frame.automaticResumes) && frame.automaticResumes >= 0)
  assert.ok(frame.activeLoads <= 1 && frame.renderers <= 1 && frame.loop <= 1)
  assert.ok(frame.residency.peakTransfers <= 2)
}

export function ready(frame) {
  assert.equal(frame.lifecycle, 'ready')
  assert.equal(frame.loadPhase, 'ready')
  assert.equal(frame.activeLoads, 0)
  assert.equal(frame.renderers, 1)
  assert.equal(frame.canvas, 1)
  assert.equal(frame.activeListeners, 23)
  assert.ok(frame.owners > 0 && frame.resources > 0)
  assert.ok(frame.calls > 0 && frame.triangles > 0 && frame.frameCount > 0)
  if (frame.native) {
    assert.equal(frame.native.liveContexts, 1)
    assert.equal(frame.native.detachedContexts, 0)
  }
}

export function failed(frame, repeated = false) {
  const t = copy[frame.ui.locale]
  assert.equal(frame.lifecycle, 'failed')
  assert.equal(frame.failureReason, 'asset-load')
  assert.equal(frame.retryFailed, repeated)
  assert.equal(frame.ui.card, repeated ? 'retry-failed' : 'failed')
  assert.ok(frame.ui.message.includes(repeated ? t.repeated : t.failed), frame.ui.message)
  assert.equal(frame.ui.retry, t.retry)
  assert.equal(frame.ui.retryDisabled, 'false')
  if (frame.native) {
    assert.equal(frame.native.liveContexts, 0)
    assert.equal(frame.native.detachedContexts, 0)
    assert.equal(frame.native.pendingDraws, 0)
  }
  assert.doesNotMatch(frame.ui.message, /(?:TypeError|stack trace|Failed to fetch|\.tsx?:\d+|net::ERR_|Uncaught)/)
  for (const key of ['canvas', 'activeLoads', 'owners', 'resources', 'loop', 'renderers']) {
    assert.equal(frame[key], 0, 'Failed scene releases ' + key)
  }
}

export function stable(before, after, checkFocus = true) {
  assert.equal(after.p, before.p, 'Network does not advance progress')
  assert.equal(after.target, before.target, 'Network does not queue travel')
  assert.deepEqual(after.pose, before.pose)
  if (before.lifecycle === 'ready' && after.lifecycle === 'ready') {
    assert.deepEqual(after.matrix, before.matrix)
    if (before.viewport.width === after.viewport.width && before.viewport.height === after.viewport.height) {
      assert.deepEqual(after.projection, before.projection)
    }
  }
  assert.equal(after.quality, before.quality)
  assert.equal(after.paused, before.paused)
  assert.equal(after.reduced, before.reduced)
  if (checkFocus) {
    assert.equal(after.mode, before.mode)
    assert.equal(after.anchor, before.anchor)
    assert.equal(after.ui.focus, before.ui.focus)
  }
}

export function networkProbe(page, evidence, proof) {
  const wait = async check => {
    try { await page.waitForFunction(reached, check, { timeout: 18000 }) }
    catch (error) { throw Error('Network state not reached: ' + JSON.stringify(check) + ' ' + error.message) }
  }
  const take = async (id, screenshot = true) => {
    await settleLayout(page)
    const frame = proof.frames[id] = await page.evaluate(snapshot)
    if (screenshot) {
      const filename = 'network-' + proof.id + '-' + proof.locale + '-' + id + '.png'
      await page.screenshot({ path: path.join(evidence, filename), timeout: 15000 })
      frame.screen = filename
    }
    audit(frame, proof.locale)
    return frame
  }
  // Check the actual shared articles, original destinations and reading
  // order without placing source text or a personal address in the receipt.
  const content = async label => {
    const row = await page.evaluate(async () => {
      const { foundationContent: source } = await import('/src/foundation/config/content.ts')
      const section = document.querySelector('.portfolioContent')
      const articles = [...section.querySelectorAll('article')]
      const links = [...section.querySelectorAll('a')]
      const target = [...source.projects.map(p => p.link), 'mailto:' + source.email, source.github]
      const card = document.querySelector('[data-testid=runtime-recovery]')
      return {
        sections: document.querySelectorAll('.portfolioContent').length,
        articleCount: articles.length,
        exactArticles: source.projects.every((p, i) => articles[i].id === p.id &&
          articles[i].querySelector('h3').textContent === p.title && articles[i].querySelector('p').textContent === p.description),
        links: links.length, exactOrder: links.every((a, i) => a.getAttribute('href') === target[i] &&
          a.tabIndex === 0 && !a.closest('[inert],[hidden]') && a.getClientRects().length > 0),
        headings: [...section.querySelectorAll('h2')].map(h => h.id),
        afterFailure: !card || !!(card.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING),
        header: [...document.querySelectorAll('header nav a')].map(a => a.hash),
      }
    })
    proof.content[label] = row
    assert.equal(row.sections, 1)
    assert.equal(row.articleCount, 3)
    assert.equal(row.links, 5)
    assert.ok(row.exactArticles && row.exactOrder && row.afterFailure)
    assert.deepEqual(row.headings, ['projects', 'contact'])
    assert.ok(row.header.includes('#projects') && row.header.includes('#contact'))
  }
  return { page, take, wait, content, proof, snapshot }
}
