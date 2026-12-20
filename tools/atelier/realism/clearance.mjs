// Conservative clearance certificate for a static, double-sided triangle soup.
// A Catmull-Rom span is cubic, hence the convex hull of its Bernstein controls
// bounds it, even if the closest approach falls between two inspected frames.
import * as T from 'three'
import {scene,terrain,flush,v} from './site.js'
import {plants} from './ecology.js'
import {village} from './masonry.js'
import {track} from './path.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const glb=process.argv[3]?await (await import('../river/read.mjs')).loadGeometry(process.argv[3],scene):null
const grid=glb?.grid??terrain()
const lots=glb?.lots??village()
const foliage=glb?.foliage??plants(lots)
if(!glb)flush()
scene.updateMatrixWorld(true)
const pieces=track.points.length-1
const count=pieces*80
const radius=1.30, bucket=new Map(),step=2,world=new T.Box3()
const cell=x=>Math.floor(x/step)
function cells(lo,hi,visit){
  for(let x=cell(lo.x);x<=cell(hi.x);x++)
    for(let y=cell(lo.y);y<=cell(hi.y);y++)
      for(let z=cell(lo.z);z<=cell(hi.z);z++)visit(x*1e6+y*1000+z)
}
let maxPad=0,minWater=Infinity
for(let i=0;i<count;i++){
  const p=t=>track.getPoint((i+t)/count)
  const a=p(0),b=p(1),c=p(1/3),d=p(2/3),mid=p(.5)
  // Solve 27 c = 8a + 12u + 6w + b and 27 d = a + 6u + 12w + 8b.
  const h=c.multiplyScalar(27).addScaledVector(a,-8).sub(b)
  const j=d.multiplyScalar(27).sub(a).addScaledVector(b,-8)
  const u=h.clone().multiplyScalar(2).sub(j).divideScalar(18)
  const w=j.clone().multiplyScalar(2).sub(h).divideScalar(18)
  const pad=Math.max(...[a,b,u,w].map(x=>x.distanceTo(mid)))+.00001
  maxPad=Math.max(maxPad,pad)
  minWater=Math.min(minWater,mid.y-pad)
  const bbox=new T.Box3().setFromCenterAndSize(mid,v(1,1,1).multiplyScalar(2*(pad+radius)))
  world.union(bbox)
  const item={mid,pad,i}
  cells(bbox.min,bbox.max,k=>{
    if(!bucket.has(k))bucket.set(k,[])
    bucket.get(k).push(item)
  })
}
let tris=0,tests=0,objects=0,instances=0,failures=0
const events=[],near=new T.Box3(),tmp=v(),local=new T.Matrix4(),matrix=new T.Matrix4()
const a=v(),b=v(),c=v(),face=new T.Triangle(a,b,c)
const visit=k=>{
  const chunk=bucket.get(k)
  if(!chunk)return
  for(const {mid,pad,i} of chunk){
    if(near.distanceToPoint(mid)>radius+pad+2)continue
    tests++
    const lower=face.closestPointToPoint(mid,tmp).distanceTo(mid)-pad
    if(!(lower>=radius)){
      failures++
      if(events.length<8)events.push({span:i,triangle:tris,lower})
    }
  }
}
for(const obj of scene.children){
  const g=obj.geometry,p=g.attributes.position,ix=g.index,n=ix?ix.count:p.count
  objects++
  const point=(i,x)=>x.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(matrix)
  for(let k=0;k<(obj.count??1);k++){
    instances++
    if(obj.isInstancedMesh){obj.getMatrixAt(k,local);matrix.multiplyMatrices(obj.matrixWorld,local)}
    else matrix.copy(obj.matrixWorld)
    for(let i=0;i<n;i+=3){
      tris++;point(i,a);point(i+1,b);point(i+2,c)
      near.min.copy(a).min(b).min(c)
      near.max.copy(a).max(b).max(c)
      if(!near.intersectsBox(world))continue
      near.intersect(world)
      cells(near.min,near.max,visit)
    }
  }
}
const pathViolations=failures
// Positive control: the very same predicate must reject a surface through the eye.
track.getPoint(1/(2*count),a)
b.copy(a);b.x+=.4;c.copy(a);c.z+=.4
near.setFromPoints([a,b,c])
cells(near.min,near.max,visit)
const controlHits=failures-pathViolations
assert.ok(controlHits>0,'Missed injected triangle')
if(glb){assert.equal(tris,glb.triangles);minWater-=.065}
const record={geometryHash:glb?.hash,primitives:glb?.tally,radius,pieces,count,maxPad,minWater,grid,foliage,objects,instances,tris,testsIncludingControl:tests,failures:pathViolations,events:events.slice(0,pathViolations),controlHits,
  limits:'Static prototype only. Sphere around eye against rendered geometry and water, flat for baseline and bounded by 0.065 m for river GLB. Excludes sky, manual orbit, changes to camera paths, animated geometry and other scenes.'}
console.log(record)
await writeFile(process.argv[2],JSON.stringify(record,null,2)+'\n')
assert.ok(tris>500000 && minWater>radius && pathViolations===0)
