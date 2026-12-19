import assert from 'node:assert/strict'
import { settleLayout } from './foundation-settings-proof.mjs'
import { inspector } from './foundation-controls-visual.mjs'
import { markLegacy } from './foundation-design-transport.mjs'
import { checkFonts, watchFonts } from './foundation-controls-fonts.mjs'
import { frames, legacyScope, openSpecimens, theme, textGeometry, safeText } from './foundation-controls-layout.mjs'
import { desktop, recovery, touch, tracer } from './foundation-controls-interactions.mjs'
import { checkFixture, checkGuard } from './foundation-controls-menu.mjs'

async function closeSpecimens(c, touch) {
  const { page, proof } = c
  const close = page.locator('#study-specimens [data-action=close-specimens]')
  if (touch) await close.tap()
  else await close.press('Escape')
  await page.getByTestId('type-comparison').waitFor({ state: 'detached' })
  await settleLayout(page)
  const opener = proof.frames.returnFocus = await page.locator('#study-specimens > summary').evaluate(node => ({
    focus: node === document.activeElement, closed: !node.parentElement.open,
    top: node.getBoundingClientRect().top, bottom: node.getBoundingClientRect().bottom, height: innerHeight,
  }))
  assert.ok(opener.focus && opener.closed && opener.top >= -1 && opener.bottom <= opener.height + 1)
}

async function samples(c, complete) {
  await openSpecimens(c)
  await checkFonts(c, complete)
  await frames(c, 'wide')
  await closeSpecimens(c, false)
}

async function compact(c) {
  const { page, targets, proof, shot } = c
  await touch(c)
  await openSpecimens(c)
  await frames(c, 'narrow', true)
  await closeSpecimens(c, true)
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await settleLayout(page)
  const enlarged = await theme(c, 'enlarged', 'dark')
  assert.equal(enlarged.root, 32)
  const title = page.locator('#study-heading')
  await title.scrollIntoViewIfNeeded()
  const dimensions = proof.frames.enlarged = await title.evaluate(node => ({
    font: getComputedStyle(node).fontSize, text: node.textContent,
    overflowX: node.scrollWidth - node.clientWidth, overflowY: node.scrollHeight - node.clientHeight,
  }))
  dimensions.geometry = await title.evaluateAll(textGeometry)
  assert.equal(dimensions.geometry.length, 1)
  safeText(dimensions.geometry, c.record, 'narrow-double')
  await targets('touch-double')
  await shot('narrow-double')
}

function denyRenderer() {
  window.__controlsDenyContext = true
  const native = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (window.__controlsDenyContext && type.startsWith('webgl')) return null
    return native.call(this, type, ...rest)
  }
}

const desktopSize = { width: 1280, height: 800 }
const tablet = { width: 768, height: 960 }
const small = { width: 320, height: 800 }
const scenarios = [
  ['desktop', desktop, desktopSize],
  ['type-and-frames', samples, desktopSize, { fonts: true }],
  ['compact', compact, small, { touch: true, params: { theme: 'dark', locale: 'en', frameFixture: 'portrait' } }],
  ['journey', checkGuard, tablet],
  ['tracer', tracer, tablet, { params: { sample: 'tracer', locale: 'en', theme: 'dark' } }],
  ['tracer-retry', recovery, tablet, { deny: true, params: { sample: 'tracer' } }],
  ...['empty','single','partial','overflow'].map((name, i) => ['menu-' + name, c => checkFixture(c, name),
    name === 'overflow' ? { width: 390, height: 844 } : i % 2 ? small : tablet, { params: { locale: i % 2 ? 'en' : 'vi', menuFixture: name } }]),
  ['legacy', null, desktopSize, { legacy: true }],
]

async function inspect(page, origin, proof, check, options, evidence) {
  const controls = inspector(page, evidence, proof)
  if (options.legacy) {
    const { startFoundationServer } = await import('./foundation-server.mjs')
    const server = await startFoundationServer({ legacy: true })
    try {
      await legacyScope(page, server, proof)
    } finally {
      // This client owns the separate legacy server. Never tear down Vite
      // or its HMR socket underneath a live page, including on assertion error.
      try {
        markLegacy(page, 'closing-page')
        if (!page.isClosed()) await page.close()
      } finally {
        markLegacy(page, 'closing-server')
        await server.close()
        markLegacy(page, 'server-closed')
      }
    }
    return
  }
  const destination = new URL('/foundation.html', origin)
  destination.search = new URLSearchParams(options.params ?? {}).toString()
  proof.entry = destination.pathname + destination.search
  const fonts = options.fonts ? watchFonts(page, origin, proof) : null
  if (options.deny) await page.addInitScript(denyRenderer)
  // Cold Vite dependency optimization precedes the first interaction.
  const response = await page.goto(destination.href, { timeout: 240000, waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  await page.locator('#study-status[data-phase=' + (options.deny ? 'error' : 'ready') + ']').waitFor()
  await settleLayout(page)
  assert.equal(await page.locator('main.foundationRoot').getAttribute('lang'), proof.locale)
  await check(controls, fonts)
  assert.deepEqual(proof.findings, [], 'Rendered control findings: ' + JSON.stringify(proof.findings))
}

export async function semanticControls(first, origin, evidence, receipt, observe) {
  const browser = first.context().browser()
  const report = receipt.semanticControls = {
    method: 'Live entries; computed colors and bounds, real keyboard and browser touch input, CDP glyph inspection.',
    planned: scenarios.map(([id]) => id), scenarios: [],
  }
  receipt.limitations.push(
    'Headless browser. Mobile pointer, viewport and 200% root font size are emulated, not hardware or system zoom.',
    'Controls use the real components. Menu lists and the portrait-shaped project example are labelled dev fixtures, not personal imagery.',
    'Font probes clone only the current specimen for the alternate weight. Actual and probe measurements remain separate.',
    'A single annex transfer is held in the test context. Tracer recovery denies WebGL creation deliberately; native context restoration has its own suite.',
    'Raw line-box excess is retained. Clipping uses live text Ranges; ink estimates use Chromium TextMetrics for padding and sibling checks.',
    'Semantic checks do not approve font choice, art, visual score, frame budgets or a target device.')
  for (const [index, [id, check, viewport, options = {}]] of scenarios.entries()) {
    const proof = {
      id, status: 'incomplete', timestamp: new Date().toISOString(), viewport, locale: options.params?.locale || 'vi',
      screens: [], frames: {}, targets: {}, styles: {}, tokens: {}, findings: [],
    }
    report.scenarios.push(proof)
    const page = index === 0 ? first : await browser.newPage({
      viewport, locale: 'en-US', ...(options.touch ? { hasTouch: true, isMobile: true } : {}),
    })
    if (page !== first) observe(page)
    try {
      await inspect(page, origin, proof, check, options, evidence)
      proof.status = 'pass'
    } catch (error) {
      proof.status = 'failed'
      proof.failure = error.stack ?? String(error)
      if (!page.isClosed()) {
        try { await inspector(page, evidence, proof).shot('unexpected-failure') } catch (e) { proof.captureError = String(e) }
      }
    } finally {
      if (!page.isClosed()) await page.close()
      proof.completedAt = new Date().toISOString()
    }
  }
  const failed = report.scenarios.filter(s => s.status !== 'pass')
  assert.deepEqual(failed.map(s => s.id), [], 'Semantic controls: ' +
    JSON.stringify(failed.map(s => [s.id, s.failure?.split('\n')[0], s.findings.slice(0, 2)])))
}
