// Compare luminance structure on the twelve A01 studies without mistaking
// higher overall contrast (or noisy high frequencies) for faithful detail.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {rgb} from './pigment.mjs'
import assert from 'node:assert/strict'

const [archive,oldPath,newPath,out,mode]=process.argv.slice(2)
if(mode!==undefined)assert.equal(mode,'--web')
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const web=mode==='--web',W=web?1440:3840,H=web?357:952
const tw=W/6,th=H/2,rowsMax=Math.ceil(th)
const scale=W/1920,radius=web?2:4,steps=web?[1,2,5]:[1,4,12]
const tiles=JSON.parse(readFileSync(join(archive,'tiles.json'))).tiles
assert.equal(tiles.length,12)
// Keep each captured pixel untouched. Integrate its footprint on the painted
// study so that shrinking the source does not create new single-pixel edges.
// At 1440 x 357 the boundary runs through the centre of a row of pixels.
const ref=new Float32Array(W*H*3)
for(const [i,{id,Enhanced:e}] of tiles.entries()){
  const tile=rgb(join(archive,'Enhanced',id+'.png'),e.width,e.height,e.sha256)
  const left=i%6*tw,top=Math.floor(i/6)*th
  const sx=e.width/tw,sy=e.height/th,area=sx*sy
  for(let y=Math.floor(top);y<top+th;y++){
    const t=Math.max(0,(y-top)*sy),b=Math.min(e.height,(y+1-top)*sy)
    for(let x=0;x<tw;x++){
      const l=x*sx,r=Math.min(e.width,(x+1)*sx)
      const base=3*(y*W+left+x)
      for(let j=Math.floor(t);j<b;j++){
        const weight=(Math.min(j+1,b)-Math.max(j,t))/area
        for(let k=Math.floor(l);k<r;k++){
          const f=weight*(Math.min(k+1,r)-Math.max(k,l)),src=3*(j*e.width+k)
          ref[base]+=tile[src]*f
          ref[base+1]+=tile[src+1]*f
          ref[base+2]+=tile[src+2]*f
        }
      }
    }
  }
}
function load(path){
  const meta=readFileSync(path)
  assert.equal(meta.readUInt32BE(20),H)
  return rgb(path,W,H)
}
const images=[ref,load(oldPath),load(newPath)]
const sources=images.map(data=>{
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
  ['12 leaves',1760,285,1850,355],['08 curl',412,300,507,367],
  ['08 leaf',438,262,508,312],['08 slope',520,267,635,308],
  ['08 track',505,392,626,471],['08 ribs',438,372,493,412],
  ['11 outcrop',1317,370,1354,402],['11 tower',1328,339,1346,373],
  ['11 pools',1336,393,1401,456],['11 slate',1447,297,1477,326],
  ['11 foundation',1390,346,1482,391]
]
const round=n=>+n.toFixed(4)
function measure([name,l,t,r,b]){
  // Equal weight per region. Distinguish local contrast from correspondence:
  // the reference and the candidate must change at the same pixel, with
  // the same polarity, for normalised gradient correlation to rise.
  const [x0,y0,x1,y1]=[l,t,r,b].map(n=>Math.round(n*scale))
  const scales=steps.map(step=>{
    const ss=[0,0,0],cross=[0,0,0]
    let n=0
    for(let y=y0;y<y1-step;y++)for(let x=x0;x<x1-step;x++){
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
const means=steps.map((step,j)=>({
  step,match:[0,1].map(k=>round(rows.reduce((a,row)=>a+row.scales[j].match[k],0)/rows.length)),
  contrastError:[1,2].map(k=>round(rows.reduce((a,row)=>{
    const rms=row.scales[j].rms
    return a+Math.abs(Math.log2((rms[k]+.25)/(rms[0]+.25)))
  },0)/rows.length))
}))

// Oriented contour matching on the *whole* twelve tiles. Each reference edge
// can be used once. A candidate gets no credit for noisy extra detail.
function edges(lum,left,top,height){
  const lines=[]
  const response=new Float32Array(tw*height)
  const normal=new Float32Array(tw*height)
  const k=(x,y)=>tw*y+x
  for(let y=1;y<height-1;y++)for(let x=1;x<tw-1;x++){
    const i=(top+y)*W+left+x
    const u=(lum[i+1-W]+2*lum[i+1]+lum[i+1+W]-lum[i-1-W]-2*lum[i-1]-lum[i-1+W])/4
    const v=(lum[i+1+W]+2*lum[i+W]+lum[i-1+W]-lum[i+1-W]-2*lum[i-W]-lum[i-1-W])/4
    const h=k(x,y)
    response[h]=Math.hypot(u,v)
    normal[h]=Math.atan2(v,u)
  }
  for(let y=2;y<height-2;y++)for(let x=2;x<tw-2;x++){
    const i=k(x,y),mag=response[i]
    if(mag<22)continue
    const a=normal[i],dx=Math.round(Math.cos(a)),dy=Math.round(Math.sin(a))
    if(mag>response[k(x-dx,y-dy)]&&mag>=response[k(x+dx,y+dy)])lines.push({x,y,a,mag})
  }
  return lines.sort((a,b)=>b.mag-a.mag)
}
function contour(reference,candidate){
  const map=new Int32Array(tw*rowsMax)
  for(let i=0;i<reference.length;i++){
    const {x,y}=reference[i]
    map[x+y*tw]=i+1
  }
  let matches=0
  for(const {x,y,a} of candidate){
    let best=Infinity,index=-1
    for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
      const d2=dx*dx+dy*dy
      if(d2>radius*radius||x+dx<0||x+dx>=tw||y+dy<0||y+dy>=rowsMax)continue
      const i=x+dx+(y+dy)*tw
      if(!map[i])continue
      const cos=Math.cos(reference[map[i]-1].a-a)
      if(cos<Math.cos(Math.PI/6))continue
      const error=d2+.75*radius*radius*(1-cos)
      if(error<best){best=error;index=i}
    }
    if(index!==-1){map[index]=0;matches++}
  }
  const truth=reference.length,test=candidate.length
  return {truth,test,matches,precision:round(matches/Math.max(test,1)),recall:round(matches/Math.max(truth,1)),
    f1:round(2*matches/Math.max(1,truth+test))}
}
const outlines=tiles.map(({id},i)=>{
  const left=i%6*tw,top=i<6?0:rowsMax,height=i<6?rowsMax:H-rowsMax
  const [reference,baseline,candidate]=sources.map(l=>edges(l,left,top,height))
  const mae=images.slice(1).map(p=>{
    let total=0
    for(let y=top;y<top+height;y++){
      const start=3*(y*W+left)
      for(let k=start;k<start+3*tw;k++)total+=Math.abs(ref[k]-p[k])
    }
    return round(total/(tw*height*3))
  })
  return {id,mae,baseline:contour(reference,baseline),candidate:contour(reference,candidate)}
})
// Test the visible colour footprint on the final export, after any haze,
// reflection and tone mapping. These masks deliberately differ from the
// first-hit material test in relief.mjs. The thresholds apply to sRGB.
function footprint(rect,rule,predicate){
  const [left,top,right,bottom]=rect.map(x=>Math.round(x*scale))
  const compare=frame=>{
    const has=(image,i)=>predicate(image[i],image[i+1],image[i+2])
    let hit=0,missing=0,extra=0
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
      const i=3*(y*W+x),a=has(ref,i),b=has(frame,i)
      if(a&&b)hit++
      else if(a)missing++
      else if(b)extra++
    }
    assert.ok(hit+missing>0)
    return {hit,missing,extra,iou:round(hit/(hit+missing+extra))}
  }
  return {rect,rule,baseline:compare(images[1]),candidate:compare(images[2])}
}
const masks={
  roof:footprint([1404,296,1478,344],'B > R + 40, B > G + 20, B > 113',
    (r,g,b)=>b>r+40&&b>g+20&&b>113),
  pools:footprint([1336,393,1401,456],'B > R + 19, G > R + 15, B > 110',
    (r,g,b)=>b>r+19&&g>r+15&&b>110)
}
const report={outlines,masks,ref:tiles.map(t=>t.Enhanced.sha256),baseline:sha(oldPath),candidate:sha(newPath),
  unit:`1920 x 476 rectangles, ${W} x ${H} sRGB samples, area-averaged reference`,radius,
  rmsOrder:['reference','baseline','candidate'],matchOrder:['baseline','candidate'],means,rows}
writeFileSync(out,JSON.stringify(report,null,2)+'\n')
console.log(means)
for(const {name,scales} of rows)console.log(name,scales[0].rms,scales[1].match)
