import assert from 'node:assert/strict'
import path from 'node:path'
import { writeFile } from 'node:fs/promises'
import { action, settleLayout } from './foundation-settings-proof.mjs'
import { inspector, finishPaint } from './foundation-controls-visual.mjs'
import { mapStudy, runtime, tap } from './foundation-reading-anchor.mjs'
import { explorePanel } from './foundation-reading-panel.mjs'
import { readingRecovery } from './foundation-reading-recovery.mjs'

const wide = { width:1280, height:800 }, narrow = { width:320, height:800 }
const dark = { locale:'en',theme:'dark' }
const scenarios = [
  ['world', mapStudy, wide],
  ['keyboard', explorePanel, wide, { changes:{ locale:'en',theme:'dark',quality:'low' } }],
  ['tablet-recovery', readingRecovery, { width:768,height:960 }, { params:dark,reduced:true }],
  ['touch', explorePanel, narrow, { params:dark,touch:true,reduced:true,double:true,resize:[844,390] }],
  ['compact', explorePanel, narrow, { double:true,resize:[768,960] }],
]

async function inspect(c, origin, check) {
  const { page, proof, options } = c
  const target = new URL('/foundation.html',origin)
  target.search = new URLSearchParams(options.params ?? {}).toString()
  proof.entry = target.pathname + target.search
  // Preserve real same-origin GLB, shader, WOFF and image loads. External
  // links are validated by href, never followed or contacted in this proof.
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === target.origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue()
    proof.foreign.push(url.origin)
    return route.abort('blockedbyclient')
  })
  const response = await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:60000})
  assert.equal(response.status(),200)
  await page.locator('#study-status[data-phase=ready]').waitFor()
  await finishPaint(page)
  assert.equal(await page.locator('main').getAttribute('lang'),options.params?.locale ?? 'vi')
  assert.equal(await page.locator('main').getAttribute('data-theme'),options.params?.theme ?? 'light')
  const ready = await runtime(page)
  assert.equal(ready.quality,'full')
  assert.equal(ready.reducedMotion,!!options.reduced)
  assert.equal(ready.activeRenderers,1)
  assert.equal(ready.owners,1)
  assert.equal(ready.worldType,null)
  const outcome = await check(c)
  if (outcome === 'unavailable') return outcome
  // Exercise disposal through the actual switch. Compare with a baseline
  // of the current quality, not the full-resolution image's memory count.
  const toggle = action(page,'toggle-anchor')
  const active = proof.active = await runtime(page)
  assert.ok(active.anchorStudy && active.anchor && active.worldType && active.owners === ready.owners+1)
  await tap(c,toggle)
  await page.waitForFunction(() => !window.__foundation.diagnostics().anchorStudy)
  await finishPaint(page)
  const off = proof.released = await runtime(page)
  assert.equal(await toggle.getAttribute('aria-pressed'),'false')
  assert.equal(await page.getByTestId('scene-anchor').isVisible(),false)
  assert.equal(off.anchor,null)
  assert.equal(off.worldType,null)
  assert.equal(off.activeRenderers,1)
  assert.equal(off.activeListeners,ready.activeListeners)
  assert.equal(off.owners,ready.owners)
  assert.equal(active.resources-off.resources,4)
  assert.equal(off.quality,active.quality)
  assert.deepEqual(off.cameraMatrix,active.cameraMatrix)
  assert.ok(await page.evaluate(() => !window.__foundation.scene.getObjectByName('lab-reading-study')))
  return 'pass'
}

export async function readingAnchor(first,origin,evidence,receipt,observePage) {
  const browser = first.context().browser()
  const report = receipt.reading = {
    planned:scenarios.map(([name]) => name),scenarios:[],
    projection:'Independent camera inversion and ray/triangle intersections over the visible lab geometry.',
    occlusion:'Same pose WebGL RGBA passes on the running scene. Details, units, masks and SHA pairs under world.',
    reading:'Actual reading panel and source link. Geometry in CSS px, focused anchor drift ≤2px at document bounds.',
  }
  receipt.limitations.push(
    'Reading: local headless Windows browser. Keyboard/mouse/tap via Playwright; media, viewport, touch and 200% root font size are simulated.',
    'Native WEBGL_lose_context is controlled, not a physical driver crash. If missing, the scenario cannot pass.',
    'World images are raw WebGL layers, not composited UI. QA toggles mesh visibility synchronously, restores it and checks pixel identity.',
    'Marker and word assessments do not establish visual preference, content permission or device performance.')
  for (const [i,[id,check,viewport,options={}]] of scenarios.entries()) {
    const proof = {id,viewport,options,timestamp:new Date().toISOString(),status:'incomplete',
      foreign:[],anchors:[],screens:[],targets:{},styles:{},findings:[]}
    report.scenarios.push(proof)
    const page = i === 0 ? first : await browser.newPage({
      viewport, locale:'en-US', reducedMotion: options.reduced ? 'reduce' : 'no-preference',
      ...(options.touch ? {hasTouch:true,isMobile:true} : {}),
    })
    if (page !== first) observePage(page)
    async function shot(tag) {
      await settleLayout(page)
      const file = 'reading-' + id + '-' + tag + '.png'
      assert.ok(!proof.screens.includes(file),'Duplicate screenshot ' + file)
      const bytes = await page.screenshot({timeout:18000})
      await writeFile(path.join(evidence,file),bytes,{flag:'wx'})
      proof.screens.push(file)
    }
    const c = {...inspector(page,evidence,proof),evidence,options,shot}
    try {
      const result = await inspect(c,origin,check)
      assert.deepEqual(proof.foreign,[])
      assert.deepEqual(proof.findings,[],JSON.stringify(proof.findings))
      proof.status = result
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
  const failed = report.scenarios.filter(s => s.status === 'failed' || s.status === 'incomplete')
  assert.deepEqual(failed.map(s => s.id),[], 'Reading: ' +
    JSON.stringify(failed.map(s => [s.id,s.failure?.split('\n')[0],s.findings.slice(0,2)])))
  return report.scenarios.some(s => s.status === 'unavailable') ? 'unavailable' : 'pass'
}
