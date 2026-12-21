// Offline comparison. Only the Mira edition bakes source pigments to mesh vertices.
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
const root=path.resolve(process.argv[2])
const browserReport=path.resolve(process.argv[3])
const file=name=>path.join(root,name)
const url=name=>pathToFileURL(file(name)).href
const sha=async name=>createHash('sha256').update(await fs.readFile(file(name))).digest('hex')
const load=async (name,width)=>{
  const png=PNG.sync.read(await fs.readFile(file(name)))
  assert.deepEqual([png.width,png.height],[width,2*width])
  return png
}
const native=await load('A02.png',600)
const offset=await load('A02-offset.png',600)

const reference='offline/A02.jpg'
assert.equal(await sha(reference),'f4ddf31e4df79b8d0853bf0d95ddc823323b135fe9abae1dbe9d56718fcdb327')
const verification=JSON.parse(await fs.readFile(file('verified.json')))
const mira=Boolean(verification.miraRevision)
const review=JSON.parse(await fs.readFile(browserReport))
const survey=JSON.parse(await fs.readFile(file('survey.json'))).rows[0]
assert.equal(verification.editionSha256,await sha('A02.blend'))
assert.equal(verification.meshSha256,await sha('A02.mesh'))
assert.equal(verification.meshSha256,review.hash)
assert.equal(verification.meshSha256,survey.geometryHash)
assert.equal(verification.triangles,review.totalTriangles)
assert.equal(survey.objects.reduce((n,o)=>n+o.collapsed,0),0)
assert.deepEqual(review.issues,[])
assert.deepEqual(review.external,[])
// Measure the actual horizontal shift of textured patches at three depths.
// Toe-in puts the crossover near 16 m. The traveller is about 22 m away.
function disparity([name,x,y,w,h]){
  const scores=[]
  for(let d=-55;d<=45;d++){
    let error=0
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
      const a=(j*600+i)*4
      for(let k=0;k<3;k++)error+=Math.abs(native.data[a+k]-offset.data[a+d*4+k])
    }
    scores.push({dx:d,mae:error/(3*w*h)})
  }
  const zero=scores.find(v=>v.dx===0)
  return {name,x,y,w,h,...scores.sort((a,b)=>a.mae-b.mae)[0],unshifted:zero.mae}
}
const shifts=[['sill',83,1071,111,64],['traveller',343,848,40,82],['spire',287,152,104,134]].map(disparity)
console.log(shifts)
assert.ok(shifts[0].dx < -10 && Math.abs(shifts[1].dx-8)<=3 && shifts[2].dx>shifts[1].dx+6,'Check offset camera')
const large=await load('A02-2400.png',1200)
const cards=[],records=[]
const titles=['Đá đỏ','Cửa trời','Vòm phía đông','Mạch nứt','Lõi ngọc','Vách phải',
  'Đá chân vách','Chân tinh thể và áo đỏ','Muối kết tinh','Đá phiến','Đường cát','Bóng cửa hang']
for(let i=0;i<12;i++){
  const x=i%3*200,y=Math.floor(i/3)*300
  let error=0,sum=0,sum2=0
  for(let j=y;j<y+300;j++)for(let k=x;k<x+200;k++){
    const o=4*(2*j*1200+2*k),s=4*(j*600+k)
    const v=.2126*large.data[o]+.7152*large.data[o+1]+.0722*large.data[o+2]
    sum+=v
    sum2+=v*v
    for(let c=0;c<3;c++)error+=Math.abs(large.data[o+c]-native.data[s+c])
  }
  const mean=sum/60000,sd=Math.sqrt(sum2/60000-mean*mean),mae=error/180000
  assert.ok(sd>3 && mean>5 && mean<253 && mae<29,titles[i])
  records.push({title:titles[i],nativeBox:[x,y,200,300],mean,sd,maeAgainstNativeCycles:mae})
  cards.push('<section><h2>'+String(i+1).padStart(2,'0')+'　'+titles[i]+'</h2>'+
    [reference,'A02-2400.png'].map(n=>'<div><img src="'+url(n)+'" style="left:-'+2*x+'px;top:-'+2*y+'px"></div>').join('')+'</section>')
}
await fs.mkdir(file('detail'),{recursive:true})
const html='<!doctype html><meta charset="utf-8"><style>'+
  '*{box-sizing:border-box}body{margin:0;padding:32px;background:#191816;color:#efe6d3;font:21px Segoe UI,sans-serif}'+
  'header{display:flex;justify-content:space-between;align-items:baseline}h1,h2{font:normal 36px Georgia,serif;margin:0}'+
  'main{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 30px}section{display:grid;grid-template-columns:400px 400px;gap:0 6px}'+
  'h2{grid-column:1/-1;font:22px/52px Segoe UI,sans-serif;color:#efc488}div{position:relative;overflow:hidden;width:400px;height:600px}'+
  'img{position:absolute;width:1200px;height:2400px}</style><header><h1>A02 · Hang tinh thể</h1>'+
  '<span>Mỗi cặp　　Trái　Ảnh gốc phóng 2×　　 Phải　'+(mira?'Mira-Scene + Blender':'Atelier')+' · Cycles 1200 × 2400</span></header><main>'+cards.join('')+'</main>'
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
try{
  const pg=await browser.newPage({viewport:{width:2542,height:640},offline:true})
  await fs.writeFile(file('detail/compare.html'),html.replaceAll(url(reference),'../'+reference).replaceAll(url('A02-2400.png'),'../A02-2400.png'))
  await pg.goto(url('detail/compare.html'))
  const sizes=await pg.evaluate(()=>Array.from(document.images,i=>i.naturalWidth))
  assert.deepEqual(sizes,Array.from({length:24},(_,i)=>i%2?1200:600))
  await pg.screenshot({path:file('detail/A02.png'),fullPage:true})
}finally{await browser.close()}
const hashes={}
for(const name of ['A02.blend','A02.mesh','A02.mesh.json','A02.png','A02-offset.png','A02-2400.png',
    'detail/A02.png','index.html','offline/A02.js','offline/viewer.js',reference])hashes[name]=await sha(name)
await fs.writeFile(file('delivery.json'),JSON.stringify({hashes,shifts,records,referenceUse:mira?'Baked vertex pigment and side by side comparison':'Side by side only'},null,2)+'\n')
