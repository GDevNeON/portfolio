// One source camera per scene. Exercise the actual file URL, with network access disabled.
import {chromium} from 'playwright'
import {browserPath} from '../../../scripts/foundation-paths.mjs'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const [root,out,...only]=process.argv.slice(2)
const index=JSON.parse(await readFile(path.join(root,'index.json'),'utf8'))
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:browserPath(),args:[
  '--disable-background-networking','--no-first-run','--enable-unsafe-swiftshader'
]})
try{
  for(const {id,hash,triangles,width,height} of index){
    if(only.length&&!only.includes(id))continue
    const page=await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:1,offline:true})
    const errors=[],packages=[]
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,600))})
    page.on('request',req=>{
      if(/^https?:/.test(req.url()))errors.push(req.url())
      if(req.url().endsWith('/data.js'))packages.push(req.url().split('/').at(-2))
    })
    const url=pathToFileURL(path.resolve(root,'index.html'))
    if(id!==index[0].id)url.searchParams.set('scene',id)
    try{
      await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000})
      await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready||document.querySelector('#loading')?.innerText.startsWith('Không'),null,{timeout:120000})
      await page.evaluate(()=>document.fonts.ready)
      const row=await page.evaluate(()=>{
        const {camera,info,hash,drawables,lighting}=globalThis.riverStudy
        const {eye,target}=info.views[0]
        const file=key=>document.getElementById(key).getAttribute('href')
        const q=camera.position.clone()
        const axis=q.clone().fromArray(target).sub(q).normalize()
        const canvas=document.querySelector('canvas'),rect=canvas.getBoundingClientRect()
        return {id:canvas.dataset.ready,hash,drawables,lighting,baseHash:globalThis.riverStudy.baseHash,baseTriangles:info.baseTriangles,triangles:info.triangles,aspect:camera.aspect,
          links:[file("detail"),file("cycles")],frame:[rect.width,rect.height],cameras:info.views.length,
          eyeDelta:q.distanceTo(q.clone().fromArray(eye)),axisDelta:camera.getWorldDirection(q).distanceTo(axis),
          fovDelta:Math.abs(camera.fov-info.fov),overflow:document.body.scrollWidth>innerWidth||document.body.scrollHeight>innerHeight,
          lost:canvas.getContext('webgl2').isContextLost()}
      })
      await page.screenshot({path:path.join(out,id+'.png'),timeout:90000})
      await writeFile(path.join(out,id+'.json'),JSON.stringify({...row,packages,errors},null,2)+'\n')
      assert.deepEqual(errors,[])
      assert.deepEqual(packages,[id])
      assert.deepEqual(row.links,['./'+id+'/Detail.png','./'+id+'/'+id+'.png'])
      assert.equal(row.id,id)
      const model=JSON.parse(await readFile(path.join(root,id,'geometry.json'),'utf8'))
      if(model.finish){
        assert.equal(row.lighting.finish,model.finish)
        assert.ok(Math.abs(Math.log2(row.lighting.exposure)-model.exposure-model.webEV)<1e-6)
        assert.equal(row.lighting.bloom,model.bloom)
        assert.equal(row.lighting.sunlight,model.energy)
        assert.equal(row.lighting.lamps,model.lights?.length??0)
        if(model.sail||id==='A04'){
          const grid=row.lighting.cloudGrid
          assert.ok(grid.occupied>0&&grid.occupied<grid.dims.reduce((a,b)=>a*b))
          assert.ok(grid.lobes>0&&grid.pitch>0)
        }
        if(id==='A09')assert.equal(row.lighting.bayLights,2)
      }
      assert.equal(row.hash,hash)
      assert.equal(row.triangles,triangles)
      assert.equal(row.cameras,1)
      assert.equal(row.aspect,width/height)
      assert.ok(Math.abs(row.frame[0]-row.aspect*row.frame[1])<.1)
      assert.ok(row.eyeDelta<1e-8&&row.axisDelta<1e-8&&row.fovDelta<1e-8)
      assert.ok(!row.overflow&&!row.lost)
      if(model.sail){
        // Exercise the actual orbit, material toggle and reset of the delivered file.
        assert.equal(row.lighting.halo,model.halo?.length)
        await page.locator('#clay').click()
        assert.equal(await page.locator('#clay').getAttribute('aria-pressed'),'true')
        await page.mouse.move(683,340)
        await page.mouse.down()
        await page.mouse.move(712,354,{steps:2})
        await page.mouse.up()
        const changed=await page.evaluate(()=>{
          const {camera,info}=globalThis.riverStudy
          return camera.position.distanceTo(camera.position.clone().fromArray(info.views[0].eye))
        })
        assert.ok(changed>.1)
        await page.locator('#clay').click()
        await page.locator('canvas').screenshot({path:path.join(out,id+'-orbit.png'),timeout:90000})
        await page.locator('#reset').click()
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
        const restored=await page.evaluate(()=>{
          const {camera,info}=globalThis.riverStudy
          return camera.position.distanceTo(camera.position.clone().fromArray(info.views[0].eye))
        })
        assert.ok(restored<1e-8)
        assert.equal(await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').isContextLost()),false)
        assert.equal(await page.locator('#clay').getAttribute('aria-pressed'),'false')
        assert.deepEqual(errors,[])
        await writeFile(path.join(out,id+'-orbit.json'),JSON.stringify({hash,changed,restored,errors},null,2)+'\n')
      }
      console.log(id,'OK',row.triangles,row.frame)
    }catch(err){
      console.error(id,errors,err.message.slice(0,400))
      process.exitCode=1
    }finally{await page.close()}
  }
}finally{await browser.close()}
