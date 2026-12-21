// Eastern gorge, A01 tile 11. Use a single pixel footprint and a frozen
// region across renderers, including the control without local spray.
// Example: node mist-test.mjs GRID OLD_WEB OLD_CYCLES NEW_WEB NEW_CYCLES OUT
import {readFileSync,writeFileSync} from 'node:fs'
import {rgb} from './pigment.mjs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [grid,oldWeb,oldCycles,newWeb,newCycles,out]=process.argv.slice(2)
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const tile=JSON.parse(readFileSync(join(grid,'tiles.json'))).tiles[10]
assert.equal(tile.id,'11')
assert.deepEqual(tile.pixelOrigin,[1280,238])
const u=.75,lum=([r,g,b])=>.2126*r+.7152*g+.0722*b

// Area-average opaque sRGB PNGs. Keep the fractional half-row at y=178.5.
function pixels(file,w,h,regional=false,hash){
  const p=rgb(file,w,h,hash,true)
  const sx=w/(regional?320:1920),sy=h/(regional?238:476)
  function pixel(x,y){
    const X=x/u-(regional?1280:0),Y=y/u-(regional?238:0)
    const l=X*sx,r=Math.min(w,(X+1/u)*sx),t=Y*sy,b=Math.min(h,(Y+1/u)*sy)
    const c=[0,0,0]
    for(let k=Math.floor(t);k<b;k++)for(let j=Math.floor(l);j<r;j++){
      const weight=(Math.min(r,j+1)-Math.max(j,l))*(Math.min(b,k+1)-Math.max(k,t))
      for(let a=0;a<3;a++)c[a]+=p[(j+w*k)*3+a]*weight/((r-l)*(b-t))
    }
    return c
  }
  const values=[]
  for(let y=284;y<=354;y++)for(let x=1013;x<=1161;x++){
    if(y<321-.313*(x-1041)+.0033*(x-1041)**2-.0015*(x-1075)**2)continue
    const c=pixel(x,y)
    const dx=(lum(pixel(x+2,y))-lum(pixel(x-2,y)))/2
    const dy=(lum(pixel(x,y+2))-lum(pixel(x,y-2)))/2
    values.push({c,dx,dy,m:Math.hypot(dx,dy),light:lum(c)>207})
  }
  assert.equal(values.length,5625)
  return values
}
function reference(name){
  const {width,height,sha256}=tile[name]
  return pixels(join(grid,name,'11.png'),width,height,true,sha256)
}
const mark=reference('Enhanced'),photo=reference('Original')
const mean=(a,f)=>a.reduce((n,t,i)=>n+f(t,i),0)/a.length
function num(x){
  assert.ok(Number.isFinite(x))
  return +x.toFixed(4)
}
function compare(a,b){
  const mae=mean(a,({c},i)=>mean(c,(u,j)=>Math.abs(u-b[i].c[j])))
  const edge=mean(a,({m,dx,dy},i)=>(2*(dx*b[i].dx+dy*b[i].dy)+23)/(m*m+b[i].m*b[i].m+23))
  const hit=mean(a,({light},i)=>+(light&&b[i].light)),union=mean(a,({light},i)=>+(light||b[i].light))
  return {error:num(mae),edge:num(edge),iou:num(hit/union)}
}
const stats=a=>({meanGradient:num(mean(a,s=>s.m)),bright:num(mean(a,s=>+s.light))})
const rows=[]
for(const [version,web,cycles] of [['baseline',oldWeb,oldCycles],['candidate',newWeb,newCycles]]){
  for(const [renderer,file,w,h] of [['WebGL',web,1440,357],['Cycles',cycles,3840,952]]){
    const a=pixels(file,w,h)
    rows.push({version,renderer,sha256:sha(file),generated:compare(a,mark),original:compare(a,photo),...stats(a)})
  }
}
console.table(rows.map(({version,renderer,generated:g,original:o,meanGradient,bright})=>
  ({version,renderer,mae:g.error,raw:o.error,edge:g.edge,rawEdge:o.edge,iou:g.iou,rawIoU:o.iou,meanGradient,bright})))
writeFileSync(out,JSON.stringify({
  method:'Fixed gorge region on 1440x357. Area averages from each image, sRGB MAE, directional gradient agreement at 2 px and intersection over union above luma 207.',
  points:mark.length,generated:stats(mark),original:stats(photo),rows
},null,2)+'\n')
