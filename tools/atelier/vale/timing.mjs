// Local diagnostic. Force a completed frame before taking each timestamp.
// The result includes event delivery and readback. It is not a GPU FPS estimate.
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {browserPath} from '../../../scripts/foundation-paths.mjs'
const [folder,output]=process.argv.slice(2)
const browser=await chromium.launch({headless:true,executablePath:browserPath(),args:['--disable-background-networking','--enable-unsafe-swiftshader','--no-first-run']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:650},offline:true})
  page.on('pageerror',e=>console.error(e))
  const start=Date.now()
  await page.goto(pathToFileURL(path.resolve(folder,'index.html')).href,{timeout:120000})
  await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready,null,{timeout:180000})
  const readyMs=Date.now()-start
  const stats=await page.evaluate(async()=>{
    const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
    const dbg=gl.getExtension('WEBGL_debug_renderer_info')
    const renderer=dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
    const rgba=new Uint8Array(4),samples=[]
    const {drawables,hash,info}=globalThis.riverStudy
    if(info.id!=='A01')throw Error('Expected A01')
    const reset=document.querySelector('#reset')
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    for(let i=-2;i<9;i++){
      await frame()
      const start=performance.now()
      reset.click()
      await frame()
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
      gl.finish()
      if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('GL failure')
      if(i>=0)samples.push(+(performance.now()-start).toFixed(2))
    }
    return {hash,renderer,canvas:[canvas.width,canvas.height],drawables,triangles:info.triangles,
      completedResetMs:samples,medianMs:[...samples].sort((a,b)=>a-b)[4]}
  })
  const result={...stats,readyMs,chromium:browser.version()}
  console.log(result)
  await writeFile(output,JSON.stringify(result,null,2)+'\n')
}finally{await browser.close()}
