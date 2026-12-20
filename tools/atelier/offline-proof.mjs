import { chromium } from 'playwright'
import { browserPath } from '../../scripts/foundation-paths.mjs'
import { writeFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'

const root = path.resolve(process.argv[2] || '../Worlds-3D')
const output = path.resolve(process.argv[3] || '../studio-work/offline-review')
await mkdir(output,{recursive:true})
const executablePath = browserPath()
const browser = await chromium.launch({executablePath,headless:true})
const report = {browser:path.basename(executablePath),version:browser.version(),results:[],errors:[]}
try {
  const page = await browser.newPage({viewport:{width:1000,height:720}})
  page.setDefaultTimeout(120000)
  page.on('pageerror',e=>report.errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text())})
  page.on('requestfailed',r=>report.errors.push([r.url(),r.failure()]))
  const blockNetwork = route=>route.abort()
  await page.route(/^https?:/,blockNetwork)
  async function verify(id,label) {
    const canvas = page.locator('canvas[data-triangles]')
    await canvas.waitFor()
    assert.equal(await page.locator('#scene').inputValue(),id)
    const triangles = Number(await canvas.getAttribute('data-triangles'))
    assert.ok(triangles>1000)
    assert.ok(await page.locator('#notice').isHidden())
    await page.locator('[data-angle=rear]').click()
    await page.locator('#clay').click()
    assert.equal(await page.locator('#clay').getAttribute('aria-pressed'),'true')
    await canvas.press('ArrowRight')
    await page.locator('#clay').click()
    await canvas.press('0')
    const links = await page.locator('nav.links a').evaluateAll(links=>Promise.all(links.map(async a=>{
      const image = new Image()
      image.src = a.href
      await image.decode()
      return image.src
    })))
    assert.equal(links.length,3)
    assert.ok(links.every(url=>url.startsWith(label==='http'?'http:':'file:')))
    await page.screenshot({path:path.join(output,label+'-'+id+'.png')})
    assert.deepEqual(report.errors,[])
    report.results.push({id,label,triangles,links})
    console.log(label,id,triangles)
  }
  await page.goto(new URL('index.html?scene=A06',import.meta.url).href)
  await verify('A06','source')
  await page.goto(pathToFileURL(path.join(root,'index.html')).href)
  await verify('A01','offline')
  for(let n=2;n<=9;n++) {
    const id='A0'+n
    await Promise.all([page.waitForURL('**/index.html?scene='+id),page.locator('#scene').selectOption(id)])
    await verify(id,'offline')
  }
  await page.unroute(/^https?:/,blockNetwork)
  await page.goto('http://127.0.0.1:4189/?scene=A01')
  await verify('A01','http')
  assert.equal(report.results.at(-1).triangles,report.results[1].triangles)
  assert.equal(report.results[0].triangles,report.results[6].triangles)
  report.complete=true
} catch(e) {
  report.errors.push(String(e))
  throw e
} finally {
  await writeFile(path.join(output,'receipt.json'),JSON.stringify(report,null,2))
  await browser.close()
}
