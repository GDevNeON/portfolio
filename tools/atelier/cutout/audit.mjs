// The proof reads the rendered canvas including alpha, before compositing
// against the page background. Test the actual local entry with networking off.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { rgb } from '../vale/pigment.mjs'
import { browserPath } from '../../../scripts/foundation-paths.mjs'

const [out,work]=process.argv.slice(2).map(p=>resolve(p))
const root=fileURLToPath(new URL('../../../../', import.meta.url))
const {tiles}=JSON.parse(readFileSync(join(root,'portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/evidence/a01-grid/tiles.json')))
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const url=pathToFileURL(join(out,'index.html')).href
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
const report={browser:browser.version(),files:{},external:[],errors:[]}
const shots=join(work,'proof')
mkdirSync(shots,{recursive:true})
try {
  const page=await browser.newPage({viewport:{width:1920,height:900},deviceScaleFactor:1,reducedMotion:'reduce'})
  await page.route(/^https?:/,r=>{report.external.push(r.request().url());return r.abort()})
  page.on('pageerror',e=>report.errors.push(e.message))
  await page.goto(url)
  await page.waitForSelector('#stage[data-ready=true]')
  await page.evaluate(()=>document.fonts.ready)
  const stage=page.locator('#stage'), canvas=page.locator('canvas').first()
  const capture=async key=>stage.screenshot({path:join(shots,key+'.png')})
  await capture('web')
  report.neutral=await canvas.evaluate(el=>[el.width,el.height,el.dataset.engine,el.dataset.drawn])
  assert.deepEqual(report.neutral,[1920,476,'webgl2','17'])
  await page.locator('#source').click()
  await page.locator('#photo img').evaluate(el=>el.decode())
  await capture('source')
  await page.locator('#scene').click()
  const raw=file=>rgb(file,1920,476,null,true)
  const jpg=raw(join(shots,'source.png'))
  const samples={archived:raw(join(root,'Atelier-Phase01/A01.png')),cycles:raw(join(out,'A01.png')),web:raw(join(shots,'web.png'))}
  report.tiles=tiles.map(t=>{
    const [x,y]=t.pixelOrigin
    const ref=rgb(join(root,'Worlds-3D/A01-Grid/Original',t.id+'.png'),320,238,t.Original.sha256,true)
    const result={id:t.id}
    for(const [name,buf] of Object.entries({...samples,source:jpg})){
      let delta=0,peak=0,different=0
      for(let row=0;row<238;row++)for(let col=0;col<320;col++) {
        const src=3*(row*320+col),dst=3*((row+y)*1920+x+col)
        let error=0
        for(let j=0;j<3;j++){
          const d=Math.abs(ref[src+j]-buf[dst+j])
          error+=d
          peak=Math.max(d,peak)
        }
        delta+=error
        if(error)different++
      }
      result[name]={different,peak,mae:delta/(320*238*3)}
    }
    return result
  })
  report.totals={}
  for(const name of ['source','archived','cycles','web']){
    const stats=report.tiles.map(t=>t[name])
    report.totals[name]={
      different:stats.reduce((n,item)=>n+item.different,0),
      peak:Math.max(...stats.map(item=>item.peak)),
      mae:stats.reduce((n,item)=>n+item.mae,0)/stats.length
    }
  }
  console.log('native RGB',report.totals)
  report.offsets=await page.evaluate(()=>{
    const gl=canvas.getContext('webgl2')
    const buffer=new Uint8Array(1920*476*4)
    const probes=[[300,402],[833,239],[968,304],[1656,170],[1745,48]]
    const samples=[]
    for(let v=-2;v<=2;v++)for(let u=-4;u<=4;u++){
      x=u/4;y=v/2
      redraw()
      gl.readPixels(0,0,1920,476,gl.RGBA,gl.UNSIGNED_BYTE,buffer)
      let holes=0,thin=0,min=255,first=null
      for(let j=3;j<buffer.length;j+=4){
        const a=buffer[j]
        if(a===0)holes++
        if(a<255)thin++
        if(a<min){min=a;first=[(j>>2)%1920,475-Math.floor(j/7680)]}
      }
      samples.push({x,y,holes,thin,min,first,colors:probes.map(([u,v])=>Array.from(buffer.slice(((475-v)*1920+u)*4,((475-v)*1920+u)*4+3)))})
    }
    reset()
    return samples
  })
  console.log('worst alpha',report.offsets.reduce((worst,v)=>v.min<worst.min?v:worst))
  for(const [u,v,label] of [[-1,-.72,'west'],[1,.72,'east'],[-1,1,'nw'],[1,-1,'se']]){
    await page.evaluate(([u,v])=>{x=u;y=v;redraw()},[u,v])
    await capture(label)
  }
  report.motion={}
  for(const [name,file] of [['west','West'],['east','East']]){
    const a=raw(join(shots,name+'.png')),b=raw(join(out,file+'.png'))
    let changed=0,delta=0
    for(let i=0;i<a.length;i++){
      if(a[i]!==samples.web[i])changed++
      delta+=Math.abs(a[i]-b[i])
    }
    report.motion[name]={changedChannels:changed,maeToCycles:delta/a.length}
    assert(changed>a.length*.25)
  }
  for(const f of ['A01.blend','relief.js','Original.jpg','A01.png','East.png','West.png','index.html','controls.js','relief-view.js','cutout.css']){
    report.files[f]=sha(join(out,f))
  }
  writeFileSync(join(shots,'audit.json'),JSON.stringify(report,null,2))
  assert.deepEqual(report.errors,[])
  assert.deepEqual(report.external,[])
  assert.equal(report.totals.cycles.different,0)
  assert.equal(report.totals.web.different,0)
  assert(report.offsets.every(o=>o.min===255))
} finally {await browser.close()}
