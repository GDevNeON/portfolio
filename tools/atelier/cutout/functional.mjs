import { chromium } from 'playwright'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const [out,work]=process.argv.slice(2).map(p=>resolve(p))
const proof=join(work,'proof')
mkdirSync(proof,{recursive:true})
const url=pathToFileURL(join(out,'index.html')).href
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
const report={browser:browser.version(),errors:[],requests:[],regions:[],screens:[]}
async function open(options={},fallback=false){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',...options})
  page.on('pageerror',e=>report.errors.push(e.message))
  await page.route(/^https?:/,r=>{report.requests.push(r.request().url());return r.abort()})
  if(fallback)await page.addInitScript(()=>{
    const native=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:native.call(this,type,...args)
    }
  })
  await page.goto(url)
  await page.waitForSelector('#stage[data-ready=true]')
  await page.evaluate(()=>document.fonts.ready)
  return page
}
try {
  const p=await open()
  const state=()=>p.evaluate(()=>({x,y,zoom,cx,cy,mode,animating:!!tick}))
  const start=await state()
  assert.deepEqual(start,{x:0,y:0,zoom:1,cx:960,cy:238,mode:'scene',animating:false})
  await p.mouse.move(720,440)
  await p.mouse.down()
  await p.mouse.move(385,520,{steps:8})
  await p.mouse.up()
  const drag=await state()
  assert(drag.x>.9&&drag.y>.3)
  await p.keyboard.press('0')
  assert.deepEqual(await state(),start)
  await p.mouse.wheel(0,-300)
  await p.waitForFunction(()=>zoom>1)
  await p.locator('#plus').click()
  assert((await state()).zoom>2)
  await p.locator('#reset').click()
  await p.locator('#play').click()
  await p.waitForFunction(()=>Math.abs(x)>.1)
  await p.locator('#play').click()
  const paused=await state()
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  assert.deepEqual(await state(),paused)
  await p.locator('#reset').click()
  await p.locator('#pair').click()
  const slider=p.locator('#split')
  await slider.click({position:{x:420,y:75}})
  assert(+await slider.inputValue()<35)
  await slider.focus()
  await p.keyboard.press('Home')
  assert.equal(await slider.inputValue(),'0')
  await p.keyboard.press('End')
  assert.equal(await slider.inputValue(),'100')
  await p.locator('#source').click()
  assert(await p.locator('#play').isDisabled())
  await p.locator('#scene').click()
  for(let n=1;n<=12;n++){
    await p.locator('#region').selectOption({index:n})
    const tile=await p.evaluate(()=>{
      redraw()
      const gl=canvas.getContext('webgl2')
      const pixels=new Uint8Array(canvas.width*canvas.height*4)
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let min=255
      for(let j=3;j<pixels.length;j+=4)min=Math.min(min,pixels[j])
      return {cx,cy,w:layout.w,h:layout.h,layers:Number(canvas.dataset.drawn),min}
    })
    const tx=((n-1)%6)*320,ty=n<=6?0:238
    assert(tile.cx-tile.w/2<=tx+.5&&tile.cx+tile.w/2>=tx+319.5)
    assert(tile.cy-tile.h/2<=ty+.5&&tile.cy+tile.h/2>=ty+237.5)
    assert(tile.min===255&&tile.layers<17)
    report.regions.push(tile)
    await p.locator('#stage').screenshot({path:join(proof,'zoom-'+n+'.png')})
  }
  await p.locator('#reset').click()
  report.recovery=await p.evaluate(async()=>{
    const gl=canvas.getContext('webgl2')
    const ext=gl.getExtension('WEBGL_lose_context')
    if(!ext)return 'unsupported'
    const lost=new Promise(resolve=>canvas.addEventListener('webglcontextlost',()=>resolve(stage.dataset.ready),{once:true}))
    ext.loseContext()
    const atLoss=await lost
    await new Promise(r=>setTimeout(r,150))
    ext.restoreContext()
    return atLoss
  })
  if(report.recovery!=='unsupported'){
    await p.waitForSelector('#stage[data-ready=true]')
    assert.equal(report.recovery,'false')
    report.recovery='restored'
  }
  await p.close()

  for(const [width,height] of [[1440,900],[1024,768],[768,960],[390,844],[320,640],[812,375]]){
    const mobile=width<=390
    const page=await open({viewport:{width,height},hasTouch:mobile,isMobile:mobile})
    await page.screenshot({path:join(proof,'screen-'+width+'.png')})
    const metrics=await page.evaluate(()=>({
      width:innerWidth,height:innerHeight,
      overflow:document.documentElement.scrollWidth-innerWidth,
      canvasSize:[canvas.clientWidth,canvas.clientHeight],
      motion:!!tick, mapped:!overview.hidden,
      smallest:Math.min(...[...document.querySelectorAll('button,select')].filter(el=>el.offsetWidth).map(el=>el.offsetHeight))
    }))
    assert(metrics.overflow===0&&!metrics.motion&&metrics.smallest>=44)
    if(mobile){
      assert(metrics.mapped)
      const nav=page.locator('#overview')
      await nav.tap({position:{x:width*.84,y:45}})
      assert(await page.evaluate(()=>cx>1400))
      await page.locator('#reset').tap()
      assert(await page.evaluate(()=>zoom===1&&cx===960))
      const session=await page.context().newCDPSession(page)
      const box=await page.locator('#stage').boundingBox()
      const pointer=(type,gap)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:gap?
        [-1,1].map((sign,i)=>({id:i+1,x:width/2+sign*gap,y:box.y+box.height/2})):[]})
      await pointer('touchStart',30)
      await pointer('touchMove',70)
      await pointer('touchEnd',0)
      await page.waitForFunction(()=>zoom>1.5)
      metrics.touch='map, reset and pinch'
    }
    report.screens.push(metrics)
    await page.close()
  }
  const fallback=await open({},true)
  assert.equal(await fallback.locator('canvas').getAttribute('data-engine'),'planes')
  await fallback.locator('#stage').focus()
  await fallback.keyboard.press('ArrowRight')
  assert(await fallback.evaluate(()=>x!==0))
  await fallback.screenshot({path:join(proof,'fallback.png')})
  await fallback.close()
  report.canvasFallback=true
  assert.deepEqual(report.requests,[])
  assert.deepEqual(report.errors,[])
  console.log('12 zoom regions, 6 screens, recovery:',report.recovery,'fallback OK')
  writeFileSync(join(proof,'functional.json'),JSON.stringify(report,null,2))
} finally { await browser.close() }
