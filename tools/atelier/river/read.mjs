// Geometry-only decoder for the tightly packed GLB written by pack.mjs.
// Independent of Blender and GLTFLoader so assertions can detect import mistakes.
import * as T from 'three'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export async function loadGeometry(file,scene){
  const data=await readFile(file),hash=createHash('sha256').update(data).digest('hex')
  const n=data.readUInt32LE(12),binary=data.byteOffset+n+28
  assert.equal(data.toString('ascii',0,4),'glTF')
  assert.equal(data.readUInt32LE(8),data.length)
  const gltf=JSON.parse(data.toString('utf8',20,20+n))
  assert.equal(binary+gltf.buffers[0].byteLength,data.byteOffset+data.length)
  const accessor=i=>{
    const desc=gltf.accessors[i],view=gltf.bufferViews[desc.bufferView]
    const cls=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[desc.componentType]
    assert.equal(view.byteStride,undefined)
    const b=new cls(data.buffer,binary+view.byteOffset,view.byteLength/cls.BYTES_PER_ELEMENT)
    return new T.BufferAttribute(b,b.length/desc.count)
  }
  const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=p.clone()
  const tally={}
  let count=0,water=0
  for(const node of gltf.nodes){
    const row=gltf.meshes[node.mesh].primitives[0],g=new T.BufferGeometry()
    const type=gltf.materials[row.material].name
    g.setAttribute('position',accessor(row.attributes.POSITION))
    if(row.indices!==undefined)g.setIndex(accessor(row.indices))
    const attrs=node.extensions?.EXT_mesh_gpu_instancing?.attributes
    let obj
    if(attrs){
      const positions=accessor(attrs.TRANSLATION),turns=accessor(attrs.ROTATION),sizes=accessor(attrs.SCALE)
      obj=new T.InstancedMesh(g,new T.MeshBasicMaterial(),positions.count)
      for(let i=0;i<positions.count;i++){
        m.compose(p.fromBufferAttribute(positions,i),q.fromBufferAttribute(turns,i),s.fromBufferAttribute(sizes,i))
        obj.setMatrixAt(i,m)
      }
    }else obj=new T.Mesh(g)
    obj.name=node.name
    const t=(g.index?.count??g.attributes.position.count)/3*(obj.count??1)
    tally[type]=(tally[type]??0)+t;count+=t
    if(type==='River'){
      g.computeBoundingBox()
      const level=gltf.extras.water?.level??0
      assert.ok(Math.max(Math.abs(g.boundingBox.min.y-level),Math.abs(g.boundingBox.max.y-level))<.065)
      water+=t
    }
    scene.add(obj)
  }
  assert.equal(water>0,gltf.extras.id?!!gltf.extras.water:true)
  assert.equal(count,gltf.extras.triangles)
  return {...gltf.extras,hash,tally,water}
}
