import fs from 'node:fs/promises'
import path from 'node:path'
import { browserPath, evidenceRoot } from './foundation-paths.mjs'
import { gitIdentity, sourceIdentity } from './foundation-evidence.mjs'

const run = new Date().toISOString().replaceAll(':', '-')
const output = path.join(evidenceRoot(), '01-03-regression', run + (process.argv.includes('--confirm') ? '-ui-confirm' : '-ui-baseline'))
await fs.mkdir(output, { recursive: true })
let server, browser
const receipt = {
  timestamp: new Date().toISOString(), command: process.argv.join(' '),
  device: 'Local browser; physical identity unverified', cases: [],
  status: 'incomplete', exitCode: 1, viewports: [],
  limitations: ['Viewport emulation, not physical touch testing', 'Partial Phase 1 UI', 'No art approval'],
}
try {
  receipt.source = gitIdentity()
  receipt.buildIdentity = await sourceIdentity()
  const { chromium } = await import('playwright')
  const { startFoundationServer } = await import('./foundation-server.mjs')
  server = await startFoundationServer()
  browser = await chromium.launch({ executablePath: browserPath(), headless: true })
  receipt.browser = browser.version()
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  await page.goto(`${server.url}/foundation.html`, { waitUntil: 'domcontentloaded', timeout: 20000 })
  await page.locator('[data-phase=ready]').waitFor()
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.screenshot({ path: path.join(output, `${width}.png`), fullPage: true })
    receipt.viewports.push(await page.evaluate(() => ({ width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth, controls: [...document.querySelectorAll('a,button,input,summary')].map(el => { const r = el.getBoundingClientRect(); return { label: el.textContent || el.getAttribute('aria-label'), width: r.width, height: r.height } }), font: getComputedStyle(document.querySelector('main')).fontFamily })))
    receipt.cases.push({ id: 'viewport-' + width, overflow: receipt.viewports.at(-1).overflow })
  }
  if (receipt.viewports.some(view => view.overflow)) throw new Error('Horizontal viewport overflow')
  receipt.status = 'complete'; receipt.exitCode = 0
} catch (error) { receipt.status = 'failed'; receipt.error = String(error) }
finally {
  for (const resource of [browser, server]) {
    try { await resource?.close() } catch (error) {
      receipt.status = 'failed'; receipt.exitCode = 1; receipt.error = String(error)
    }
  }
  receipt.completedAt = new Date().toISOString()
  await fs.writeFile(path.join(output, 'receipt.json'), JSON.stringify(receipt, null, 2))
}
console.log(JSON.stringify(receipt, null, 2))
process.exitCode = receipt.exitCode
