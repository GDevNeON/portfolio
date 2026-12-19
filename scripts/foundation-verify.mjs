import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { browserPath, evidenceBatch, evidenceRoot } from './foundation-paths.mjs'
import { gitIdentity, previewIdentity, sourceIdentity } from './foundation-evidence.mjs'
import { checkRegistry } from './foundation-registry.mjs'
import { captureLab } from './foundation-lab-capture.mjs'
import { checkProposals, writeProposalIndex } from './foundation-proposal-media.mjs'
import { verifyReview, verifyReviewSources, verifyReviewFixtures } from './foundation-review-checks.mjs'
import { verifyIndependentClocks } from './foundation-clock-proof.mjs'
import { changeLabQuality, closeSettings, motionDescription, openSettings } from './foundation-settings-proof.mjs'
import { verifyPreferenceMatrix } from './foundation-preference-proof.mjs'
import { lifecycleCases, verifyLifecycle } from './foundation-lifecycle-proof.mjs'
import { createProgressWire } from './foundation-progress-wire.mjs'
import { verifyRealProgress } from './foundation-progress-proof.mjs'
import { verifyBoundaryHold } from './foundation-boundary-proof.mjs'
import { networkCases, verifyNetworkEntry } from './foundation-network-proof.mjs'
import { indexLoading } from './foundation-network-matrix.mjs'
import { semanticControls } from './foundation-controls-proof.mjs'
import { motionPolicy } from './foundation-motion-proof.mjs'
import { readingAnchor } from './foundation-reading-proof.mjs'
import { observeDesign } from './foundation-design-transport.mjs'
import { inspectCatalog, inspectGallery } from './foundation-gallery-proof.mjs'

async function openLabControls(page) {
  const details = page.locator('details.labControls')
  await details.waitFor()
  if (!await details.evaluate(node => node.open)) await details.locator('summary').click()
}

const arg = (key, fallback) => { const i = process.argv.indexOf(key); return i < 0 ? fallback : process.argv[i + 1] }
const suites = {
  design: ['semantic-controls', 'motion-policy', 'reading-anchor', 'state-catalog'],
  loading: ['real-progress', 'boundary-hold', ...networkCases],
  network: networkCases,
  clocks: ['independent-clocks'],
  preferences: ['preference-matrix'],
  lifecycle: [...lifecycleCases, 'independent-clocks', 'preference-matrix'],
  tracer: ['tracer-open', 'old-home', 'old-contact', 'renderer-failure'],
  assets: ['lab-roundtrip', 'material-compare', 'resource-cycles'],
  art: ['dossier-registry', 'proposal-media', 'review-sources', 'review-pair', 'review-fixtures', 'review-gallery'],
}

export async function runFoundationSuite() {
  const suite = arg('--suite', 'tracer'), selected = arg('--case', null)
  const cases = selected ? [selected] : suite === 'all' ? [...new Set(Object.values(suites).flat())] : suites[suite]
  const preview = process.argv.includes('--preview')
  const timestamp = new Date().toISOString()
  const key = String(selected || suite || 'missing-argument').replace(/[^a-z0-9-]/gi, '_').slice(0, 64)
  const category = selected ? Object.keys(suites).find(name => suites[name].includes(selected)) : suite
  const loading = category === 'loading' || category === 'network'
  const folder = category === 'design' ? evidenceBatch : evidenceBatch + '-regression'
  const evidence = path.join(evidenceRoot(), folder, timestamp.replaceAll(':', '-') + '-' + key)
  const receipt = {
    timestamp, command: process.argv.join(' '), source: null, buildIdentity: null,
    previewMode: preview ? 'dist-foundation' : process.env.FOUNDATION_URL ? 'provided-local' : 'dev',
    browser: null, device: 'Local browser; physical identity unverified',
    cases: [], errors: [], failedResponses: [],
    limitations: ['Automated behavior only; no art approval or G500s acceptance'],
    status: 'incomplete', exitCode: 1, unrunCases: [...(cases || [])],
  }
  let server, legacy, browser, wire, timer, currentCase
  await fs.mkdir(evidence, { recursive: true })
  try {
    receipt.source = gitIdentity()
    receipt.buildIdentity = await sourceIdentity()
    assert.ok(cases?.length, `Unknown or empty suite: ${suite}`)
    if (preview) {
      assert.ok(!process.env.FOUNDATION_URL && category === 'art', '--preview requires an art suite or case and its own local server')
      receipt.previewBuildIdentity = await previewIdentity()
    }
    const run = async () => {
      const { chromium } = await import('playwright')
      const { startFoundationServer } = await import('./foundation-server.mjs')
      const includeAnnex = cases.includes('boundary-hold') || cases.some(id => networkCases.includes(id))
      if (cases.includes('real-progress') || includeAnnex || cases.includes('motion-policy')) {
        assert.ok(!process.env.FOUNDATION_URL && !preview, 'Loading proof requires an isolated local dev server')
        wire = await createProgressWire({ includeAnnex })
      }
      if (process.env.FOUNDATION_URL) {
        const url = new URL(process.env.FOUNDATION_URL)
        assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && ['http:', 'https:'].includes(url.protocol), 'Use a local preview URL')
        server = { url: url.origin, close: () => {} }
      } else server = await startFoundationServer({ production: preview, proofPlugin: wire?.plugin })
      browser = await chromium.launch({ headless: true, executablePath: browserPath(arg('--executable-path')) })
      receipt.browser = browser.version()
      receipt.browserName = path.basename(browserPath(arg('--executable-path')) ?? 'chromium')
      receipt.preview = server.url
      const observe = surface => {
        surface.setDefaultTimeout(45000)
        if (suites.design.includes(currentCase)) return observeDesign(surface, currentCase, receipt)
        surface.on('pageerror', error => receipt.errors.push(error.message))
        surface.on('console', message => { if (message.type() === 'error') receipt.errors.push(message.text()) })
        surface.on('response', response => { if (response.status() >= 400) receipt.failedResponses.push({ url: response.url(), status: response.status() }) })
      }
      for (const id of cases) {
        currentCase = id
        // New contexts keep a user choice in one case from seeding the next.
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'en-US' })
        // Network cases own their exact per-request fault list. Never relax
        // the default observer for any other case.
        const network = networkCases.includes(id)
        if (!network) observe(page)
        let outcome = 'pass'
        if (network) {
          outcome = await verifyNetworkEntry(id, page, server.url, wire, evidence, receipt)
        } else if (id === 'review-gallery') {
          await inspectGallery(page, server.url, evidence, receipt)
        } else if (id === 'state-catalog') {
          await inspectCatalog(page, server.url, evidence, receipt)
        } else if (id === 'semantic-controls') {
          await semanticControls(page, server.url, evidence, receipt, observe)
        } else if (id === 'motion-policy') {
          await motionPolicy(page, server.url, evidence, receipt, observe, wire)
        } else if (id === 'reading-anchor') {
          outcome = await readingAnchor(page, server.url, evidence, receipt, observe)
        } else if (id === 'real-progress') {
          await verifyRealProgress(page, server.url, evidence, receipt, observe, wire)
        } else if (id === 'boundary-hold') {
          await verifyBoundaryHold(page, server.url, evidence, receipt, observe, wire)
        } else if (lifecycleCases.includes(id)) {
          outcome = await verifyLifecycle(id, page, server.url, evidence, receipt, observe)
        } else if (id === 'preference-matrix') {
          await verifyPreferenceMatrix(page, server.url, evidence, receipt, observe)
        } else if (id === 'independent-clocks') {
          await verifyIndependentClocks(page, server.url, evidence, receipt, observe)
        } else if (id === 'capture-lab') {
          await captureLab(page, server.url, receipt, evidence, process.argv.includes('--refresh-stills'))
        } else if (id === 'review-sources') {
          await verifyReviewSources(page, server.url, receipt)
        } else if (id === 'review-pair') {
          await verifyReview(page, server.url, evidence, receipt)
        } else if (id === 'review-fixtures') {
          await verifyReviewFixtures(page, server.url, evidence, receipt)
        } else if (id === 'proposal-media') {
          await checkProposals(page, server.url, evidence, receipt)
        } else if (id === 'dossier-registry') {
          await checkRegistry(page, server.url, evidence, receipt)
        } else if (id === 'tracer-open') {
          let release
          const held = new Promise(resolve => { release = resolve })
          await page.route('**/tracer.geometry.json', async route => { await held; await route.continue() })
          const transfer = page.waitForResponse('**/tracer.geometry.json', { timeout: 35000 }).catch(error => error)
          await page.goto(process.env.FOUNDATION_URL || `${server.url}/foundation.html?sample=tracer`, { waitUntil: 'domcontentloaded' })
          const link = page.getByRole('link', { name: 'Xem dự án', exact: true })
          await link.focus(); release()
          const transferred = await transfer
          if (transferred instanceof Error) throw transferred
          assert.equal(transferred.status(), 200)
          await page.locator('[data-phase=ready]').waitFor()
          assert.equal(await page.locator('canvas').count(), 1)
          assert.equal(await link.evaluate(el => el === document.activeElement), true)
          const slider = page.getByRole('slider', { name: 'Góc nhìn' })
          const before = await page.locator('canvas').screenshot()
          await slider.fill('0.6'); assert.equal(await slider.inputValue(), '0.6')
          assert.notDeepEqual(await page.locator('canvas').screenshot(), before, 'View control changes rendered pixels')
          assert.equal(await page.locator('article').count(), 3)
          assert.equal(await page.locator('a[href^="mailto:"]').count(), 1)
          assert.equal(await page.locator('section[aria-label="Chín nguồn art"] li').count(), 9)
          await page.screenshot({ path: path.join(evidence, '01-01-tracer.png'), fullPage: true })
        } else if (id === 'lab-roundtrip') {
          const response = page.waitForResponse('**/lab-full.glb').catch(error => error)
          await page.goto(`${server.url}/foundation.html`, { waitUntil: 'domcontentloaded' })
          await page.locator('[data-phase=ready]').waitFor()
          const loaded = await response
          if (loaded instanceof Error) throw loaded
          assert.equal(loaded.status(), 200)
          const stats = () => page.getByTestId('runtime-diagnostics').textContent().then(JSON.parse)
          const full = await stats()
          assert.equal(full.labStats.roots.length, 4); assert.equal(full.labStats.skins, 1)
          assert.equal(full.labStats.meshes, 17); assert.equal(full.labStats.mappedMaterials, 17)
          for (const [name, progress] of [['front', '0'], ['side', '0.5'], ['rear', '1']]) {
            await page.getByRole('slider', { name: 'Góc nhìn', exact: true }).fill(progress)
            await page.locator('canvas').screenshot({ path: path.join(evidence, `01-02-lab-${name}.png`) })
          }
          await changeLabQuality(page, 'low')
          const low = await stats()
          assert.equal(low.quality, 'low'); assert.equal(low.cameraProgress, 1)
          assert.deepEqual(full.labStats.roots, low.labStats.roots)
          assert.ok(low.labStats.triangles < full.labStats.triangles)
          assert.equal(low.labStats.skins, 1); assert.equal(low.labStats.mappedMaterials, 17)
          receipt.lab = { full, low }
        } else if (id === 'material-compare') {
          await page.goto(`${server.url}/foundation.html`, { waitUntil: 'domcontentloaded' })
          await page.locator('[data-phase=ready]').waitFor()
          await openLabControls(page)
          const stats = () => page.getByTestId('runtime-diagnostics').textContent().then(JSON.parse)
          const images = []
          for (const target of ['rock_cluster', 'crystal_cluster', 'carved_fragment']) {
            await page.getByLabel('Quan sát', { exact: true }).selectOption(target)
            for (const distance of ['near', 'far']) for (const light of ['lit', 'shaded']) {
              await page.getByLabel('Khoảng cách', { exact: true }).selectOption(distance)
              await page.getByLabel('Ánh sáng', { exact: true }).selectOption(light)
              const file = `01-02-${target}-${distance}-${light}.png`
              await page.locator('canvas').screenshot({ path: path.join(evidence, file) }); images.push(file)
            }
          }
          await page.getByLabel('Quan sát', { exact: true }).selectOption('crystal_cluster')
          await page.getByLabel('Khoảng cách', { exact: true }).selectOption('near')
          await page.getByLabel('Ánh sáng', { exact: true }).selectOption('lit')
          // Isolate a material change from the independent animation. The
          // specimen, pose, lights and ambient phase must match in both images.
          const pause = page.locator('[data-action="pause"]')
          await pause.click()
          const pbr = await page.evaluate(() => window.__foundation.diagnostics())
          assert.ok(pbr.paused && pbr.materialVariant === 'authored-pbr')
          const opaqueImage = await page.locator('canvas').screenshot({ path: path.join(evidence, '01-02-material-pbr.png') })
          await page.getByLabel('Vật liệu', { exact: true }).selectOption('authored-transmission')
          const physical = await page.evaluate(() => window.__foundation.diagnostics())
          assert.ok(physical.paused && physical.materialVariant === 'authored-transmission')
          assert.equal(physical.ambientSeconds, pbr.ambientSeconds)
          assert.deepEqual(physical.ambientMatrix, pbr.ambientMatrix)
          const physicalImage = await page.locator('canvas').screenshot({ path: path.join(evidence, '01-02-material-transmission.png') })
          assert.deepEqual(physical.cameraPose, pbr.cameraPose)
          assert.deepEqual(physical.labStats, pbr.labStats)
          assert.notDeepEqual(opaqueImage, physicalImage)
          await pause.click()
          await page.getByLabel('Tệp mẫu', { exact: true }).selectOption('draco')
          await page.locator('[data-phase=ready]').waitFor()
          const compressed = await stats()
          assert.equal(compressed.asset.codec, 'draco'); assert.equal(compressed.labStats.skins, 1)
          assert.equal(compressed.labStats.meshes, physical.labStats.meshes)
          assert.equal(compressed.labStats.triangles, physical.labStats.triangles)
          assert.equal(compressed.labStats.mappedMaterials, physical.labStats.mappedMaterials)
          for (const axis of ['min', 'max']) for (let i = 0; i < 3; i++) assert.ok(Math.abs(compressed.labStats.bounds[axis][i] - physical.labStats.bounds[axis][i]) < .002, 'Quantized bounds stay within 2mm')
          await page.locator('canvas').screenshot({ path: path.join(evidence, '01-02-material-draco.png') })
          assert.equal(compressed.orbiting, false)
          await page.getByRole('button', { name: 'Xoay chậm', exact: true }).click()
          await page.waitForFunction(() => window.__foundation.diagnostics().cameraProgress > .002)
          await pause.click()
          const paused = await page.evaluate(() => window.__foundation.diagnostics())
          assert.ok(paused.paused && !paused.orbiting)
          await pause.click()
          await page.emulateMedia({ reducedMotion: 'reduce' })
          await page.waitForFunction(() => {
            const d = window.__foundation.diagnostics()
            return d.reducedMotion && d.motionOverride === null && d.activeLoop === 0
          })
          assert.match(await page.locator('#study-status').innerText(), /Đang giảm chuyển động\./)
          assert.equal(await page.getByRole('button', { name: 'Xoay chậm', exact: true }).isDisabled(), true)
          await openSettings(page)
          const deviceMotion = await page.evaluate(() => {
            const { reducedMotion, motionOverride, paused, activeLoop } = window.__foundation.diagnostics()
            const locale = document.querySelector('main.foundationRoot').lang
            return { reducedMotion, motionOverride, paused, activeLoop, locale }
          })
          await motionDescription(page, deviceMotion)
          assert.equal(await page.locator('[data-action="follow-motion"]').getAttribute('aria-pressed'), 'true')
          await closeSettings(page)
          const decoderTransfers = await page.evaluate(() => performance.getEntriesByType('resource').filter(entry => entry.name.includes('/decoders/')).map(entry => ({ url: entry.name, duration: entry.duration, transferSize: entry.transferSize, decodedBodySize: entry.decodedBodySize })))
          receipt.materialComparison = { pbr, physical, compressed, deviceMotion, decoderTransfers, images, fidelityVerdict: 'proposed; awaiting Long', performanceChoice: 'pending 01-07', opaqueHasTrueTransmission: false }
        } else if (id === 'resource-cycles') {
          await page.goto(`${server.url}/foundation.html`, { waitUntil: 'domcontentloaded' })
          await page.locator('[data-phase=ready]').waitFor()
          await page.evaluate(() => window.__foundation.unloadAsset())
          const baseline = await page.evaluate(() => window.__foundation.diagnostics())
          const cycles = []
          for (let i = 0; i < 5; i++) {
            await page.evaluate(() => window.__foundation.reloadAsset())
            await page.locator('[data-phase=ready]').waitFor()
            const beforeSwap = await page.evaluate(() => window.__foundation.diagnostics())
            await changeLabQuality(page, i % 2 ? 'full' : 'low')
            const loaded = await page.evaluate(() => window.__foundation.diagnostics())
            assert.equal(loaded.labStats.meshes, 17)
            assert.deepEqual(loaded.cameraPose, beforeSwap.cameraPose)
            assert.equal(await page.locator('canvas').count(), 1)
            await page.evaluate(() => window.__foundation.unloadAsset())
            const cleaned = await page.evaluate(() => window.__foundation.diagnostics())
            assert.equal(cleaned.resources, 0); assert.equal(cleaned.owners, 0)
            assert.deepEqual(cleaned.memory, baseline.memory, 'Asset cleanup returns to renderer internal baseline')
            cycles.push({ loaded, cleaned })
          }
          receipt.resourceCycles = { baseline, cycles }
        } else if (id === 'old-home' || id === 'old-contact') {
          legacy ||= await startFoundationServer({ legacy: true })
          const response = await page.goto(`${legacy.url}${id === 'old-home' ? '/' : '/contact'}`, { waitUntil: 'domcontentloaded' })
          assert.equal(response.status(), 200)
          await page.locator(id === 'old-home' ? 'main' : '#email').first().waitFor()
        } else if (id === 'renderer-failure') {
          const fallback = page
          await fallback.addInitScript(() => {
            const getContext = HTMLCanvasElement.prototype.getContext
            HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type.startsWith('webgl') ? null : getContext.call(this, type, ...args) }
          })
          await fallback.goto(process.env.FOUNDATION_URL || `${server.url}/foundation.html`)
          await fallback.locator('[data-phase=error]').waitFor()
          assert.equal(await fallback.locator('article').count(), 3)
          assert.equal(await fallback.locator('section[aria-label="Chín nguồn art"] li').count(), 9)
        } else if (id === 'intentional-failure') {
          assert.fail('Deliberate failure fixture: must produce failed receipt and process exit 1')
        } else throw new Error(`Unknown case ${id}`)
        if (!page.isClosed()) await page.close()
        receipt.cases.push({ id, status: outcome }); receipt.unrunCases.shift(); currentCase = null
      }
      assert.deepEqual(receipt.errors, [], 'No browser errors')
      assert.deepEqual(receipt.failedResponses, [], 'No HTTP failures')
      const failed = receipt.network?.scenarios.filter(row => row.status !== 'pass')
        .map(row => [row.id, row.locale, row.failure?.split('\n')[0] ?? row.cleanupError]) ?? []
      assert.deepEqual(failed, [], 'Failed network scenarios: ' + JSON.stringify(failed))
    }
    const budgets = {
      ...Object.fromEntries(networkCases.map(id => [id, 120000])),
      'semantic-controls': 600000, 'motion-policy': 600000, 'reading-anchor': 600000,
      'real-progress': 360000, 'boundary-hold': 540000,
      'renderer-cycles': 210000, 'runtime-retry': 180000, 'context-loss': 210000,
      'independent-clocks': 240000, 'preference-matrix': 420000,
      'dossier-registry': 90000, 'proposal-media': 150000,
      'review-pair': 120000, 'review-fixtures': 120000,
      'review-gallery': 600000, 'state-catalog': 420000,
    }
    const deadline = Math.max(150000, cases.reduce((sum, id) => sum + (budgets[id] ?? 50000), 0))
    await Promise.race([run(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Whole suite deadline exceeded')), deadline)
    })])
    if (receipt.cases.some(c => c.status === 'unavailable')) {
      receipt.failure = 'A required capability was unavailable; see case details'
    } else {
      receipt.status = 'complete'; receipt.exitCode = 0
    }
  } catch (error) {
    receipt.status = 'failed'; receipt.failure = error.stack || String(error)
    if (currentCase) receipt.cases.push({ id: receipt.unrunCases.shift(), status: 'failed' })
  } finally {
    clearTimeout(timer)
    for (const resource of [wire, browser, legacy, server]) {
      try { await resource?.close() } catch (error) {
        receipt.status = 'failed'; receipt.exitCode = 1; receipt.errors.push(String(error))
      }
    }
    // Never certify a mixed revision after a long browser run. capture-lab
    // intentionally produces new files, so its before/after hashes can differ.
    // Keep the end hash even when a case failed. A changed source may
    // explain a failure, but must never replace the original evidence.
    if (receipt.buildIdentity) {
      try {
        receipt.completedBuildIdentity = await sourceIdentity()
        if (preview) receipt.completedPreviewIdentity = await previewIdentity()
        if (selected !== 'capture-lab' && (receipt.completedBuildIdentity !== receipt.buildIdentity ||
            (preview && receipt.completedPreviewIdentity !== receipt.previewBuildIdentity))) {
          receipt.sourceChanged = true
          if (receipt.status === 'complete') {
            receipt.status = 'incomplete'; receipt.exitCode = 1
            receipt.failure = 'Source or preview files changed during verification; rerun against one revision'
          }
        }
      } catch (error) {
        receipt.identityFailure = String(error)
        if (receipt.status === 'complete') {
          receipt.status = 'incomplete'; receipt.exitCode = 1; receipt.failure = receipt.identityFailure
        }
      }
    }
    receipt.completedAt = new Date().toISOString()
    const saveReceipt = () => fs.writeFile(path.join(evidence, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
    await saveReceipt()
    if (loading) {
      try { await indexLoading(evidence, receipt, cases ?? []) } catch (error) {
        receipt.status = 'failed'; receipt.exitCode = 1; receipt.indexFailure = error.stack || String(error)
        await saveReceipt()
      }
    }
    if (receipt.status === 'complete' && receipt.proposalMedia) {
      try { await writeProposalIndex(evidence, receipt) } catch (error) {
        receipt.status = 'failed'; receipt.exitCode = 1; receipt.failure = error.stack || String(error)
        await saveReceipt()
      }
    }
  }
  console.log('Receipt:', path.join(evidence, 'receipt.json'))
  const { status, exitCode, browserName, cases: outcomes, errors, failedResponses, failure, unrunCases } = receipt
  console.log(JSON.stringify({ status, exitCode, browserName, outcomes, errors, failedResponses, failure, unrunCases }, null, 2))
  process.exitCode = receipt.exitCode
}
await runFoundationSuite()
