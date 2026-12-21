// File-only contact sheet. A camera render and the twelve independent
// reference images are displayed side by side, never fed to the shader.
import { chromium } from 'playwright'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require=createRequire(import.meta.url)
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'))
const [folder,images,work]=process.argv.slice(2).map(x=>path.resolve(x))
const render=path.join(folder,'A01-3840.png')
const raster=PNG.sync.read(await fs.readFile(render))
assert.deepEqual([raster.width,raster.height],[3840,952])
const small=PNG.sync.read(await fs.readFile(path.join(folder,'A01.png')))
assert.deepEqual([small.width,small.height],[1920,476])
const detail=path.join(folder,'detail')
await fs.mkdir(work,{recursive:true})
await fs.mkdir(detail,{recursive:true})
const digest=async file=>createHash('sha256').update(await fs.readFile(file)).digest('hex')
const url=p=>pathToFileURL(p).href
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
try {
 const titles=['Vách đá tây','Khe sáng','Quạt đá lam','Mây và chân trời','Đá trắng và mái vòm','Tháp men xanh',
     'Bờ đá tiền cảnh','Lá đồng','Thác và hồ','Đường qua bãi cỏ','Xóm trên vách','Cổng và sân khảm']
 const cards=[]
 const records=[]
 for(let i=0;i<12;i++){
   const n=String(i+1).padStart(2,'0')
   const p=path.join(images,n+'.png')
   const x=i%6*640,y=Math.floor(i/6)*476
   let total=0,squares=0,error=0
   for(let j=y;j<y+476;j+=2)for(let k=x;k<x+640;k+=2){
     const o=4*(j*raster.width+k),s=4*(j/2*small.width+k/2)
     const luminance=.2126*raster.data[o]+.7152*raster.data[o+1]+.0722*raster.data[o+2]
     total+=luminance
     squares+=luminance*luminance
     for(let c=0;c<3;c++)error+=Math.abs(raster.data[o+c]-small.data[s+c])
   }
   const count=320*238,mean=total/count,sd=Math.sqrt(squares/count-mean*mean),mae=error/(3*count)
   assert.ok(mean>5 && mean<253 && sd>3 && mae<29,'Bad 2x render in cell '+n)
   records.push({cell:n,title:titles[i],referenceSha256:await digest(p),box:[x,y,640,476],
     mean,sd,maeAgainstNativeCycles:mae})
   cards.push(`<section><h2><b>${n}</b> ${titles[i]}</h2>
       <div><img class="source" src="${url(p)}"></div>
       <div><img style="left:-${x}px;top:-${y}px" src="${url(render)}"></div></section>`)
 }
 const html=`<!doctype html><meta charset="utf-8"><style>
 *{box-sizing:border-box}body{margin:0;padding:36px;background:#15191c;color:#eee7d9;font:22px Segoe UI,sans-serif}
 header{display:flex;justify-content:space-between;align-items:baseline;color:#b4c2cc;margin-bottom:9px}
 h1,h2{font:500 38px Georgia,serif;margin:0;color:#fff3dc}
 main{display:grid;grid-template-columns:1fr 1fr;gap:19px 30px}
 section{display:grid;grid-template-columns:640px 640px;gap:0 3px}
 h2{grid-column:span 2;font:500 23px/53px Segoe UI,sans-serif}
 b{font-variant-numeric:tabular-nums;color:#efbf74;margin-right:16px}
 div{width:640px;height:476px;overflow:hidden;position:relative}
 img{position:absolute} .source{width:100%;height:100%;object-fit:contain}
 </style>
 <header><h1>A01 · Thung lũng hoàng kim</h1>
 <span>Trái &nbsp; Ảnh tham chiếu &nbsp; &nbsp; / &nbsp; &nbsp; Phải &nbsp; Atelier · Cycles 3840 × 952 &nbsp; &nbsp; · &nbsp; &nbsp; Cảnh bỏ cờ</span></header>
 <main>${cards.join('')}</main>`
 const file=path.join(work,'sheet.html')
 await fs.writeFile(file,html)
 const pg=await browser.newPage({viewport:{width:2668,height:300},offline:true})
 await pg.goto(url(file))
 const sizes=await pg.evaluate(()=>Array.from(document.images,i=>[i.naturalWidth,i.naturalHeight]))
 assert.equal(sizes.length,24)
 for(let i=0;i<12;i++){
   assert.deepEqual(sizes[2*i+1],[3840,952])
   assert.ok(sizes[2*i][0]>1200)
 }
 const sheet=path.join(detail,'A01.png')
 await pg.screenshot({path:sheet,fullPage:true})
 await fs.writeFile(path.join(detail,'tiles.json'),JSON.stringify({renderSha256:await digest(render),
  sheetSha256:await digest(sheet),referenceUse:'Review only. Flag deliberately omitted.',records},null,2)+'\n')
 console.log('Reviewed inputs:',records.length,'pairs, native half-width panels.')
}finally{await browser.close()}
