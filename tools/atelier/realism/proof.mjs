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
 if(await page.locator('#cycles').count()){
   report.river=await page.evaluate(()=>({
     digest:riverStudy.hash,triangles:riverStudy.info.triangles,views:riverStudy.info.views.map(v=>v.n),
     aspect:study.camera.aspect,protocol:location.protocol,fov:study.camera.fov
   }))
   assert.equal(report.river.protocol,'file:')
   assert.equal(report.river.fov,50)
   report.river.renders=[]
   for(const n of report.river.views){
     await page.locator('input').fill(String(n))
     const img=await page.evaluate(async n=>{
       const image=new Image()
       image.src=document.querySelector('#cycles').href
       await image.decode()
       return {n,name:image.src.split('/').pop(),width:image.naturalWidth,height:image.naturalHeight}
     },n)
     assert.equal(img.name,String(n).padStart(4,'0')+'.png')
     assert.ok(img.width>=800&&img.height>=450)
     report.river.renders.push(img)
   }
   const snap=async(name,action)=>{
     const old=await page.locator('canvas').getAttribute('data-frame')
     await action()
     await page.waitForFunction(f=>document.querySelector('canvas').dataset.frame!==f,old)
     await page.screenshot({path:path.join(output,name+'.png')})
   }
   const aim=()=>page.evaluate(()=>study.camera.getWorldDirection(study.camera.position.clone()).toArray())
   report.river.backward=[]
   for(const n of [236,475,815,955]){
     await page.locator('input').fill(String(n))
     const front=await aim()
     await snap('back-'+n,()=>page.locator('#rear').click())
     const back=await aim()
     const delta=Math.hypot(front[0]+back[0],front[1]-back[1],front[2]+back[2])
     assert.ok(delta<1e-5)
     report.river.backward.push({n,delta})
     await page.locator('#rear').click()
   }
   await snap('blocks-475',async()=>{
     await page.locator('input').fill('475')
     await page.locator('#clay').click()
   })
   assert.equal(await page.locator('#clay').getAttribute('aria-pressed'),'true')
   await snap('blocks-333',()=>page.locator('input').fill('333'))
   await page.locator('#clay').click()
   await page.locator('input').fill('475')
   const before=await aim()
   await snap('orbit',async()=>{
     await page.mouse.move(610,330)
     await page.mouse.down()
     await page.mouse.move(738,380,{steps:4})
     await page.mouse.up()
   })
   const after=await aim()
   report.river.orbitAngle=Math.acos(before.reduce((sum,v,i)=>sum+v*after[i],0))*180/Math.PI
   assert.ok(report.river.orbitAngle>20)
   report.river.prevented=await page.evaluate(()=>riverStudy.motion.blocked)
   assert.ok(report.river.prevented>0,'Orbit passed through the house')
   await snap('zoom',async()=>{
     await page.mouse.wheel(0,-700)
     await page.waitForFunction(()=>study.camera.position.y>.4)
   })
   await snap('pan',async()=>{
     await page.mouse.down({button:'right'})
     await page.mouse.move(305,277,{steps:3})
     await page.mouse.up({button:'right'})
   })
   await page.locator('#rear').click()
   await page.locator('#clay').click()
 }
 await page.locator('#reset').click()
 assert.equal(await page.locator('[aria-pressed="true"]').count(),0)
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
