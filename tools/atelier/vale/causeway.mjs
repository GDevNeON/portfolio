// Inspect the actual baked GLB. Cast down at the centres of paving stones
// on both sides of the curved approach, including 1.9 m of head clearance.
import * as T from 'three'
import {loadGeometry} from '../river/read.mjs'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

const [file,output]=process.argv.slice(2)
const scene=new T.Scene()
const data=await loadGeometry(file,scene)
assert.equal(data.id,'A01')
scene.updateMatrixWorld()
const boxes=new T.Box3(),m=new T.Matrix4()
const near=new T.Box3(new T.Vector3(38,11,8),new T.Vector3(54,21,28))
const solids=[]
for(const source of scene.children){
  if(/^(Cloud|Foam|Glow|River|Grass|Leaves) /.test(source.name))continue
  const g=source.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  for(let i=0;i<(source.count??1);i++){
    if(source.isInstancedMesh)source.getMatrixAt(i,m)
    else m.copy(source.matrixWorld)
    boxes.copy(g.boundingBox).applyMatrix4(m)
    if(!near.intersectsBox(boxes))continue
    const mesh=new T.Mesh(g,source.material)
    mesh.material.side=T.DoubleSide
    mesh.name=source.name+' #'+i
    mesh.matrixWorld.copy(m)
    solids.push(mesh)
  }
}
const axis=new T.Matrix4().makeTranslation(57.15,.43,6.7)
  .multiply(new T.Matrix4().makeRotationY(-1.035))
const probe=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,2.31)
const failures=[]
let samples=0,maxDeviation=0
for(let j=0;j<36;j++){
  const a=j*.037
  for(const side of [-.93,-.31,.31,.93]){
    const world=new T.Vector3(9.46*(1-Math.cos(a))+side*Math.cos(a),
      16.74-.128*j,10.67+(9.46-side)*Math.sin(a)).applyMatrix4(axis)
    probe.ray.origin.copy(world).y+=1.9
    const hit=probe.intersectObjects(solids,false)[0]
    const deviation=hit?hit.point.y-world.y:Infinity
    samples++
    if(Math.abs(deviation)>.085||!hit?.object.name.startsWith('Limestone ')){
      failures.push({j,side,world:world.toArray(),obstacle:hit?.object.name,deviation})
    }
    maxDeviation=Math.max(Math.abs(deviation),maxDeviation)
  }
}
const report={digest:data.hash,samples,maxDeviation,failures,
  scope:'Vertical rays through the central 1.86 m of 36 rows. Excludes plants, atmosphere and water.'}
await writeFile(output,JSON.stringify(report,null,2)+'\n')
console.log(samples,failures.length,maxDeviation,failures.slice(0,3))
assert.equal(failures.length,0)
