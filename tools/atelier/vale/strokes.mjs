// Compare luminance structure on the twelve A01 studies without mistaking
// higher overall contrast (or noisy high frequencies) for faithful detail.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {rgb,resample} from './pigment.mjs'
import assert from 'node:assert/strict'

const [archive,oldPath,newPath,out]=process.argv.slice(2)
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const W=3840,H=952
const tiles=JSON.parse(readFileSync(join(archive,'tiles.json'))).tiles
assert.equal(tiles.length,12)
const ref=Buffer.alloc(W*H*3)
for(const [i,{id,Enhanced:e}] of tiles.entries()){
  const tile=rgb(join(archive,'Enhanced',id+'.png'),e.width,e.height,e.sha256)
  resample(W,ref,i%6*640,Math.floor(i/6)*476,640,476,tile,e.width,e.height)
}
function load(path){
  const meta=readFileSync(path)
  assert.equal(meta.readUInt32BE(20),H)
  return rgb(path,W,H)
}
const sources=[ref,load(oldPath),load(newPath)].map(data=>{
  const l=new Float32Array(W*H)
  for(let i=0;i<l.length;i++)l[i]=.2126*data[i*3]+.7152*data[i*3+1]+.0722*data[i*3+2]
  return l
})
const patches=[
  ['01 canvas',178,163,205,213],['02 stone',556,87,638,174],['03 face',694,48,866,185],
  ['04 cloud',1067,58,1167,158],['05 fan',1342,99,1434,184],['06 slate',1655,97,1698,119],
  ['06 jambs',1628,133,1695,173],['06 bark',1797,46,1858,62],['07 hem',234,325,278,411],
  ['08 prow',378,315,397,373],['09 falls',775,363,806,419],['09 talus',821,355,908,408],
  ['10 meadow',989,330,1111,390],['11 houses',1403,299,1470,352],['12 path',1626,363,1700,419],
  ['12 leaves',1760,285,1850,355]
]
const round=n=>+n.toFixed(4)
function measure([name,l,t,r,b]){
  // Equal weight per region. Distinguish local contrast from correspondence:
  // the reference and the candidate must change at the same pixel, with
  // the same polarity, for normalised gradient correlation to rise.
  const scales=[1,4,12].map(step=>{
    const ss=[0,0,0],cross=[0,0,0]
    let n=0
    for(let y=2*t;y<2*b-step;y++)for(let x=2*l;x<2*r-step;x++){
      const i=y*W+x
      for(const stride of [step,W*step]){
        const ref=sources[0][i+stride]-sources[0][i]
        for(let k=0;k<3;k++){
          const d=sources[k][i+stride]-sources[k][i]
          ss[k]+=d*d
          cross[k]+=d*ref
        }
        n++
      }
    }
    assert.ok(n>0&&ss[0]>0)
    return {step,rms:ss.map(s=>round(Math.sqrt(s/n))),match:[1,2].map(k=>round(cross[k]/Math.sqrt(ss[0]*ss[k]||1)))}
  })
  return {name,rect:[l,t,r,b],scales}
}
const rows=patches.map(measure)
const means=[1,4,12].map((step,j)=>({
  step,match:[0,1].map(k=>round(rows.reduce((a,row)=>a+row.scales[j].match[k],0)/rows.length)),
  contrastError:[1,2].map(k=>round(rows.reduce((a,row)=>{
    const rms=row.scales[j].rms
    return a+Math.abs(Math.log2((rms[k]+.25)/(rms[0]+.25)))
  },0)/rows.length))
}))

// Oriented contour matching on the *whole* twelve tiles. Each reference edge
// can be used once. A candidate gets no credit for noisy extra detail.
function edges(lum,left,top){
  const lines=[]
  const response=new Float32Array(640*476)
  const normal=new Float32Array(640*476)
  const k=(x,y)=>640*y+x
  for(let y=1;y<475;y++)for(let x=1;x<639;x++){
    const i=(top+y)*W+left+x
    const u=(lum[i+1-W]+2*lum[i+1]+lum[i+1+W]-lum[i-1-W]-2*lum[i-1]-lum[i-1+W])/4
    const v=(lum[i+1+W]+2*lum[i+W]+lum[i-1+W]-lum[i+1-W]-2*lum[i-W]-lum[i-1-W])/4
    const h=k(x,y)
    response[h]=Math.hypot(u,v)
    normal[h]=Math.atan2(v,u)
  }
  for(let y=2;y<474;y++)for(let x=2;x<638;x++){
    const i=k(x,y),mag=response[i]
    if(mag<22)continue
    const a=normal[i],dx=Math.round(Math.cos(a)),dy=Math.round(Math.sin(a))
    if(mag>response[k(x-dx,y-dy)]&&mag>=response[k(x+dx,y+dy)])lines.push({x,y,a,mag})
  }
  return lines.sort((a,b)=>b.mag-a.mag)
}
function contour(reference,candidate){
  const map=new Int32Array(640*476)
  for(let i=0;i<reference.length;i++){
    const {x,y}=reference[i]
    map[x+y*640]=i+1
  }
  let matches=0
  for(const {x,y,a} of candidate){
    let best=Infinity,index=-1
    for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
      const d2=dx*dx+dy*dy
      if(d2>16||x+dx<0||x+dx>=640||y+dy<0||y+dy>=476)continue
      const i=x+dx+(y+dy)*640
      if(!map[i])continue
      const cos=Math.cos(reference[map[i]-1].a-a)
      if(cos<Math.cos(Math.PI/6))continue
      const error=d2+12*(1-cos)
      if(error<best){best=error;index=i}
    }
    if(index!==-1){map[index]=0;matches++}
  }
  const truth=reference.length,test=candidate.length
  return {truth,test,matches,precision:round(matches/Math.max(test,1)),recall:round(matches/Math.max(truth,1)),
    f1:round(2*matches/Math.max(1,truth+test))}
}
const outlines=tiles.map(({id},i)=>{
  const [reference,baseline,candidate]=sources.map(l=>edges(l,i%6*640,Math.floor(i/6)*476))
  return {id,baseline:contour(reference,baseline),candidate:contour(reference,candidate)}
})
const report={outlines,ref:tiles.map(t=>t.Enhanced.sha256),baseline:sha(oldPath),candidate:sha(newPath),
  unit:'1920 x 476 rectangles; 3840 x 952 sRGB luminance samples',
  rmsOrder:['reference','baseline','candidate'],matchOrder:['baseline','candidate'],means,rows}
writeFileSync(out,JSON.stringify(report,null,2)+'\n')
console.log(means)
for(const {name,scales} of rows)console.log(name,scales[0].rms,scales[1].match)
