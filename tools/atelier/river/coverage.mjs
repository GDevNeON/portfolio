// Geometric upper bound only. Includes hidden/back-facing geometry. Classify
// triangles in clip space before the perspective divide. No GPU timing inferred.
import * as T from 'three'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import path from 'node:path'
import {loadGeometry} from './read.mjs'

const dir=process.argv[2],scene=new T.Scene()
const data=await loadGeometry(path.join(dir,'River.glb'),scene)
const w=1280,h=729
const camera=new T.PerspectiveCamera(data.fov,w/h,.16,690)
const mat=new T.Matrix4(),model=new T.Matrix4(),temp=new T.Matrix4()
const a=new T.Vector4(),b=new T.Vector4(),c=new T.Vector4(),world=new T.Matrix4()
function summary(){return {submitted:0,outside:0,straddleNear:0,possiblyVisible:0,underPixelArea:0,underPixelSpan:0}}
const materials={},views=[]
for(const {n,eye,target} of data.views){
  camera.position.fromArray(eye)
  camera.lookAt(...target)
  camera.updateMatrixWorld()
  const sums=summary(),groups={}
  world.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  for(const o of scene.children){
    const kind=o.name.split(' ')[0],g=o.geometry,p=g.attributes.position,ix=g.index
    const count=ix?.count??p.count
    const row=groups[kind]??=summary()
    const read=(id,out)=>{
      const i=ix?ix.getX(id):id
      out.set(p.getX(i),p.getY(i),p.getZ(i),1).applyMatrix4(mat)
      const {x,y,z,w}=out
      return (x<-w?1:0)|(x>w?2:0)|(y<-w?4:0)|(y>w?8:0)|(z<-w?16:0)|(z>w?32:0)
    }
    for(let i=0;i<(o.count??1);i++){
      if(o.isInstancedMesh){o.getMatrixAt(i,temp);model.multiplyMatrices(o.matrixWorld,temp)}
      else model.copy(o.matrixWorld)
      mat.multiplyMatrices(world,model)
      row.submitted+=count/3
      for(let k=0;k<count;k+=3){
        const A=read(k,a),B=read(k+1,b),C=read(k+2,c)
        if(A&B&C){row.outside++;continue}
        if((A|B|C)&16){row.straddleNear++;continue}
        row.possiblyVisible++
        const ux=(b.x/b.w-a.x/a.w)*w/2,uy=(b.y/b.w-a.y/a.w)*h/2
        const vx=(c.x/c.w-a.x/a.w)*w/2,vy=(c.y/c.w-a.y/a.w)*h/2
        if(Math.abs(ux*vy-uy*vx)<2)row.underPixelArea++
        if(ux*ux+uy*uy<1&&vx*vx+vy*vy<1&&(ux-vx)**2+(uy-vy)**2<1)row.underPixelSpan++
      }
    }
  }
  for(const [kind,g] of Object.entries(groups)){
    const agg=materials[kind]??=summary()
    for(const k of Object.keys(g)){agg[k]+=g[k];sums[k]+=g[k]}
  }
  assert.equal(sums.submitted,data.triangles)
  assert.equal(sums.submitted,sums.outside+sums.possiblyVisible+sums.straddleNear)
  views.push({n,...sums})
}
const total=summary()
for(const g of Object.values(materials))for(const key of Object.keys(g))total[key]+=g[key]
const note='All instances, main lens. Outside means all three vertices beyond one common clipping plane. Counts include back faces, occlusion, repeated views and any offscreen portion of partially clipped triangles. UnderPixelArea uses 1 px². UnderPixelSpan requires all edges shorter than 1 px. Neither is a safe deletion rule.'
const result={digest:data.hash,w,h,note,total,materials,views}
await writeFile(path.join(dir,'coverage.json'),JSON.stringify(result,null,2)+'\n')
console.log(total)
