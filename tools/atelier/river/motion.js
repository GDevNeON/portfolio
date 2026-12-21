import {Box3,Vector3,Matrix4,Triangle} from 'three'

// Swept eye against the actual double-sided triangles, including all instances.
// A broad phase per object/instance and per contiguous block keeps the test local.
// No model-space radius approximation under nonuniform scale.
export function navigation(meshes,{floor=0,limit=95,radius:minimum=.42}={}){
  const objects=[],cache=new Map(),v=new Vector3(),matrix=new Matrix4()
  for(const mesh of meshes){
    if(mesh.userData.windborne)continue
    mesh.updateWorldMatrix(true,false)
    const g=mesh.geometry
    let blocks=cache.get(g)
    if(!blocks){
      blocks=[]
      const p=g.attributes.position,idx=g.index
      const total=idx?.count??p.count
      const step=3*(total>3000?160:total)
      const read=(i,out)=>out.fromBufferAttribute(p,idx?idx.getX(i):i)
      for(let i=0;i<total;i+=step){
        const end=Math.min(total,i+step),bounds=new Box3()
        for(let k=i;k<end;k++)bounds.expandByPoint(read(k,v))
        blocks.push({i,end,bounds,read})
      }
      cache.set(g,blocks)
    }
    if(!g.boundingBox)g.computeBoundingBox()
    for(let i=0;i<(mesh.count??1);i++){
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(i,matrix)
        matrix.premultiply(mesh.matrixWorld)
      }else matrix.copy(mesh.matrixWorld)
      objects.push({bounds:g.boundingBox.clone().applyMatrix4(matrix),matrix:matrix.clone(),blocks})
    }
  }
  const sweep=new Box3(),box=new Box3(),tri=new Triangle(),test=new Vector3()
  const tmp=new Vector3(),start=new Vector3(),end=new Vector3(),delta=new Vector3()
  const candidates=[]
  function overlaps(point,radius){
    if(point.y<=floor+radius+.065)return true
    const r2=radius*radius
    for(const obj of candidates){
      if(obj.bounds.distanceToPoint(point)>radius)continue
      for(const block of obj.blocks){
        if(obj.blocks.length>1&&box.copy(block.bounds).applyMatrix4(obj.matrix).distanceToPoint(point)>radius)continue
        for(let i=block.i;i<block.end;i+=3){
          block.read(i,tri.a).applyMatrix4(obj.matrix)
          block.read(i+1,tri.b).applyMatrix4(obj.matrix)
          block.read(i+2,tri.c).applyMatrix4(obj.matrix)
          if(tri.closestPointToPoint(point,tmp).distanceToSquared(point)<=r2)return true
        }
      }
    }
    return false
  }
  // Keep the whole near plane clear, allowing for aspect changes. Stop at
  // the first occupied interval. Each inflated midpoint encloses its segment.
  function constrain(from,to,radius=.42){
    start.copy(from)
    end.copy(to)
    end.x=Math.max(-limit,Math.min(limit,end.x))
    end.z=Math.max(-limit,Math.min(limit,end.z))
    end.y=Math.max(-limit,Math.min(limit*78/95,end.y))
    const steps=Math.ceil(start.distanceTo(end)/.24)
    if(!steps)return end.clone()
    const pad=start.distanceTo(end)/steps/2
    sweep.makeEmpty().expandByPoint(start).expandByPoint(end).expandByScalar(radius+pad)
    candidates.length=0
    for(const obj of objects)if(obj.bounds.intersectsBox(sweep))candidates.push(obj)
    for(let i=0;i<steps;i++){
      test.lerpVectors(start,end,(i+.5)/steps)
      if(overlaps(test,radius+pad)){
        // Refine so even a large cursor jump can stop smoothly near a wall.
        let lo=i/steps,hi=(i+1)/steps
        for(let j=0;j<7;j++){
          const mid=(lo+hi)*.5
          test.lerpVectors(start,end,(lo+mid)*.5)
          if(overlaps(test,radius+(mid-lo)*pad*steps))hi=mid
          else lo=mid
        }
        return test.lerpVectors(start,end,lo).clone()
      }
    }
    return end.clone()
  }
  const previous=new Vector3()
  let blocked=0
  return {
    constrain,
    get blocked(){return blocked},
    reset(p){previous.copy(p)},
    move(camera,target){
      if(previous.distanceToSquared(camera.position)<1e-12)return
      const half=camera.near*Math.tan(camera.fov*Math.PI/360)
      const r=Math.max(minimum,Math.hypot(half,half*camera.aspect,camera.near)+.025)
      const next=constrain(previous,camera.position,r)
      if(this.extra)for(const district of this.extra())next.copy(district.constrain(previous,next,r))
      delta.subVectors(next,camera.position)
      if(delta.lengthSq()>1e-12){
        // Shift the orbit centre by the rejected translation. Never rotate the
        // view back towards a surface just because the eye stopped moving.
        camera.position.copy(next)
        target.add(delta)
        camera.updateMatrixWorld()
        blocked++
      }
      previous.copy(next)
    }
  }
}
