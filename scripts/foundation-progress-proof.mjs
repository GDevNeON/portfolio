import assert from 'node:assert/strict'
import { action, choose, closeSettings, focused, openSettings, settleLayout } from './foundation-settings-proof.mjs'
import { checkReady, checkScreen } from './foundation-progress-assertions.mjs'
import { runSample, accessibleCanvas } from './foundation-progress-samples.mjs'
import { compressed, full, tracer } from './foundation-progress-wire.mjs'

const gate = { state: { phase: 'preparing', step: 'compile', percent: 100 }, blocked: true, bar: true }
const projects = page => page.locator('header a[href="#projects"]')

async function otherLanguage(page, proof, specimen, locale) {
  await openSettings(page)
  await choose(page, 'locale', locale)
  await closeSettings(page)
  await settleLayout(page)
  await accessibleCanvas(page, proof, specimen, locale)
}

// Real 200, correct byte length, wrong SHA. A fresh user-initiated retry must
// reset the counter and go all the way through the unmodified WebGL path.
async function retry({ page, proof, next, wait, take, ready }) {
  const first = await next(full)
  checkScreen(await take('initial'), { greeting: true })
  first.send(first.length, true)
  await wait({ state: { phase: 'error' }, runtime: { lifecycle: 'failed' }, ui: 'error' })
  const failed = await take('integrity-error', true)
  assert.equal(failed.failureReason, 'asset-load')
  assert.equal(failed.loading.assets[0].status, 'failed')
  assert.equal(failed.loading.percent, 100)
  assert.equal(failed.native.draws, 0)
  assert.notEqual(proof.http[0].corruptedSha256, proof.http[0].sha256)
  await action(page, 'retry-runtime').focus()
  await page.keyboard.press('Enter')
  const replacement = await next(full)
  await wait({ after: failed.generation, state: { loaded: 0 }, runtime: { lifecycle: 'recovering' } })
  const pending = await take('retry-reset')
  assert.equal(pending.loading.percent, 0)
  assert.equal(pending.native.draws, 0)
  assert.ok(await focused(action(page, 'retry-runtime')))
  replacement.send(126701)
  await wait({ state: { loaded: 126701 } })
  replacement.send(replacement.length)
  await ready(failed.generation)
  const success = await take('retry-ready', true)
  checkReady(success, 'lab')
  assert.equal(success.ui.activeId, 'study-heading')
  assert.equal(success.native.blockedChecks, 0)
  await accessibleCanvas(page, proof, 'lab', 'vi')
  await otherLanguage(page, proof, 'lab', 'en')
}

async function readThroughDraw({ page, proof, take, ready, unblock }) {
  const header = await projects(page).elementHandle()
  await header.focus()
  await page.keyboard.press('Enter')
  await page.locator('#projects:focus').waitFor()
  await page.keyboard.press('Tab')
  const article = page.locator('article a').first()
  assert.ok(await focused(article), 'First project link via keyboard while compiling')
  const link = await article.elementHandle()
  const before = await take('reading-before', true)
  assert.equal(before.mode, 'reading')
  assert.equal(before.readingAnchor, await link.evaluate(el => el.closest('article').id))
  assert.equal(before.frameCount, 0)
  await unblock()
  await ready()
  const after = await take('reading-after', true)
  checkReady(after, 'lab')
  assert.equal(after.mode, 'reading')
  assert.equal(after.readingAnchor, before.readingAnchor)
  assert.ok(await link.evaluate(el => el.isConnected && document.activeElement === el))
  assert.ok(await header.evaluate(el => el.isConnected))
  assert.ok(Math.abs(before.ui.activeTop - after.ui.activeTop) <= 2, 'Focused reading line retained')
  await action(page, 'return-explore').click()
  await page.locator('.runtimeHost:focus').waitFor()
  await accessibleCanvas(page, proof, 'lab', 'vi')
}

async function draco({ page, proof, next, take, wait, ready }) {
  await page.locator('details.labControls > summary').click()
  await page.getByLabel('Tệp mẫu', { exact: true }).selectOption('draco')
  const previous = proof.frames['reading-after'].generation
  let base = 0
  for (const [i, url] of compressed.entries()) {
    const stream = await next(url)
    const chunk = Math.floor(stream.length * 0.417)
    stream.send(chunk)
    await wait({ after: previous, state: { phase: 'transferring', loaded: base + chunk }, bar: true })
    const partial = await take('draco-' + i, i === 1)
    checkScreen(partial)
    assert.equal(partial.loading.assets.length, 3)
    assert.equal(partial.loading.assets[i].receivedBytes, chunk)
    assert.equal(partial.loading.completedItems, i)
    assert.equal(partial.loading.totalItems, 3)
    assert.equal(partial.loading.total, proof.frames['draco-0'].loading.total)
    assert.ok(!partial.ui.screen.includes('Khám phá thế giới của NeON.'), 'No repeated greeting')
    base += stream.length
    stream.send(stream.length)
  }
  await ready(previous)
  const loaded = await take('draco-ready', true)
  checkReady(loaded, 'lab')
  assert.equal(loaded.codec, 'draco')
  assert.equal(loaded.meshes, 17)
  assert.equal(loaded.skins, 1)
  assert.equal(loaded.loading.total, base)
  assert.equal(loaded.loading.completedItems, 3)
  assert.ok(await page.locator('details.labControls').evaluate(el => el.open))
}

async function bytes(context) {
  const { page, next, wait, take } = context
  const file = await next(full)
  checkScreen(await take('zero', true), { greeting: true })
  const send = async (label, size) => {
    file.send(size)
    await wait({ bar: true, state: { loaded: size, step: 'transfer', slow: null } })
    const frame = await take(label)
    checkScreen(frame)
    assert.equal(frame.loading.percent, Math.floor(100 * size / file.length))
    assert.equal(frame.loading.total, file.length)
    return frame
  }
  await send('small', 71111)
  await send('quarter', 247123)
  await wait({ state: { slow: 'stalled' }, bar: true, slow: true })
  const stalled = await take('stalled', true)
  checkScreen(stalled, { slow: 'stalled' })
  assert.equal(stalled.loading.loaded, 247123, 'Wall time supplies no bytes')
  await action(page, 'pause').click()
  const paused = await send('resumed-data-paused-motion', 498654)
  assert.ok(paused.paused)
  assert.equal(paused.ui.slow, null)
  await action(page, 'pause').click()
  await send('almost', file.length - 1024)
  file.send(file.length)
  await wait(gate)
  const compiling = await take('compiling', true)
  checkScreen(compiling, { preparing: true })
  await wait({ ...gate, state: { ...gate.state, slow: 'preparing' }, slow: true })
  const slow = await take('slow-compile', true)
  checkScreen(slow, { preparing: true, slow: 'preparing' })
  await readThroughDraw(context)
  await draco(context)
}

function checkThresholds(proof) {
  const generation = proof.frames.zero.generation
  const events = proof.trace.events.filter(event => event.loading?.generation === generation)
  const find = predicate => events.find(event => predicate(event.loading))?.at
  const stalledMs = find(l => l.slow === 'stalled') - find(l => l.loaded === 247123)
  const preparingMs = find(l => l.slow === 'preparing') - find(l => l.percent === 100)
  proof.thresholds = { clock: 'performance.now(); no virtual time', stalledMs, preparingMs }
  // The timer is armed just before the observer receives each notification.
  assert.ok(stalledMs >= 7950 && preparingMs >= 19950, 'Slow notices never fire before the work is due')
  const markers = events.map(event => event.loading.phase)
  assert.ok(markers.includes('decoding') && markers.includes('preparing') && markers.includes('ready'))
  assert.ok(events.some(event => event.loading.step === 'draw' && event.draws === 0))
}

async function items({ page, proof, wait, next, take, ready, unblock }) {
  const file = await next(tracer)
  file.send(Math.floor(file.length / 2))
  await wait({ json: true, bar: true, state: { loaded: 0, total: 1, basis: 'items' } })
  const partial = await take('partial', true)
  checkScreen(partial, { greeting: true })
  assert.equal(partial.ui.locale, 'en')
  assert.equal(partial.reducedMotion, true)
  const header = await projects(page).elementHandle()
  await header.focus()
  file.send(file.length)
  await wait(gate)
  const compiling = await take('compiling', true)
  checkScreen(compiling, { preparing: true })
  assert.equal(compiling.loading.loaded, 1)
  assert.equal(compiling.loading.total, 1)
  await unblock()
  await ready()
  const after = await take('ready', true)
  checkReady(after, 'tracer')
  assert.equal(after.activeLoop, 0)
  assert.ok(await header.evaluate(el => el.isConnected && document.activeElement === el))
  await accessibleCanvas(page, proof, 'tracer', 'en')
  await otherLanguage(page, proof, 'tracer', 'vi')
}

// The UI correctly disables study changes during loading. Use the existing
// dev controller only to introduce an otherwise unreachable generation race.
async function stale({ page, next, wait, take, ready }) {
  const file = await next(full)
  file.send(file.length)
  await wait({ digest: true, state: { step: 'verify', percent: 100 }, bar: true })
  const blocked = await take('digest-held')
  assert.equal(blocked.frameCount, 0)
  await page.evaluate(() => window.__foundation.setSpecimen('tracer'))
  const replacement = await next(tracer)
  await wait({ after: blocked.generation, json: true, bar: true, state: { loaded: 0, basis: 'items' } })
  const pending = await take('replacement')
  await page.evaluate(() => window.__progressAudit.releaseDigest())
  const late = await take('late-callback')
  checkScreen(late)
  assert.ok(late.native.digestReleased)
  assert.deepEqual(late.loading, pending.loading)
  assert.equal(late.native.draws, 0)
  assert.equal(late.activeLoads, 1)
  replacement.send(replacement.length)
  await ready(blocked.generation)
  const success = await take('new-generation-ready')
  checkReady(success, 'tracer')
  assert.equal(success.generation, pending.generation)
  assert.equal(success.activeLoads, 0)
}

export async function verifyRealProgress(page, origin, evidence, receipt, observe, wire) {
  const report = receipt.realProgress = {
    transport: 'Loopback Vite, fixed real file hashes; HTTP responses are paced, not bandwidth measurements.',
    method: 'Actual entry, native reads, SHA, GLTF/Draco, shader linking and draw calls. No virtual app clocks.',
    scenarios: [],
  }
  receipt.limitations.push('Controlled stream lengths; one deliberate integrity failure; delayed shader completion and delayed digest delivery are injected by Playwright.',
    'The stale-study race uses the existing dev controller. Optional, cached, empty and conflicting manifests are unit scenarios, not live application data.')
  const cases = [
    [{ id: 'retry', order: [full, full] }, retry],
    [{ id: 'bytes', order: [full, ...compressed], holdCompile: true }, bytes],
    [{ id: 'items', order: [tracer], query: '?sample=tracer&locale=en&theme=dark', reduced: true, holdCompile: true }, items],
    [{ id: 'stale', order: [full, tracer], holdDigest: true }, stale],
  ]
  for (const [options, check] of cases) {
    // Keep only one active WebGL page. The harness page stays blank until
    // the last case, so a previous animated lab cannot skew the real timers.
    const surface = options.id === 'stale' ? page : await page.context().browser().newPage({
      viewport: options.id === 'items' ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    })
    if (surface !== page) observe(surface)
    try {
      await runSample({ page: surface, evidence, wire, origin, report }, options, check)
      const proof = report.scenarios.at(-1)
      const { stats, events } = proof.trace
      if (options.id === 'bytes') checkThresholds(proof)
      if (options.holdCompile) {
        proof.compileGate = stats.khrNative ? 'Native KHR completion delayed' : 'Simulated KHR completion after real link'
        if (!stats.khrNative) receipt.limitations.push('No KHR in ' + options.id + '; real LINK_STATUS with simulated completion signal.')
      }
      if (['retry', 'stale'].includes(options.id)) {
        const superseded = events.find(e => e.loading)?.loading.generation
        assert.ok(!events.some(e => e.loading?.generation === superseded && e.loading.phase === 'ready'))
      }
    } catch (error) {
      report.scenarios.at(-1).status = 'failed'
      throw error
    } finally {
      if (surface !== page) await surface.close()
    }
  }
}
