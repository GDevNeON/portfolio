import {chromium} from 'playwright'
import {browserPath} from '../../../scripts/foundation-paths.mjs'
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
const [file,dir]=process.argv.slice(2)
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:browserPath()})
const data={version:browser.version(),note:'Headless Edge, 960 x 600. Wall time incl. pixel readback. GPU timestamp when available, otherwise null. One discarded warmup per camera and variant, three samples, no FPS or hardware certification. Frozen mirror only for isolating its update cost.',errors:[],trials:[]}
try{
 const page=await browser.newPage({viewport:{width:960,height:600}})
 page.on('pageerror',err=>data.errors.push(String(err)))
 page.on('console',msg=>{if(msg.type()==='error')data.errors.push(msg.text())})
 const url=pathToFileURL(path.resolve(file))
 if(process.argv[4]==='large')url.searchParams.set('batches','large')
 await page.goto(url.href)
 await page.waitForSelector('canvas[data-frame]',{timeout:120000})
 data.river=await page.evaluate(()=>window.riverStudy?{grouped:riverStudy.grouped,hash:riverStudy.hash,meshes:riverStudy.drawables}:null)
 data.renderer=await page.evaluate(()=>{
   const gl=document.querySelector('canvas').getContext('webgl2')
   const ext=gl.getExtension('WEBGL_debug_renderer_info')
   return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
 })
 for(const p of [0,.333,.475]){
   const samples=await page.evaluate(async p=>{
     study.seek(p)
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
     const modes=[[true,true],[false,true],[true,false],[false,false]]
     const rows=modes.map(([ao,reflection])=>({ao,reflection,ms:[],gpu:[]}))
     for(let k=0;k<=3;k++)for(let i=0;i<4;i++){
       const j=(i+k)%4,m=await study.measure(...modes[j])
       if(k){rows[j].ms.push(m.elapsed);rows[j].gpu.push(m.gpu)}
       Object.assign(rows[j],{triangles:m.triangles,calls:m.calls})
     }
     rows.forEach(row=>row.median=row.ms.slice().sort((a,b)=>a-b)[1])
     return rows
   },p)
   assert.equal(samples.length,4)
   assert.ok(samples[0].triangles>samples[1].triangles&&samples[0].triangles>samples[2].triangles)
   data.trials.push({p,samples})
   console.log(p,samples.map(s=>s.median))
 }
 assert.deepEqual(data.errors,[])
 data.complete=true
}finally{
 await writeFile(path.join(dir,'comparison.json'),JSON.stringify(data,null,2)+'\n')
 await browser.close()
}
