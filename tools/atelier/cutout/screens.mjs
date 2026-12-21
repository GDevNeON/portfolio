import { chromium } from 'playwright'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const [out,dest]=process.argv.slice(2).map(p=>resolve(p))
mkdirSync(dest,{recursive:true})
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
try {
  const page=await browser.newPage({viewport:{width:1920,height:900},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
  await page.route(/^https?:/,r=>r.abort())
  await page.goto(pathToFileURL(join(out,'index.html')).href)
  const stage=page.locator('#stage')
  await page.waitForSelector('#stage[data-ready=true]',{timeout:30000})
  await page.evaluate(()=>document.fonts.ready)
  const save=async(name,part=page)=>part.screenshot({path:join(dest,name+'.png')})
  console.log(await page.locator('canvas').evaluate(e=>[e.width,e.height,{...e.dataset}]))
  await save('neutral',stage)
  await page.locator('#pair').click()
  await page.locator('#play').click()
  await page.waitForTimeout(1150)
  await page.locator('#play').click()
  await save('wipe')
  await page.locator('#scene').click()
  await page.locator('#reset').click()
  for(const [width,height] of [[1440,900],[1024,728],[768,960],[390,844],[320,640],[812,375]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(150)
    await save('ui-'+width)
    const {over,vertical,box}=await page.evaluate(()=>({over:document.documentElement.scrollWidth-innerWidth,
      vertical:document.documentElement.scrollHeight-innerHeight,box:document.querySelector('canvas').getBoundingClientRect().toJSON()}))
    console.log(width,over,vertical,box.width,box.height)
  }
  await page.setViewportSize({width:1440,height:820})
  await page.locator('#region').selectOption({index:6})
  await save('roof')
  await page.locator('#reset').click()
  await page.locator('#stage').focus()
  for(let i=0;i<4;i++) await page.keyboard.press('ArrowLeft')
  for(let i=0;i<4;i++) await page.keyboard.press('ArrowDown')
  await save('sweep',stage)
  writeFileSync(join(dest,'console.json'),JSON.stringify(errors))
  assert.deepEqual(errors,[])
} finally {await browser.close()}
