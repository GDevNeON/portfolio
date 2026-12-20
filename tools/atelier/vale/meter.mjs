// Compare the same camera before/after. Exclude the browser toolbar and letterbox.
// Usage: node meter.mjs <old scenes> <new scenes> <old browser> <new browser> <output.json> [A01 ...]
import {createRequire} from 'node:module'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import path from 'node:path'
const require=createRequire(import.meta.url)
// The PNG decoder shipped with the project's pinned Playwright dependency.
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'))
const [before,after,oldWeb,newWeb,out,...only]=process.argv.slice(2)
const json=async p=>JSON.parse(await readFile(p,'utf8'))
const hash=b=>createHash('sha256').update(b).digest('hex')
const records=await json(path.join(before,'index.json'))
const rows=[]
async function model(root,id,expected){
  const glb=await readFile(path.join(root,id,id+'.glb'))
  assert.equal(hash(glb),expected)
  const n=glb.readUInt32LE(12)
  const doc=JSON.parse(glb.toString('utf8',20,20+n))
  const payload=glb.subarray(n+28)
  assert.equal(payload.length,doc.buffers[0].byteLength)
  return {doc,payload}
}
async function compare(id,prior,updated){
  const a=await model(before,id,prior),b=await model(after,id,updated)
  for(const field of ['nodes','meshes','images','textures','accessors','bufferViews'])
    assert.deepEqual(a.doc[field],b.doc[field])
  for(const field of ['views','fov','aspect','sun','near','far','triangles'])
    assert.deepEqual(a.doc.extras[field],b.doc.extras[field])
  assert.ok(a.payload.equals(b.payload))
  assert.equal(a.doc.materials.length,b.doc.materials.length)
  const surfaces={}
  for(const [i,m] of b.doc.materials.entries()){
    const old=a.doc.materials[i]
    assert.equal(m.name,old.name)
    for(const k of ['baseColorFactor','baseColorTexture','metallicRoughnessTexture'])
      assert.deepEqual(old.pbrMetallicRoughness[k],m.pbrMetallicRoughness[k])
    assert.deepEqual(old.normalTexture,m.normalTexture)
    const {roughnessFactor:roughness,metallicFactor:metallic}=m.pbrMetallicRoughness
    surfaces[m.name]={roughness,metallic,...m.extras}
  }
  function lights({extras:e}){
    return {sun:e.energy,exposure:e.exposure,ambient:e.skylight,haze:e.haze,bloom:e.bloom}
  }
  return {payload:hash(a.payload),bytes:a.payload.length,surfaces,before:lights(a.doc),after:lights(b.doc)}
}
async function measure(root,id,browser,expected){
  const png=await readFile(path.join(root,browser?id+'.png':id+'/'+id+'.png'))
  const {width,height,data}=PNG.sync.read(png)
  let x=0,y=0,w=width,h=height
  if(browser){
    const row=await json(path.join(root,id+'.json'))
    assert.equal(row.hash,expected)
    assert.equal(width,1366);assert.equal(height,768)
    x=Math.ceil((width-row.frame[0])/2)
    y=Math.ceil((693-row.frame[1])/2)
    w=Math.floor(row.frame[0]);h=Math.floor(row.frame[1])
    assert.ok(x>=0&&y>=0&&w>0&&h>0&&w+x<=width&&h+y<=693)
  }
  const hgram=new Uint32Array(256)
  let sum=0,light=0,white=0,black=0,clip=0
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
    const k=4*(width*j+i)
    const r=data[k],g=data[k+1],b=data[k+2]
    const code=Math.round(.2126*r+.7152*g+.0722*b)
    hgram[code]++
    sum+=code
    if(code>=210)light++
    if(code>=235)white++
    if(code<=8)black++
    if(Math.max(r,g,b)===255)clip++
  }
  const n=w*h
  function percentile(p){
    let count=0
    for(let k=0;k<256;k++){count+=hgram[k];if(count>=n*p)return k}
  }
  const pct=a=>Number((100*a/n).toFixed(4))
  return {hash:hash(png),frame:[x,y,w,h],p05:percentile(.05),median:percentile(.5),
    mean:Number((sum/n).toFixed(2)),p95:percentile(.95),p99:percentile(.99),
    above209:pct(light),above234:pct(white),below9:pct(black),any255:pct(clip)}
}
for(const {id,hash:prior,width,height,png} of records){
  if(only.length&&!only.includes(id))continue
  const data=await json(path.join(after,id,'geometry.json'))
  const row={id,source:prior,updated:data.hash,model:await compare(id,prior,data.hash)}
  for(const browser of [false,true]){
    if(browser&&newWeb==='-')continue
    const from=await measure(browser?oldWeb:before,id,browser,prior)
    const to=await measure(browser?newWeb:after,id,browser,data.hash)
    if(!browser){assert.equal(from.hash,png);assert.deepEqual(from.frame,[0,0,width,height])}
    assert.deepEqual(from.frame,to.frame)
    const label=browser?'webgl':'cycles'
    row[label]={from,to}
    console.log(id,label,...[from,to].map(m=>[m.p05,m.median,m.p95,m.p99,m.above209,m.below9].join('/')))
  }
  rows.push(row)
}
assert.equal(rows.length,only.length||9)
const summary={}
for(const key of ['cycles','webgl']){
  if(!rows[0][key])continue
  summary[key]={}
  for(const field of ['mean','above209','above234','below9','any255']){
    summary[key][field]=['from','to'].map(side=>Number((rows.reduce((s,r)=>s+r[key][side][field],0)/rows.length).toFixed(4)))
  }
}
await writeFile(out,JSON.stringify({
  method:'Rec.709 weights on 8-bit sRGB codes, rounded per pixel. Pixel fractions in percent. Summary gives equal weight to each scene. Browser viewport 1366 x 768, main area 1366 x 693. These measures do not judge glare or material quality.',
  summary,rows
},null,2)+'\n')
console.log(summary)
