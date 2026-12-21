// Inspect the twelve owner-supplied studies without resampling the cutout textures.
import { chromium } from 'playwright'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../../../../', import.meta.url))
const grid=join(root,'portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/evidence/a01-grid')
const {tiles}=JSON.parse(readFileSync(join(grid,'tiles.json')))
const work=resolve(process.argv[2])
const browser=await chromium.launch({executablePath:browserPath()})
try {
  const page=await browser.newPage({viewport:{width:1536,height:1152}})
  const shots=[]
  for(const tile of tiles){
    const pair=[]
    for(const [key,folder] of [['Original',join(root,'Worlds-3D/A01-Grid/Original')],['Enhanced',join(grid,'Enhanced')]]){
      const file=join(folder,tile.id+'.png')
      assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),tile[key].sha256.toLowerCase())
      pair.push(pathToFileURL(file).href)
    }
    shots.push(pair)
  }
  const html=join(work,'reference.html')
  writeFileSync(html,`<!doctype html><style>*{margin:0}main{display:grid;grid-template-columns:repeat(4,1fr)}img{width:100%;height:288px;display:block}</style>
    <main>${shots.map(pair=>'<img src="'+pair[1]+'">').join('')}</main>`)
  await page.goto(pathToFileURL(html).href)
  await page.screenshot({path:join(work,'reference-studies.png')})
  for(const n of ['master','owners']) {
    await page.goto(pathToFileURL(join(work,n+'.png')).href)
    await page.evaluate(()=>{document.querySelector('img').style='position:fixed;top:0;left:0;width:5760px;height:auto;max-width:none;max-height:none;'})
    await page.screenshot({path:join(work,n+'-rig.png')})
  }
  console.log('Verified 12 source hashes + 12 Enhanced hashes')
} finally {await browser.close()}
