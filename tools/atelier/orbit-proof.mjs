import { chromium } from 'playwright'
import { browserPath } from '../../scripts/foundation-paths.mjs'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import path from 'node:path'
import {createHash} from 'node:crypto'
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
const folder=path.resolve(process.argv[2])
await fs.mkdir(folder,{recursive:true})
const ids=process.argv.slice(3)
const errors=[]
try{
  for(const id of ids){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    page.setDefaultTimeout(120000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    page.on('response',r=>{if(!r.ok())errors.push([r.status(),r.url()])})
    await page.goto('http://127.0.0.1:4189/?scene='+id,{waitUntil:'domcontentloaded'})
    const canvas=page.locator('canvas')
    const descriptor=JSON.parse(await fs.readFile(path.join(process.env.WORLD_REVIEW_ROOT || '../Worlds-3D',id+'.mesh.json'),'utf8'))
    const report={id,browser:browser.version(),geometryHash:descriptor.geometryHash,grade:descriptor.grade,volumes:descriptor.fog.length,views:[]}
    try {
      await page.locator('canvas[data-triangles]').waitFor()
      async function snap(name){
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
        const hash=createHash('sha256').update(await page.screenshot({path:path.join(folder,id+'-'+name+'.png')})).digest('hex')
        const triangles=Number(await canvas.getAttribute('data-triangles'))
        assert.ok(triangles>1000)
        const pixels=createHash('sha256').update(await canvas.screenshot()).digest('hex')
        report.views.push({name,hash,triangles,pixels})
      }
      await snap('front')
      const post=page.locator('#finish')
      assert.equal(await post.getAttribute('aria-pressed'),'true')
      await post.click()
      await snap('base')
      await post.click()
      await snap('graded')
      assert.equal(report.views[0].triangles,report.views[1].triangles)
      assert.notEqual(report.views[1].pixels,report.views[2].pixels)
      assert.equal(await post.getAttribute('aria-pressed'),'true')
      await canvas.press('ArrowRight')
      await canvas.press('+')
      await snap('key')
      await canvas.press('0')
      await page.locator('[data-angle=side]').click()
      await snap('side')
      await canvas.dblclick()
      await page.mouse.move(640,390)
      await page.mouse.down()
      await page.mouse.move(710,405,{steps:3})
      await page.mouse.up()
      await snap('drag')
      await page.locator('[data-angle=rear]').click()
      await snap('rear')
      await page.locator('#clay').click()
      await snap('clay')
      assert.ok(await post.isDisabled())
      assert.notEqual(report.views.at(-1).pixels,report.views.at(-2).pixels)
      await page.locator('#clay').click()
      assert.equal(await post.getAttribute('aria-pressed'),'true')
      assert.equal(new Set(report.views.filter(v=>!['base','graded','clay'].includes(v.name)).map(row=>row.pixels)).size,5)
      await page.setViewportSize({width:320,height:720})
      await page.locator('[data-angle=front]').click()
      await snap('mobile')
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      assert.deepEqual(errors,[])
      console.log(id,'pass',report.views[0].triangles)
    } finally {
      await fs.writeFile(path.join(folder,id+'.json'),JSON.stringify({...report,errors},null,2))
      await page.close()
    }
  }
}finally{await browser.close()}
