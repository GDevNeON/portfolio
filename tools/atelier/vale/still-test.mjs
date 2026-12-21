// Compare the first interactive frame with the settled frame from a single
// camera stop. Observe the two actual draw completions without changing GLSL.
import {chromium} from 'playwright'
import {browserPath} from '../../../scripts/foundation-paths.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
import {rgb} from './pigment.mjs'
const [folder,out]=process.argv.slice(2)
await mkdir(out,{recursive:true})
const w=1440,h=357
function measure(file,rect){
  const data=rgb(file,w,h,null,true)
  function y(x,j){
    const i=(x+w*j)*3
    return .2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
  }
  const [l,t,r,b]=rect
  let n=0,sum=0,square=0,extrema=0,lap=0,edge=0
  for(let j=t;j<b;j++)for(let x=l;x<r;x++){
    const a=y(x,j),u=y(x-1,j),v=y(x+1,j),s=y(x,j-1),q=y(x,j+1)
    const excursion=Math.max(a-Math.max(u,v,s,q),Math.min(u,v,s,q)-a)
    if(excursion>8)extrema++
    lap+=Math.abs(4*a-u-v-s-q)
    edge+=Math.hypot(v-u,q-s)
    n++;sum+=a;square+=a*a
  }
  return {rect,n,extrema,mean:sum/n,sd:Math.sqrt(square/n-(sum/n)**2),laplacian:lap/n,gradient:edge/n}
}
const browser=await chromium.launch({headless:true,executablePath:browserPath(),
  args:['--disable-background-networking','--no-first-run','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:w,height:770},offline:true})
  const errors=[],requests=[]
  page.on('request',r=>requests.push(r.url().split('/').at(-1)))
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,480))})
  await page.goto(pathToFileURL(path.resolve(folder,'index.html')).href,{timeout:180000})
  await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready==='A01',null,{timeout:180000})
  const bounds=await page.locator('canvas').boundingBox()
  async function wait(){
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
    await page.waitForFunction(()=>!riverStudy.stream.stats.busy&&!riverStudy.still.busy,null,{timeout:120000})
  }
  await wait()
  const rows=[]
  for(const [name,x,z,delta,rect] of [['sail',.127,.601,-2050,[132,26,301,79]],
    ['tower',.873,.291,-3130,[210,30,1260,332]],['falls',.413,.79,-2290,[105,22,1310,338]],
    ['veins',.247,.702,-3230,[330,40,1110,317]],['spur',.299,.91,-2870,[350,40,1090,317]],
    ['hamlet',.756,.68,-3020,[1014,172,1204,314]],['pools',.715,.89,-3050,[982,274,1077,355]]]){
    await page.locator('#reset').click()
    await page.mouse.move(bounds.x+x*bounds.width,bounds.y+z*bounds.height)
    await page.mouse.wheel(0,delta)
    await page.waitForFunction(()=>riverStudy.stream.stats.resident.some(id=>id.startsWith('paint-'))&&
      !riverStudy.stream.stats.busy,null,{timeout:120000})
    await wait()
    const count=requests.length
    const pair=await page.evaluate(()=>new Promise(resolve=>{
      const {still,camera,stream,hash}=riverStudy
      const c=document.querySelector('canvas'),gl=c.getContext('webgl2')
      const metrics=()=>({eye:camera.position.toArray(),projection:camera.projectionMatrix.toArray(),
        matrix:camera.matrixWorld.toArray(),resident:stream.stats.resident.sort(),triangles:stream.stats.triangles})
      const initial=metrics()
      let first,done=still.completed
      const watch=new MutationObserver(()=>{first=c.toDataURL();watch.disconnect()})
      watch.observe(c,{attributes:true,attributeFilter:['data-ready']})
      // Capture the resolved framebuffer before the browser discards it.
      Object.defineProperty(still,'completed',{configurable:true,enumerable:true,get:()=>done,set(value){
        Object.defineProperty(still,'completed',{configurable:true,enumerable:true,writable:true,value})
        const last=c.toDataURL()
        requestAnimationFrame(()=>resolve({hash,first,last,initial,final:metrics(),still:{...still},
          lost:gl.isContextLost(),error:gl.getError()}))
      }})
      const clay=document.querySelector('#clay')
      clay.click();clay.click()
    }))
    const {first,last,initial,final,still,error,lost,hash}=pair
    assert.equal(requests.length,count,'Idle refinement must not request more chunks')
    assert.deepEqual(initial,final)
    assert.ok(still.samples===4&&!still.busy&&!error&&!lost)
    if(name==='veins'||name==='spur')assert.ok(initial.resident.includes('paint-7'))
    if(name==='hamlet'||name==='pools')assert.ok(initial.resident.includes('paint-10'))
    const read=async(suffix,uri)=>{
      const file=path.join(out,name+'-'+suffix+'.png')
      await writeFile(file,Buffer.from(uri.split(',')[1],'base64'))
      const stats=measure(file,rect)
      assert.ok(stats.sd>1)
      return stats
    }
    const quick=await read('moving',first),settled=await read('settled',last)
    rows.push({name,hash,initial,final,still,error,lost,extraRequests:requests.length-count,quick,settled})
    console.log(name,quick.laplacian,settled.laplacian,quick.extrema,settled.extrema,still.lastMs)
  }
  await page.locator('#reset').click()
  await wait()
  const reset=await (await page.waitForFunction(()=>{
    const {still,stream}=riverStudy
    return !still.busy&&!stream.stats.busy&&!still.bytes&&{...still}
  },null,{timeout:120000})).jsonValue()
  assert.ok(!reset.busy)
  assert.equal(reset.bytes,0)
  assert.deepEqual(errors,[])
  await writeFile(path.join(out,'still.json'),JSON.stringify({rows,reset,errors,
    method:'First displayed frame and four-sample resolve of a single static view. Extrema exceed all four adjacent luma values in one direction by more than eight. Includes genuine highlights. Not a likeness metric.'},null,2)+'\n')
}finally{await browser.close()}
