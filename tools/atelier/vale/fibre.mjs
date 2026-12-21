// Controlled zoom review. Run the exact same offline viewer and gesture twice.
// Only the control page replaces the cubic sampling branch with bilinear taps.
// Never write the test shader to disk or change any packaged asset.
import {chromium} from 'playwright'
import {browserPath} from '../../../scripts/foundation-paths.mjs'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {rgb} from './pigment.mjs'
import assert from 'node:assert/strict'

const [folder,out]=process.argv.slice(2)
const sha=async path=>createHash('sha256').update(await readFile(path)).digest('hex')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:browserPath(),args:['--disable-background-networking','--no-first-run','--enable-unsafe-swiftshader']})
const rect=[125,8,439,46]
// The original test rectangle may also contain the boom or a seam.
// This second sample is wholly inside the cloth at the new stopping point.
const cloth=[132,26,301,79]
function measure(file,region){
  const pixels=rgb(file,1440,357)
  function luma(x,y){
    const i=3*(y*1440+x)
    return .2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
  }
  const [left,top,right,bottom]=region
  let sum=0,squared=0,n=0,jumps=0
  const d2=[]
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    const p=luma(x,y)
    sum+=p;squared+=p*p;n++
    if(x>left&&Math.abs(p-luma(x-1,y))>=5)jumps++
    if(x===left||x===right||y===top||y===bottom)continue
    const lap=4*p-luma(x+1,y)-luma(x-1,y)-luma(x,y-1)-luma(x,y+1)
    d2.push(Math.abs(lap))
  }
  d2.sort((a,b)=>a-b)
  return {n,mean:sum/n,deviation:Math.sqrt(Math.max(0,squared/n-(sum/n)**2)),jumps,
    laplacianMean:d2.reduce((a,b)=>a+b,0)/d2.length,laplacianP99:d2[Math.floor(d2.length*.99)]}
}

async function shot(control){
  const page=await browser.newPage({viewport:{width:1440,height:770},offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,420))})
  if(control)await page.addInitScript(()=>{
    const api=WebGL2RenderingContext.prototype
    const submit=api.shaderSource
    globalThis.linearShaders=0
    api.shaderSource=function(shader,source){
      if(source.includes('if(softness>.001)')){
        source=source.replace('if(softness>.001)','if(false)')
        globalThis.linearShaders++
      }
      return submit.call(this,shader,source)
    }
  })
  await page.goto(pathToFileURL(resolve(folder,'index.html')).href,{timeout:180000})
  await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready==='A01',null,{timeout:180000})
  const canvas=page.locator('canvas'),b=await canvas.boundingBox()
  async function settle(){
    await page.waitForFunction(()=>!globalThis.riverStudy.stream.stats.busy,null,{timeout:120000})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
    await page.waitForFunction(()=>{
      const {still,stream}=globalThis.riverStudy
      return !still||(!still.busy&&!stream.stats.busy&&
        (!stream.stats.resident.some(id=>id.startsWith('paint-'))||still.samples===4))
    },null,{timeout:120000})
  }
  await settle()
  await page.mouse.move(b.x+.127*b.width,b.y+.601*b.height)
  await page.mouse.wheel(0,-2050)
  await settle()
  const result=await page.evaluate(()=>{
    const {hash,camera,stream}=globalThis.riverStudy
    const gl=document.querySelector('canvas').getContext('webgl2')
    const {resident,triangles,errors}=stream.stats
    return {override:globalThis.linearShaders??0,hash,eye:camera.position.toArray(),
      aim:camera.getWorldDirection(camera.position.clone()).toArray(),
      resident:resident.sort(),triangles,errors,lost:gl.isContextLost(),error:gl.getError()}
  })
  assert.equal(result.override>0,control)
  assert.ok(result.resident.some(key=>key.startsWith('paint-')))
  assert.ok(!result.errors&&!result.lost&&!result.error)
  const name=control?'linear':'filtered',file=join(out,name+'.png')
  await canvas.screenshot({path:file,timeout:120000})
  assert.deepEqual(errors,[])
  await page.close()
  return {name,fileHash:await sha(file),stats:measure(file,rect),cloth:measure(file,cloth),...result}
}
try{
  const linear=await shot(true),filtered=await shot(false)
  for(const k of ['hash','eye','aim','resident','triangles'])assert.deepEqual(linear[k],filtered[k],k)
  const report={rect,cloth,viewer:await sha(join(folder,'viewer.js')),linear,filtered,
    method:'Same geometry, pigment, camera and pages. Horizontal jumps >= 5 sRGB luma. Absolute 4-neighbour Laplacian on patch interior. Local variation and local contrast, not similarity.'}
  await writeFile(join(out,'fibre.json'),JSON.stringify(report,null,2)+'\n')
  console.log(linear.stats,filtered.stats,linear.cloth,filtered.cloth)
}finally{await browser.close()}
