import { chromium } from 'playwright'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const [file,output,...frames]=process.argv.slice(2)
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
const report={browser:browser.version(),frames:[],errors:[]}
await mkdir(output,{recursive:true})
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}})
 page.setDefaultTimeout(95000)
 page.on('pageerror',e=>report.errors.push(String(e)))
 page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text())})
 page.on('requestfailed',r=>report.errors.push(r.url()))
 await page.route(/^https?:/,route=>route.abort())
 await page.goto(pathToFileURL(path.resolve(file)).href)
 await page.waitForSelector('canvas[data-frame]')
 for(const n of frames.map(Number)){
  const old=await page.locator('canvas').getAttribute('data-frame')
  await page.locator('input').fill(String(n))
  await page.locator('input').dispatchEvent('input')
  await page.waitForFunction(last=>document.querySelector('canvas').dataset.frame!==last,old)
  const stats=await page.evaluate(n=>({eye:study.camera.position.toArray(),error:study.camera.position.distanceTo(study.track.getPoint(n/1000)),...study.stats()}),n)
  assert.ok(stats.error<1e-5,JSON.stringify(stats))
  report.frames.push({n,...stats})
  await page.screenshot({path:path.join(output,n+'.png')})
  console.log(n,stats.calls,stats.triangles)
 }
 report.geometry=await page.evaluate(()=>({terrain:study.terrainInfo,vegetation:study.plantInfo,lots:study.lots.length,length:study.track.getLength()}))
 await page.locator('#reset').click()
 await page.locator('footer button').first().click()
 await page.waitForFunction(()=>Number(document.querySelector('input').value)>1)
 await page.locator('footer button').first().click()
 report.pausedAt=await page.locator('input').inputValue()
 await page.setViewportSize({width:360,height:740})
 await page.locator('input').fill('333')
 await page.waitForFunction(()=>study.camera.position.distanceTo(study.track.getPoint(.333))<1e-5)
 await page.screenshot({path:path.join(output,'mobile.png')})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 report.mobile=true
 assert.deepEqual(report.errors,[])
 report.complete=true
}finally{
 await writeFile(path.join(output,'receipt.json'),JSON.stringify(report,null,2))
 await browser.close()
}
