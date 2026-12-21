// Exercise the shipped offline viewer with the network disabled.
import { chromium } from 'playwright'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const [folder, results] = process.argv.slice(2).map(p=>path.resolve(p))
await fs.mkdir(results,{recursive:true})
const report=JSON.parse(await fs.readFile(path.join(folder,'verified.json'),'utf8'))
const edition=report.scene ?? (report.repairedRidges ? 'A02' : 'A01')
const locations={
  A04:[1153,2048,[['cloud',561,626],['cat',566,1682],['mist',244,1214],['quay',816,1756]]],
  A05:[1199,518,[['travellers',214,421],['visitor',577,132],['valley',462,376],['ferns',1010,425]]],
  A06:[1200,675,[['ring',628,237],['visitor',558,564],['wing',262,124],['grass',892,584]]],
  A07:[1920,1063,[['dome',795,340],['rider',1640,859],['clouds',320,766],['lanterns',622,546]]],
  A08:[1920,831,[['orb',848,268],['falls',420,369],['slope',1530,248],['garden',1040,669]]],
  A09:[1920,943,[['tower',762,278],['quay',510,667],['road',1234,825],['inn',1630,733]]]
}
const [width,height,targets]=locations[edition] ?? (edition==='A03'
  ? [1000,1333,[['falls',529,425],['rift',562,822],['traveller',491,678],['heath',610,1118]]]
  : edition==='A02'
  ? [600,1200,[['crown',318,237],['rift',373,578],['traveller',361,878],['toe',284,768]]]
  : [1920,476,[['tower',1645,239],['village',1450,344],['bridges',936,352],['veins',466,294]]])
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
const issues=[], captures=[], external=[]
try {
  const pg=await browser.newPage({viewport:{width:1440,height:720},offline:true})
  pg.setDefaultTimeout(90000)
  pg.on('pageerror',e=>issues.push(e.message))
  pg.on('request',r=>{if (/^https?:/.test(r.url())) external.push(r.url())})
  const canvas=pg.locator('canvas')
  await pg.goto(pathToFileURL(path.join(folder,'index.html')).href)
  await pg.waitForFunction(()=>document.querySelector('canvas')?.dataset.triangles>0)
  const flush=()=>pg.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))))
  const snap=async (name,full=false)=>{
    await flush()
    const mark=await canvas.getAttribute('data-triangles')
    assert.ok(Number(mark)>0)
    const p=path.join(results,name+'.png')
    if(full)await pg.screenshot({path:p,fullPage:true})
    else await canvas.screenshot({path:p})
    const size=(await fs.stat(p)).size
    assert.ok(size>18000,name)
    const hash=createHash('sha256').update(await fs.readFile(p)).digest('hex')
    captures.push({name,visibleTriangles:Number(mark),bytes:size,sha256:hash})
    console.log(name,mark,size)
  }
  await snap('web',true)
  const file=async k=>path.basename(fileURLToPath(await pg.locator('#'+k).evaluate(a=>a.href)))
  assert.equal(await file('final'),edition+'.png')
  assert.equal(await file('source'),edition+'.jpg')
  assert.equal(await file('detail'),edition+'.png')
  await canvas.focus()
  await snap('front')
  await pg.locator('[data-angle=offset]').click()
  assert.equal(await file('final'),edition+'-offset.png')
  await snap('offset')
  await pg.locator('#clay').click()
  assert.equal(await pg.locator('#finish').isDisabled(),true)
  await snap('clay')
  await pg.locator('#clay').click()
  await canvas.focus()
  for(const [tag,key] of [['west','ArrowLeft'],['east','ArrowRight']]){
    await canvas.press('0')
    for(let i=0;i<2;i++)await canvas.press(key)
    await snap(tag)
  }
  await canvas.press('0')
  const rect=await canvas.boundingBox()
  for(const [tag,x,y] of targets){
    await canvas.press('0'); await flush()
    const u=rect.x+rect.width*x/width,v=rect.y+rect.height*y/height
    await pg.mouse.move(u,v)
    for(let i=0;i<4;i++){await pg.mouse.wheel(0,-355);await flush()}
    await snap(tag)
  }
  await canvas.press('0');await flush()
  await snap('restored')
  assert.equal(captures[1].sha256,captures.at(-1).sha256)
  await pg.locator('#finish').click()
  await snap('raw')
  await pg.locator('#finish').click()
  await canvas.focus()
  // Start both captures in the same keyboard-focus state.
  await canvas.press('0')
  await flush()
  const recovery=await canvas.evaluate(el=>new Promise(resolve=>{
    const context=el.getContext('webgl2')
    const ext=context?.getExtension('WEBGL_lose_context')
    if(!ext){resolve('unavailable');return}
    const deadline=setTimeout(()=>resolve('timeout'),20000)
    el.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      setTimeout(()=>ext.restoreContext(),500)
    },{once:true})
    el.addEventListener('webglcontextrestored',()=>{
      clearTimeout(deadline)
      requestAnimationFrame(()=>requestAnimationFrame(()=>resolve('restored')))
    },{once:true})
    ext.loseContext()
  }))
  assert.notEqual(recovery,'timeout')
  if(recovery==='restored'){
    await snap('recovered')
    assert.equal(captures[1].sha256,captures.at(-1).sha256)
  }
  for (const width of [390,320]){
    await pg.setViewportSize({width,height:844})
    await flush()
    assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await snap('web-'+width,true)
  }
  const unique=captures.filter(c=>!['restored','recovered'].includes(c.name))
  assert.equal(new Set(unique.map(c=>c.sha256)).size,unique.length)
  assert.deepEqual(issues,[]);assert.deepEqual(external,[])
  await fs.writeFile(path.join(results,'review.json'),JSON.stringify({browser:browser.version(),
      hash:report.meshSha256,totalTriangles:report.triangles,recovery,issues,external,captures},null,2)+'\n')
}finally{await browser.close()}
