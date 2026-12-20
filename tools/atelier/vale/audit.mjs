// Numeric screen-independent checks. All inputs are the actual delivered
// GLBs. Test world-space triangle dimensions after nonuniform instance scale.
import {readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import {Scene,Vector3,Matrix4} from 'three'
import {loadGeometry} from '../river/read.mjs'

const [dir,output]=process.argv.slice(2)
const index=JSON.parse(await readFile(path.join(dir,'index.json'),'utf8'))
const rows=[]
for(const record of index){
  const {id,hash,triangles}=record
  const file=path.join(dir,id,id+'.glb')
  const scene=new Scene()
  const metadata=await loadGeometry(file,scene)
  assert.equal(metadata.hash,hash)
  const glb=await readFile(file)
  const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
  assert.equal(doc.extras.views.length,1)
  assert.equal(doc.extras.views[0].n,0)
  const embedded=doc.images.map(image=>{
    assert.equal(image.uri,undefined)
    assert.equal(image.mimeType,'image/png')
    const view=doc.bufferViews[image.bufferView]
    const offset=glb.readUInt32LE(12)+28+view.byteOffset
    assert.equal(glb.readUInt32BE(offset),0x89504e47)
    const w=glb.readUInt32BE(offset+16),h=glb.readUInt32BE(offset+20)
    assert.ok(w===h&&w>0)
    return {name:image.name,width:w,height:h}
  })
  assert.equal(embedded.length,record.packed)
  assert.equal(doc.buffers.length,1)
  assert.equal(doc.buffers[0].uri,undefined)
  const points=[new Vector3(),new Vector3(),new Vector3()]
  const a=new Vector3(),b=new Vector3(),cross=new Vector3(),matrix=new Matrix4()
  const stats={}
  let total=0,instances=0
  for(const mesh of scene.children){
    const kind=mesh.name.split(' ')[0]
    const g=mesh.geometry,ix=g.index,pos=g.attributes.position
    const length=ix?.count??pos.count
    const group=stats[kind]??={area:0,slender:0,count:0,largestEdge:0}
    assert.equal(length%3,0)
    for(let instance=0;instance<(mesh.count??1);instance++){
      if(mesh.isInstancedMesh)mesh.getMatrixAt(instance,matrix)
      else matrix.identity()
      assert.ok(matrix.elements.every(Number.isFinite)&&matrix.determinant()>0,mesh.name)
      instances++
      for(let i=0;i<length;i+=3){
        for(let k=0;k<3;k++){
          const n=ix?ix.getX(i+k):i+k
          points[k].fromBufferAttribute(pos,n).applyMatrix4(matrix)
        }
        a.subVectors(points[1],points[0])
        b.subVectors(points[2],points[0])
        const twice=cross.crossVectors(a,b).length()
        const longest=Math.max(a.lengthSq(),b.lengthSq(),points[1].distanceToSquared(points[2]))
        if(!(Number.isFinite(twice)&&twice>0&&Number.isFinite(longest)))throw Error(id+' '+mesh.name+' triangle '+i/3)
        group.area+=twice*.5
        if(longest>20*twice)group.slender+=twice*.5
        group.largestEdge=Math.max(group.largestEdge,longest)
        group.count++
        total++
      }
    }
  }
  assert.equal(total,triangles)
  for(const entry of Object.values(stats)){
    entry.slenderPercent=Number((100*entry.slender/entry.area).toFixed(4))
    entry.area=Number(entry.area.toFixed(4))
    entry.largestEdge=Number(Math.sqrt(entry.largestEdge).toFixed(5))
    delete entry.slender
  }
  console.log(id,total,'triangles',instances,'instances',stats.Land?.slenderPercent??'-','% land')
  rows.push({id,hash,instances,triangles:total,embedded,materials:stats})
}
await writeFile(output,JSON.stringify({
  scope:'All transformed triangles. Area in square metres. Largest edge in metres. Slender percent counts surface area where longest edge / shortest altitude > 20. Thin shapes are expected on grass, cables and crystals. This metric cannot certify artistic quality or topology.',rows
},null,2)+'\n')
