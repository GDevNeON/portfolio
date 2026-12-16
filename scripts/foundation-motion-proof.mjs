import assert from 'node:assert/strict'
import path from 'node:path'
import { writeFile } from 'node:fs/promises'
import { inspector } from './foundation-controls-visual.mjs'
import { settleLayout } from './foundation-settings-proof.mjs'
import { full } from './foundation-progress-wire.mjs'
import { observe, inventory, resting } from './foundation-motion-observe.mjs'
import { interrupted, liveRhythms, ownerCycles } from './foundation-motion-reveal.mjs'
import { panels, still } from './foundation-motion-controls.mjs'
import { themeMotion } from './foundation-motion-theme.mjs'
import { glyphs } from './foundation-motion-text.mjs'
import { loadWithMotion } from './foundation-motion-loader.mjs'
import { motionClips } from './foundation-motion-clips.mjs'

const wide = { width: 1280, height: 800 }
const medium = { width: 768, height: 960 }
const narrow = { width: 320, height: 800 }
const scenarios = [
  ['rhythms', liveRhythms, wide],
  ['press-panels', panels, wide],
  ['pause-hidden', interrupted, wide, { actions: ['pause','hidden'] }],
  ['skip-leave', interrupted, wide, { actions: ['skip','leave'] }],
  ['locale', interrupted, wide, { actions: ['locale'] }],
  ['hidden-reduced', interrupted, wide, { actions: ['hidden-reduced'] }],
  ['theme', themeMotion, wide],
  ['type', glyphs, medium],
  ['reduced-touch', still, narrow, { params: { theme: 'dark', locale: 'en' }, reduced: true, touch: true }],
  ['loader', loadWithMotion, wide, { hold: true }],
  ['strict-remount', ownerCycles, wide],
  ['clips', motionClips, wide],
]

async function inspect(c, url, wire, check) {
  const { page, proof, options } = c
  const target = new URL('/foundation.html', url)
  target.search = new URLSearchParams(options.params ?? {}).toString()
  proof.entry = target.pathname + target.search
  // All non-loader cases use normal, uncontrolled response bodies. The
  // original proof wire still rejects nonlocal URLs in every test context.
  const next = await wire.attach(page, url, proof, { networkPaths: options.hold ? [full] : [] })
  const response = await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 60000 })
  assert.equal(response.status(), 200)
  if (options.hold) {
    c.stream = await next()
    await page.getByTestId('loading-path').waitFor()
    await page.locator('#loading-progress').waitFor()
  } else await page.locator('#study-status[data-phase=ready]').waitFor()
  await settleLayout(page)
  await observe(page, proof)
  assert.ok(await page.evaluate(() => typeof window.__foundationRemount === 'function'), 'Development StrictMode entry')
  if (!options.hold) resting(await inventory(page))
  await check(c)
  proof.poolAtExit = await inventory(page)
  resting(proof.poolAtExit)
  assert.deepEqual(proof.foreign, [])
  assert.deepEqual(proof.findings, [], JSON.stringify(proof.findings))
}

export async function motionPolicy(first, origin, evidence, receipt, observePage, wire) {
  const browser = first.context().browser()
  const report = receipt.motionPolicy = {
    planned: scenarios.map(([id]) => id), scenarios: [],
    method: 'Live application GSAP 3.15.0 root, DOM, ticker and wall samples. Separate controlled video sampling pass.',
    media: 'Local Windows headless browser. Silent WebM VP8 samples. The clip frame rate is authored, not measured throughput.',
  }
  receipt.limitations.push(
    'Foreground clock samples are from requestAnimationFrame. No correction is made for slow browser frames.',
    'Keyboard/pointer triggers are browser input. Precise interruptions call actual controls in the page; hidden uses document visibility event/property simulation, not physical tab suspension.',
    'The loader stream is a real, locally gated transfer, not a network benchmark. Text zoom, viewport and media preferences are simulated.',
    'The three evidence-only clips sample the existing GSAP timeline in a separate document every 20 ms. They are not real-time recordings or device acceptance.',
    'Contrast measures computed foreground and local paper before modal scrim composition. Text ink bounds use Chromium metrics.')
  for (const [i, [id, check, viewport, options = {}]] of scenarios.entries()) {
    const proof = { id, status: 'incomplete', timestamp: new Date().toISOString(), viewport, options,
      screens: [], targets: {}, styles: {}, findings: [] }
    report.scenarios.push(proof)
    const page = i === 0 ? first : await browser.newPage({
      viewport, locale: 'en-US', reducedMotion: options.reduced ? 'reduce' : 'no-preference',
      ...(options.touch ? { hasTouch: true, isMobile: true } : {}),
    })
    if (page !== first) observePage(page)
    async function shot(name) {
      await settleLayout(page)
      const file = 'motion-' + id + '-' + name + '.png'
      assert.ok(!proof.screens.includes(file))
      const bytes = await page.screenshot({ timeout: 18000 })
      await writeFile(path.join(evidence, file), bytes, { flag: 'wx' })
      proof.screens.push(file)
    }
    const c = { ...inspector(page, evidence, proof), evidence, options, shot }
    try {
      await inspect(c, origin, wire, check)
      proof.status = 'pass'
    } catch (error) {
      proof.status = 'failed'
      proof.failure = error.stack ?? String(error)
      if (!page.isClosed()) {
        try { await shot('unexpected-failure') } catch (e) { proof.captureError = String(e) }
      }
    } finally {
      if (!page.isClosed()) await page.close()
      proof.completedAt = new Date().toISOString()
    }
  }
  const failed = report.scenarios.filter(s => s.status !== 'pass')
  assert.deepEqual(failed.map(s => s.id), [], 'Motion: ' +
    JSON.stringify(failed.map(s => [s.id, s.failure?.split('\n')[0], s.findings.slice(0, 2)])))
}
