// Fixed close cameras for shape and surface review. Use the shipped offline
// viewer, its live camera, page budget and clay switch. These are inspection
// poses, not a motion path. stream-test.mjs verifies real pointer movement.
import {chromium} from 'playwright'
import {browserPath} from '../../../scripts/foundation-paths.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const [folder,out]=process.argv.slice(2)
await mkdir(out,{recursive:true})
const cameras=[
  ['drum',[45.46,34.34,17.56],[56.2,34.09,4]],
  ['glaze',[51.24,36.91,12.76],[56.73,35.82,4.27]],
  ['side',[62.55,33.68,15.39],[56.22,33.56,4]],
  ['portal',[49.7,23.09,16.38],[56.79,23.4,8.16]],
  ['chute',[-21.18,10.76,-6.36],[-18.67,6.87,-22.52]],
  ['towerlet',[42.825,9.2875,-30.675],[50.2625,6.3,-45]],
  ['cove',[36.32,9.96,-24.5],[49.85,4.29,-45]],
  ['hamlet',[26.6,22.53,15.43],[38.85,17.17,5.12]],
  ['spring',[29.26,11.36,-2.66],[40.3,6.47,-11.38]],
  ['overflow',[37.45,8.46,-10.84],[40.76,5.83,-6.43]],
  ['fabric',[-24.37,29.69,59.4],[-20.12,29.54,54.7]],
  ['hollow',[-6.27,7.51,-6.86],[-7,7.24,-25.5]],
  ['trail',[10.18,14.48,3.15],[10.23,9.84,-4.49]],
  ['upland',[11,20,-17],[18,10.6,-49]],
  ['island',[-22.57,15,-63],[-24.65,6,-106.36]],
  ['veins',[-39,13.61,-9.27],[-58.35,10.51,-35.84]],
  ['spur',[-31.45,14.25,14.41],[-31.32,10.43,5.72]],
  ['slope',[-29,21.8,-51],[-52,9.2,-32]],
  ['valley',[-3,39,63],[-16.87,16.76,-30]]
]
const browser=await chromium.launch({headless:true,executablePath:browserPath(),args:['--disable-background-networking','--no-first-run','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:770},offline:true})
  const errors=[],photos=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,720))})
  await page.goto(pathToFileURL(path.resolve(folder,'index.html')).href,{timeout:180000})
  const canvas=page.locator('canvas')
  await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready==='A01',null,{timeout:180000})
  async function capture(name){
    await page.waitForFunction(()=>!globalThis.riverStudy.stream.stats.busy,null,{timeout:120000})
    await page.evaluate(async()=>{
      const clay=document.querySelector('#clay')
      // Two consecutive toggles coalesce into a single render with the same
      // materials, after all on-demand geometry and textures have settled.
      clay.click();clay.click()
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    })
    await page.waitForFunction(()=>!globalThis.riverStudy.still?.busy&&!globalThis.riverStudy.stream.stats.busy,null,{timeout:120000})
    const metrics=await page.evaluate(()=>{
      const {hash,camera,stream,still}=globalThis.riverStudy
      const clay=document.querySelector('#clay'),gl=document.querySelector('canvas').getContext('webgl2')
      return {hash,still,eye:camera.position.toArray(),direction:camera.getWorldDirection(camera.position.clone()).toArray(),
        clay:clay.getAttribute('aria-pressed'),lost:gl.isContextLost(),error:gl.getError(),...stream.stats}
    })
    assert.ok(!metrics.lost&&!metrics.error&&!metrics.errors)
    assert.ok(metrics.triangles<=metrics.maxExtra)
    assert.ok(metrics.resident.length<=metrics.maxCells+metrics.layers)
    photos.push({name,...metrics})
    await canvas.screenshot({path:path.join(out,name+'.png'),timeout:120000})
    console.log(name,metrics.resident.filter(p=>p.includes('paint')))
  }
  await page.locator('#clay').click()
  await capture('initial-clay')
  await page.locator('#clay').click()
  for(const [name,eye,aim] of cameras){
    await page.evaluate(({eye,aim})=>{
      const {camera,stream}=globalThis.riverStudy
      camera.position.fromArray(eye)
      camera.lookAt(...aim)
      camera.updateMatrixWorld()
      const distance=camera.position.distanceTo(camera.position.clone().fromArray(aim))
      stream.update(camera,distance,()=>{},true)
    },{eye,aim})
    await capture(name)
    if(['drum','side','chute','fabric','portal','hollow','trail','upland','veins','spur','slope','cove','hamlet','spring','overflow'].includes(name)){
      await page.locator('#clay').click()
      await capture(name+'-clay')
      await page.locator('#clay').click()
    }
  }
  assert.deepEqual(errors,[])
  await writeFile(path.join(out,'survey.json'),JSON.stringify(photos,null,2)+'\n')
}finally{await browser.close()}
