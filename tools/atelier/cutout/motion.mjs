// Record a deterministic camera cycle using the delivered WebGL renderer.
import { chromium } from 'playwright'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const [out,work]=process.argv.slice(2).map(p=>resolve(p))
const frames=join(work,'frames')
mkdirSync(frames,{recursive:true})
const browser=await chromium.launch({executablePath:browserPath()})
try {
  const page=await browser.newPage({viewport:{width:1920,height:900},deviceScaleFactor:1})
  await page.route(/^https?:/,r=>r.abort())
  await page.goto(pathToFileURL(join(out,'index.html')).href)
  await page.waitForSelector('#stage[data-ready=true]')
  await page.evaluate(()=>document.fonts.ready)
  for(let i=0;i<240;i++){
    const shot=await page.evaluate(t=>{
      if(canvas.width!==1920||canvas.height!==476||canvas.dataset.engine!=='webgl2')throw Error('Need full WebGL frame')
      x=Math.sin(2*Math.PI*t)
      y=.72*x
      redraw()
      const gl=canvas.getContext('webgl2')
      const buffer=new Uint8Array(1920*476*4)
      gl.readPixels(0,0,1920,476,gl.RGBA,gl.UNSIGNED_BYTE,buffer)
      let missing=0
      for(let k=3;k<buffer.length;k+=4)if(buffer[k]!==255)missing++
      return {image:canvas.toDataURL('image/png').split(',')[1],missing}
    },i/240)
    assert.equal(shot.missing,0,'Open texel in frame '+i)
    writeFileSync(join(frames,String(i+1).padStart(3,'0')+'.png'),Buffer.from(shot.image,'base64'))
  }
  console.log('240 frames, no transparent pixels')
} finally {await browser.close()}
