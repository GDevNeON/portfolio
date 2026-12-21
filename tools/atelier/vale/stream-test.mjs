// Exercise the delivered file:// viewer without an HTTP server.
import {chromium} from 'playwright'
import {browserPath} from '../../../scripts/foundation-paths.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const [folder,out,mode]=process.argv.slice(2)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:browserPath(),args:['--disable-background-networking','--no-first-run','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:770},offline:true})
  const errors=[],requests=[],shots=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',msg=>{
    if(['error','warning'].includes(msg.type()))console.log(msg.text().slice(0,800))
    if(msg.type()==='error')errors.push(msg.text().slice(0,480))
  })
  page.on('request',r=>requests.push(r.url().split('/').at(-1)))
  const t=Date.now()
  await page.goto(pathToFileURL(path.resolve(folder,'index.html')).href,{timeout:150000})
  await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready||document.querySelector('#loading')?.innerText.startsWith('Không'),null,{timeout:180000})
  assert.equal(await page.locator('canvas').getAttribute('data-ready'),'A01')
  const readyMs=Date.now()-t
  const canvas=page.locator('canvas'),bounds=await canvas.boundingBox()
  async function capture(name){
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
    await page.waitForFunction(()=>!globalThis.riverStudy.stream?.stats.busy,null,{timeout:120000})
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
    // The last LOD swap can schedule a shadow refresh 110 ms later.
    // Resolve and collect metrics in the same frame, after that refresh.
    const sample=await (await page.waitForFunction(()=>{
      const {camera,hash,info,stream,still}=globalThis.riverStudy
      const state=stream?.stats
      if(state?.busy||still?.busy)return false
      const clay=document.querySelector('#clay').getAttribute('aria-pressed')==='true'
      if(still&&!clay&&state.resident.some(x=>x.startsWith('paint-'))&&still.samples!==4)return false
      const c=document.querySelector('canvas'),gl=c.getContext('webgl2')
      return {hash,still:still&&{...still},eye:camera.position.toArray(),base:info.baseTriangles??info.triangles,
        canvas:[c.width,c.height],lost:gl.isContextLost(),code:gl.getError(),...state}
    },null,{timeout:120000})).jsonValue()
    assert.ok(!sample.lost&&!sample.code)
    if(mode!=='baseline'){
      assert.equal(sample.errors,0)
      assert.ok(sample.peakLoads<=2)
      assert.ok(sample.resident.filter(x=>x.startsWith('mesh')).length<=sample.maxCells)
      assert.ok(sample.triangles<=sample.maxExtra)
      assert.ok(sample.resident.length<=sample.maxCells+sample.layers)
      assert.ok(sample.resident.filter(x=>x.startsWith('paint')).length<=sample.layers)
    }
    shots.push({name,...sample})
    console.log(name,sample.resident,sample.triangles)
    await canvas.screenshot({path:path.join(out,name+'.png'),timeout:120000})
  }
  await capture('web')
  for(const [name,u,v,delta] of [['falls',.413,.79,-2290],['tower',.873,.291,-3130],['sail',.127,.601,-2050]]){
    await page.locator('#reset').click()
    await page.mouse.move(bounds.x+u*bounds.width,bounds.y+v*bounds.height)
    await page.mouse.wheel(0,delta)
    await capture(name)
  }
  await page.locator('#clay').click()
  await capture('clay')
  await page.locator('#clay').click()
  await page.locator('#reset').click()
  await page.mouse.move(719,380)
  await page.mouse.down()
  await page.mouse.move(733,384,{steps:2})
  await page.mouse.up()
  await capture('orbit')
  await page.locator('#reset').click()
  await capture('reset')
  await page.mouse.move(720,370)
  await page.mouse.wheel(0,2600)
  await capture('far')
  if(mode!=='baseline'){
    // Interrupt a load during transit. All in-flight responses must respect
    // the new selection, including when clay mode is toggled during a swap.
    await page.locator('#reset').click()
    await page.mouse.move(bounds.x+.873*bounds.width,bounds.y+.29*bounds.height)
    await page.mouse.wheel(0,-3130)
    await page.waitForFunction(()=>globalThis.riverStudy.stream.stats.busy)
    await page.locator('#clay').click()
    await page.locator('#reset').click()
    await page.mouse.move(720,370)
    await page.mouse.wheel(0,2600)
    await page.locator('#clay').click()
    await capture('rapid')
    assert.equal(shots.find(s=>s.name==='far').resident.length,0)
    assert.equal(shots.at(-1).resident.length,0)
  }
  await writeFile(path.join(out,'loading.json'),JSON.stringify({readyMs,shots,requests,errors},null,2)+'\n')
  assert.deepEqual(errors,[])
  assert.ok(!requests.some(r=>r.endsWith('.glb')||r.endsWith('.blend')))
  if(mode!=='baseline'){
    assert.equal(shots[0].resident.filter(x=>x.startsWith('paint')).length,0)
    assert.ok(shots[0].fetched<shots[0].total/3)
    assert.ok(shots.some(s=>s.triangles>0))
    const falls=shots.find(s=>s.name==='falls')
    assert.ok(falls.resident.includes('paint-8'))
    if(falls.windborne!==undefined){
      assert.equal(falls.windborne,29)
      assert.ok(falls.eye[2]<60,'Camera stopped at the foreground leaves')
      assert.equal(falls.still.samples,4)
      assert.equal(shots.find(s=>s.name==='reset').still.bytes,0)
    }
    assert.ok(shots.find(s=>s.name==='sail').resident.includes('paint-6'))
    assert.ok(shots.find(s=>s.name==='tower').resident.includes('paint-5'))
    assert.ok(shots.some(s=>s.resident.some(id=>id.startsWith('paint'))))
    assert.ok(shots.at(-1).evicted>0)
    assert.equal(shots.at(-1).resident.length,0)
    assert.deepEqual([...shots[0].resident].sort(),[...shots.find(s=>s.name==='reset').resident].sort())
  }
}finally{await browser.close()}
