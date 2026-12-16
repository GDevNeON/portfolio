import assert from 'node:assert/strict'
import path from 'node:path'
import { instrumentProgress } from './foundation-progress-observer.mjs'
import { checkTrace } from './foundation-progress-assertions.mjs'
import { settleLayout } from './foundation-settings-proof.mjs'

function sample() {
  const get = selector => document.querySelector(selector)
  const text = selector => get(selector)?.textContent.replace(/\s+/g, ' ').trim() ?? null
  const stage = get('[data-testid=loading-screen]')
  const progress = get('#loading-progress')
  const status = get('#study-status')
  const ornament = get('[data-testid=loading-path]')
  const d = window.__foundation.diagnostics()
  return {
    generation: d.generation, lifecycle: d.lifecycle, loadPhase: d.loadPhase, loading: d.loading,
    specimen: d.specimen, frameCount: d.frameCount, mode: d.mode, readingAnchor: d.readingAnchor,
    paused: d.paused, reducedMotion: d.reducedMotion, motionOverride: d.motionOverride,
    activeRenderers: d.activeRenderers, activeLoads: d.activeLoads, activeLoop: d.activeLoop,
    owners: d.owners, resources: d.resources, failureReason: d.failureReason,
    codec: d.asset?.codec, meshes: d.labStats?.meshes, skins: d.labStats?.skins,
    native: window.__progressAudit.stats(),
    ui: {
      locale: get('main')?.lang, heading: text('#study-heading'),
      canvasCount: document.querySelectorAll('.runtimeHost canvas').length,
      failures: document.querySelectorAll('[data-testid=runtime-recovery]').length,
      screen: text('[data-testid=loading-screen]'), percent: text('[data-testid=loading-percent]'),
      phase: stage?.dataset.phase, step: stage?.dataset.step, generation: Number(stage?.dataset.generation) || null,
      stepText: text('#loading-step'), slow: text('#loading-slow'), slowFlag: stage?.dataset.slow ?? null,
      progress: progress && { value: progress.value, max: progress.max, label: progress.getAttribute('aria-label'),
        description: progress.getAttribute('aria-describedby') },
      basis: text('#loading-basis'), barBasis: stage?.dataset.basis, notice: text('#study-status'),
      statusRole: status?.getAttribute('role'), ornamentHidden: ornament?.getAttribute('aria-hidden'),
      images: stage?.querySelectorAll('img, image').length,
      moving: ornament?.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length,
      scroll: scrollY, activeTag: document.activeElement.tagName, activeId: document.activeElement.id,
      activeTop: document.activeElement.getBoundingClientRect().top,
    },
  }
}

export async function accessibleCanvas(page, proof, specimen, locale) {
  const titles = {
    vi: { lab: 'Bản thử vật liệu', tracer: 'Bản thử hình khối' },
    en: { lab: 'Material study', tracer: 'Geometry study' },
  }
  const title = titles[locale][specimen]
  const heading = page.locator('#study-heading')
  assert.equal(await heading.innerText(), title)
  const canvas = page.locator('.runtimeHost').getByRole('img', { name: title, exact: true })
  assert.equal(await canvas.count(), 1, 'One accessible ' + title)
  assert.equal(await canvas.getAttribute('aria-labelledby'), 'study-heading')
  assert.ok(await canvas.evaluate(el => el.tagName === 'CANVAS' && el.width > 0 && el.height > 0))
  proof.names.push({ specimen, locale, title, labelledBy: 'study-heading' })
}

export async function runSample(context, options, check) {
  const { page, evidence, wire, origin, report } = context
  const { id, query = '', reduced = false, order, holdCompile = false, holdDigest = false } = options
  const proof = { id, query, reduced, holdCompile, holdDigest, frames: {}, names: [], screenshots: [] }
  report.scenarios.push(proof)
  const shot = async name => {
    const filename = 'progress-' + id + '-' + name + '.png'
    await page.screenshot({ path: path.join(evidence, filename), timeout: 20000 })
    proof.screenshots.push(filename)
  }
  const take = async (label, image = false) => {
    await settleLayout(page)
    const state = await page.evaluate(sample)
    proof.frames[label] = state
    if (image) await shot(label)
    return state
  }
  const wait = args => page.evaluate(criteria => window.__progressAudit.wait(criteria), args)
  const ready = after => wait({ after, state: { phase: 'ready' }, runtime: { lifecycle: 'ready' }, ui: 'ready' })
  const unblock = () => page.evaluate(() => window.__progressAudit.releaseCompile())
  const finish = () => page.evaluate(() => window.__progressAudit.finish())
  try {
    const read = await wire.attach(page, origin, proof)
    const next = async url => {
      const stream = await read()
      assert.equal(stream.url, url)
      return stream
    }
    await page.addInitScript(instrumentProgress, { holdCompile, holdDigest, fullSize: wire.fullSize })
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    const response = await page.goto(origin + '/foundation.html' + query, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200)
    await page.getByTestId('loading-screen').waitFor()
    await page.waitForFunction(() => window.__foundation?.diagnostics().loading?.phase === 'transferring')
    await page.evaluate(() => window.__progressAudit.start())
    await wait({ bar: true, state: { phase: 'transferring', loaded: 0 } })
    await check({ page, proof, next, take, wait, ready, unblock })
    proof.trace = await finish()
    checkTrace(proof, order)
    proof.status = 'pass'
  } catch (error) {
    proof.status = 'failed'
    proof.failure = error.stack ?? String(error)
    if (!page.isClosed()) {
      try { proof.last = await page.evaluate(sample) } catch (e) { proof.snapshotError = String(e) }
      try { proof.trace ??= await finish() } catch (e) { proof.traceError = String(e) }
      try { await shot('failure') } catch (e) { proof.imageError = String(e) }
    }
    throw error
  }
}
