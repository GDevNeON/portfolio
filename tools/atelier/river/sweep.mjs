// Independent check of manual motion, using GLB positions and the exact minimum
// between each accepted finite path segment and nearby double-sided triangles.
import * as T from 'three'
import path from 'node:path'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {navigation} from './motion.js'
import {loadGeometry} from './read.mjs'

const dir=process.argv[2],scene=new T.Scene()
const id=process.argv[3]
const data=await loadGeometry(path.join(dir,(id||'River')+'.glb'),scene)
if(id)assert.equal(id,data.id)
const v=(...a)=>new T.Vector3(...a)
const level=data.water?scene.children.find(m=>m.name.startsWith('River ')).geometry.boundingBox.min.y:-Infinity
const nav=navigation(scene.children.filter(o=>!o.name.startsWith('River ')),id?{floor:level,limit:390}:undefined)
const half=data.near*Math.tan(data.fov*Math.PI/360)
const radius=id?Math.max(data.near*2,Math.hypot(half,half*data.aspect,data.near)+.025):.42,rows=[]
function test(label,from,to,expect){
  const a=v(...from),b=v(...to),p=nav.constrain(a,b,radius)
  assert.ok(p.distanceTo(a)>1e-3,label)
  const length=a.distanceTo(p),truncated=p.distanceTo(b)>.001
  if(expect!==undefined)assert.equal(truncated,expect,label)
  const box=new T.Box3().setFromPoints([a,p]).expandByScalar(radius+.01)
  rows.push({label,from,to,accepted:p.toArray(),truncated,length,box,
    ray:new T.Ray(a,p.clone().sub(a).normalize()),end:p,min:Infinity,tests:0})
}
if(id){
  const {eye,target}=data.views[0]
  const origin=v(...eye),f=v(...target).sub(origin)
  const length=f.length()
  const toward=(label,dir,len=length)=>test(label,eye,dir.normalize().multiplyScalar(len).add(origin).toArray())
  toward('Forward',f.clone(),length*1.6)
  toward('Reverse',f.clone().negate(),length*.39)
  if(id==='A01'&&data.sail){
    test('Mainmast',eye,v(...data.sail).lerp(origin,-.09).toArray(),true)
    test('Court',eye,v(56.4,14,6.7).toArray(),true)
    test('Bridge pier',eye,v(53.5,1,-98).toArray(),true)
  }
  if(id==='A07'){
    // The original centre line crosses open sky. Aim through the main hull.
    test('Main gondola',eye,v(-32,78,-97).lerp(origin,-.07).toArray(),true)
  }
  toward('Up',v(0,1,0))
  toward('Down',v(0,-1,0),length*2)
  for(const sign of [-1,1]){
    toward('Truck '+sign,v(sign,0,0),length*.7)
    toward('Diagonal '+sign,v(sign,-.42,-1))
    toward('Climb '+sign,v(sign,.64,-1))
  }
}else{
test('Fast dive',[0,2,0],[0,-12,0],true)
test('Through turret',[-3,4,-13],[-22,4,-13],true)
test('Into soffit',[0,2,0],[0,22,0],true)
test('Upstream',[0,2,10],[0,2,-8],false)
test('Downstream',[0,2,-8],[0,2,10],false)
test('Crossing downstream pier',[0,2,2],[19,2,2],true)
for(const row of data.views){
  for(const k of [-1,1]){
    const end=v(...row.eye).add(v(k*11,-.72,k*5))
    test(row.n+(k>0?' right':' left'),row.eye,end.toArray())
  }
}
}
const tri=new T.Triangle(),box=new T.Box3(),mat=new T.Matrix4(),m=new T.Matrix4()
const tmp=v(),near=v(),far=v()
function distance({ray,end,length}){
  if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,tmp)&&tmp.distanceTo(ray.origin)<=length)return 0
  let d=Math.min(...[ray.origin,end].map(p=>tri.closestPointToPoint(p,tmp).distanceTo(p)))
  // When the infinite ray's nearest point lies beyond the allowed length,
  // the end cap is closer than every point on that edge inside the segment.
  for(const [p,q] of [[tri.a,tri.b],[tri.b,tri.c],[tri.c,tri.a]]){
    ray.distanceSqToSegment(p,q,near,far)
    if(near.distanceTo(ray.origin)<=length)d=Math.min(d,near.distanceTo(far))
  }
  return d
}
let tris=0
for(const obj of scene.children){
  const g=obj.geometry,p=g.attributes.position,ix=g.index,total=ix?.count??p.count
  const point=(i,x)=>x.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(mat)
  for(let i=0;i<(obj.count??1);i++){
    if(obj.isInstancedMesh){obj.getMatrixAt(i,m);mat.multiplyMatrices(obj.matrixWorld,m)}
    else mat.copy(obj.matrixWorld)
    for(let k=0;k<total;k+=3){
      point(k,tri.a);point(k+1,tri.b);point(k+2,tri.c)
      tris++
      box.min.copy(tri.a).min(tri.b).min(tri.c)
      box.max.copy(tri.a).max(tri.b).max(tri.c)
      for(const row of rows)if(box.intersectsBox(row.box)){
        row.tests++
        row.min=Math.min(row.min,distance(row))
      }
    }
  }
}
assert.equal(tris,data.triangles)
const failures=rows.filter(row=>!(row.min>=radius-1e-5))
const result={digest:data.hash,radius,tris,stopped:rows.filter(r=>r.truncated).length,
  failures:failures.length,limit:'Only these attempted translations. Null min means no triangle box within broad phase.',
  paths:rows.map(({label,from,to,accepted,truncated,length,min,tests})=>({label,from,to,accepted,truncated,length,min,tests}))}
await writeFile(path.join(dir,'sweep.json'),JSON.stringify(result,null,2)+'\n')
console.log(rows.length,'sweeps',result.stopped,'truncated',result.failures,'violations')
assert.deepEqual(failures.map(f=>f.label),[])
