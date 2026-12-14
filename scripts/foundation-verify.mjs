import { chromium } from 'playwright'
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { startFoundationServer } from './foundation-server.mjs'

const arg = (key, fallback) => { const i = process.argv.indexOf(key); return i < 0 ? fallback : process.argv[i + 1] }
const evidence = path.resolve('../.planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/evidence')
const suites = { tracer: ['tracer-open', 'old-home', 'old-contact', 'renderer-failure'], assets: ['lab-roundtrip', 'material-compare', 'resource-cycles'] }
async function sourceIdentity() {
  const hash = createHash('sha256')
  async function add(file) {
    const stat = await fs.stat(file)
    if (stat.isDirectory()) { for (const name of (await fs.readdir(file)).sort()) await add(path.join(file, name)) }
    else { hash.update(file.replaceAll('\\', '/')); hash.update(await fs.readFile(file)) }
  }
  for (const file of ['src/foundation', 'public/foundation', 'tools/foundation', 'scripts/foundation-verify.mjs', 'package-lock.json']) await add(file)
  return hash.digest('hex')
}
export async function runFoundationSuite() {
  const suite = arg('--suite', 'tracer'), selected = arg('--case', null)
  const cases = selected ? [selected] : suite === 'all' ? Object.values(suites).flat() : suites[suite]
  const receipt = { timestamp: new Date().toISOString(), command: process.argv.join(' '), source: { head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), dirty: execFileSync('git', ['status', '--short'], { encoding: 'utf8' }).trim() }, buildIdentity: createHash('sha256').update(await fs.readFile('src/foundation/runtime/RuntimeController.ts')).digest('hex'), browser: null, device: 'Local browser; physical identity unverified', cases: [], errors: [], failedResponses: [], limitations: ['Automated behavior only; no art approval or G500s acceptance'], status: 'incomplete', exitCode: 1, unrunCases: [...(cases || [])] }
  let server, legacy, browser, timer
  await fs.mkdir(evidence, { recursive: true })
  try {
    assert.ok(cases?.length, `Unknown or empty suite: ${suite}`)
    const run = async () => {
      server = process.env.FOUNDATION_URL ? null : await startFoundationServer()
      browser = await chromium.launch({ headless: true, executablePath: arg('--executable-path', process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe') })
      receipt.browser = browser.version()
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
      page.setDefaultTimeout(18000)
      page.on('pageerror', error => receipt.errors.push(error.message))
      page.on('console', message => { if (message.type() === 'error') receipt.errors.push(message.text()) })
      page.on('response', response => { if (response.status() >= 400) receipt.failedResponses.push({ url: response.url(), status: response.status() }) })
      for (const id of cases) {
        if (id === 'tracer-open') {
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
            await page.getByLabel('Góc nhìn', { exact: true }).fill(progress)
            await page.locator('canvas').screenshot({ path: path.join(evidence, `01-02-lab-${name}.png`) })
          }
          await page.getByLabel('Chi tiết', { exact: true }).selectOption('low')
          await page.locator('[data-phase=ready]').waitFor()
          const low = await stats()
          assert.equal(low.quality, 'low'); assert.equal(low.cameraProgress, 1)
          assert.deepEqual(full.labStats.roots, low.labStats.roots)
          assert.ok(low.labStats.triangles < full.labStats.triangles)
          assert.equal(low.labStats.skins, 1); assert.equal(low.labStats.mappedMaterials, 17)
          receipt.lab = { full, low }
        } else if (id === 'material-compare') {
          await page.goto(`${server.url}/foundation.html`, { waitUntil: 'domcontentloaded' })
          await page.locator('[data-phase=ready]').waitFor()
          await page.getByText('Khám phá mẫu', { exact: true }).click()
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
          const pbr = await stats()
          const opaqueImage = await page.locator('canvas').screenshot({ path: path.join(evidence, '01-02-material-pbr.png') })
          await page.getByLabel('Vật liệu', { exact: true }).selectOption('authored-transmission')
          const physical = await stats()
          const physicalImage = await page.locator('canvas').screenshot({ path: path.join(evidence, '01-02-material-transmission.png') })
          assert.deepEqual(physical.cameraPose, pbr.cameraPose)
          assert.deepEqual(physical.labStats, pbr.labStats)
          assert.notDeepEqual(opaqueImage, physicalImage)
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
          await page.waitForFunction(() => JSON.parse(document.querySelector('[data-testid=runtime-diagnostics]').textContent).cameraProgress > .002)
          await page.getByRole('button', { name: 'Tạm dừng', exact: true }).click()
          const paused = await stats(); assert.equal(paused.orbiting, false)
          await page.emulateMedia({ reducedMotion: 'reduce' })
          await page.getByText('Đang giảm chuyển động theo thiết bị.', { exact: false }).waitFor()
          assert.equal(await page.getByRole('button', { name: 'Xoay chậm', exact: true }).isDisabled(), true)
          const decoderTransfers = await page.evaluate(() => performance.getEntriesByType('resource').filter(entry => entry.name.includes('/decoders/')).map(entry => ({ url: entry.name, duration: entry.duration, transferSize: entry.transferSize, decodedBodySize: entry.decodedBodySize })))
          receipt.materialComparison = { pbr, physical, compressed, decoderTransfers, images, fidelityVerdict: 'proposed; awaiting Long', performanceChoice: 'pending 01-07', opaqueHasTrueTransmission: false }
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
            await page.getByLabel('Chi tiết', { exact: true }).selectOption(i % 2 ? 'full' : 'low')
            await page.locator('[data-phase=ready]').waitFor()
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
          const fallback = await browser.newPage()
          await fallback.addInitScript(() => {
            const getContext = HTMLCanvasElement.prototype.getContext
            HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type.startsWith('webgl') ? null : getContext.call(this, type, ...args) }
          })
          await fallback.goto(process.env.FOUNDATION_URL || `${server.url}/foundation.html`)
          await fallback.locator('[data-phase=error]').waitFor()
          assert.equal(await fallback.locator('article').count(), 3)
          assert.equal(await fallback.locator('section[aria-label="Chín nguồn art"] li').count(), 9)
          await fallback.close()
        } else if (id === 'intentional-failure') {
          assert.fail('Deliberate failure fixture: must produce failed receipt and process exit 1')
        } else throw new Error(`Unknown case ${id}`)
        receipt.cases.push({ id, status: 'pass' }); receipt.unrunCases.shift()
      }
      assert.deepEqual(receipt.errors, [], 'No browser errors')
      assert.deepEqual(receipt.failedResponses, [], 'No HTTP failures')
    }
    await Promise.race([run(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Whole suite deadline exceeded')), 43000) })])
    receipt.status = 'complete'; receipt.exitCode = 0
  } catch (error) { receipt.status = 'failed'; receipt.failure = String(error) }
  finally {
    clearTimeout(timer)
    receipt.buildIdentity = await sourceIdentity()
    await browser?.close(); await legacy?.close(); await server?.close()
    await fs.writeFile(path.join(evidence, `01-01-${selected || suite}.json`), JSON.stringify(receipt, null, 2))
    if (selected && suites.assets.includes(selected)) await fs.writeFile(path.join(evidence, `01-02-${selected}.json`), JSON.stringify(receipt, null, 2))
    if (selected === 'material-compare') await fs.writeFile(path.join(evidence, 'material-comparison.json'), JSON.stringify(receipt, null, 2))
  }
  console.log(JSON.stringify(receipt, null, 2)); process.exitCode = receipt.exitCode
}
await runFoundationSuite()
