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
const report={ref:tiles.map(t=>t.Enhanced.sha256),baseline:sha(oldPath),candidate:sha(newPath),
  unit:'1920 x 476 rectangles; 3840 x 952 sRGB luminance samples',
  rmsOrder:['reference','baseline','candidate'],matchOrder:['baseline','candidate'],means,rows}
writeFileSync(out,JSON.stringify(report,null,2)+'\n')
console.log(means)
for(const {name,scales} of rows)console.log(name,scales[0].rms,scales[1].match)
