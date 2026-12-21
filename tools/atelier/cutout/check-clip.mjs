import { chromium } from 'playwright'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { rgb } from '../vale/pigment.mjs'

const [out,work]=process.argv.slice(2).map(p=>resolve(p))
const proof=join(work,'proof')
const video=join(out,'A01.mp4')
const browser=await chromium.launch({executablePath:browserPath()})
try {
  const page=await browser.newPage({viewport:{width:1920,height:476}})
  await page.goto(pathToFileURL(video).href,{waitUntil:'domcontentloaded'})
  const info=await page.evaluate(async()=>{
    const v=document.querySelector('video')
    v.pause()
    if(v.readyState<2)await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(v.error.message)})
    v.controls=false
    document.body.style='margin:0'
    v.style='width:1920px;height:476px;position:fixed;inset:0'
    return {width:v.videoWidth,height:v.videoHeight,duration:v.duration}
  })
  assert.deepEqual(info,{width:1920,height:476,duration:10})
  info.samples=[]
  for(const n of [1,61,121,181,240]){
    await page.evaluate(async time=>{
      const v=document.querySelector('video')
      await new Promise((resolve,reject)=>{
        v.addEventListener('seeked',resolve,{once:true})
        v.onerror=()=>reject(v.error.message)
        v.currentTime=time
      })
    },(n-.5)/24)
    const file=join(proof,'clip-'+n+'.png')
    await page.locator('video').screenshot({path:file})
    const frame=rgb(join(work,'frames',String(n).padStart(3,'0')+'.png'),1920,476,null,true)
    const actual=rgb(file,1920,476,null,true)
    const mae=actual.reduce((total,v,i)=>total+Math.abs(v-frame[i]),0)/actual.length
    info.samples.push({n,mae})
    assert(mae<6,JSON.stringify({n,mae}))
  }
  info.sha256=createHash('sha256').update(readFileSync(video)).digest('hex')
  console.log(info)
  writeFileSync(join(proof,'clip.json'),JSON.stringify(info,null,2))
} finally {await browser.close()}
