// One metre per unit. All scene coordinates and normals stay Y-up in GLB.
import * as T from 'three'
import {lighting} from '../vale/lighting.mjs'
import path from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {deflateSync,crc32} from 'node:zlib'
import assert from 'node:assert/strict'
import {terrain,scene,flush,stone,v,noise,fb,sin,cos,ease} from '../realism/site.js'
import {plants} from '../realism/ecology.js'
import {village} from '../realism/masonry.js'
import * as construction from './construction.js'
import {riverLife} from './riparian.js'
import {track,target} from '../realism/path.js'

const out=path.resolve(process.argv[2])
await mkdir(out,{recursive:true})
const inst='EXT_mesh_gpu_instancing'
const doc={asset:{version:'2.0',generator:'Atelier · river'},scene:0,extensionsUsed:[inst],extensionsRequired:[inst],
  scenes:[{nodes:[]}],nodes:[],meshes:[],accessors:[],bufferViews:[],buffers:[],materials:[],images:[],textures:[]}
const chunks=[]
let length=0
const sizes=['','SCALAR','VEC2','VEC3','VEC4']
function append(a,target){
  const buffer=Buffer.from(a.buffer,a.byteOffset,a.byteLength)
  const view=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:buffer.length,target})-1
  chunks.push(buffer)
  length+=buffer.length
  const pad=(4-length%4)%4
  if(pad){chunks.push(Buffer.alloc(pad));length+=pad}
  return view
}
function data(a,size,indices=false){
  const type=a instanceof Float32Array?5126:a instanceof Uint16Array?5123:5125
  assert.equal(a.length%size,0)
  const lo=Array(size).fill(Infinity),hi=lo.map(x=>-x)
  for(let i=0;i<a.length;i++){
    const j=i%size
    lo[j]=Math.min(lo[j],a[i]);hi[j]=Math.max(hi[j],a[i])
  }
  assert(lo.every(Number.isFinite)&&hi.every(Number.isFinite))
  return doc.accessors.push({bufferView:append(a,indices?34963:34962),componentType:type,type:sizes[size],count:a.length/size,min:lo,max:hi})-1
}
const be=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
const pngChunk=(label,b)=>{const c=Buffer.concat([Buffer.from(label),b]);return Buffer.concat([be(b.length),c,be(crc32(c))])}
const saved=new Map()
function texture(tex,usage){
  const key=tex.uuid+usage
  if(saved.has(key))return saved.get(key)
  const {data:raw,width:w,height:h}=tex.image
  const scan=Buffer.alloc(h*(1+3*w))
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=4*(j*w+i),idx=j*(1+3*w)+1+i*3
    for(let c=0;c<3;c++)scan[idx+c]=usage==='albedo'?Math.round(255*T.ColorManagement.workingToColorSpace(new T.Color(raw[k+c]/255,0,0),T.SRGBColorSpace).r):raw[k+c]
  }
  const image=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    pngChunk('IHDR',Buffer.concat([be(w),be(h),Buffer.from([8,2,0,0,0])])),
    pngChunk('IDAT',deflateSync(scan)),pngChunk('IEND',Buffer.alloc(0))])
  const source=doc.images.push({bufferView:append(image),mimeType:'image/png',name:usage+'-'+doc.images.length})-1
  const index=doc.textures.push({source})-1
  saved.set(key,index)
  return index
}
const geoCache=new Map(),matCache=new Map()
function surface(m,kind,uv){
  const key=m.uuid+'-'+kind+uv
  if(matCache.has(key))return matCache.get(key)
  const pbr={baseColorFactor:[...m.color.toArray().map(x=>Math.min(1,x)),1],metallicFactor:m.metalness,roughnessFactor:m.roughness}
  const entry={name:kind,pbrMetallicRoughness:pbr,doubleSided:m.side===T.DoubleSide}
  if(uv&&m.map)pbr.baseColorTexture={index:texture(m.map,'albedo')}
  if(uv&&m.normalMap)entry.normalTexture={index:texture(m.normalMap,'normal'),scale:m.normalScale.x}
  if(uv&&m.roughnessMap&&!m.metalness)pbr.metallicRoughnessTexture={index:texture(m.roughnessMap,'roughness')}
  const id=doc.materials.push(entry)-1
  matCache.set(key,id)
  return id
}
function geometry(g){
  if(geoCache.has(g))return geoCache.get(g)
  const attrs=g.attributes,attributes={POSITION:data(attrs.position.array,3)}
  if(attrs.normal)attributes.NORMAL=data(attrs.normal.array,3)
  if(attrs.uv)attributes.TEXCOORD_0=data(attrs.uv.array,2)
  if(attrs.color)attributes.COLOR_0=data(attrs.color.array.map(x=>Math.max(0,Math.min(1,x))),3)
  const row={attributes,indices:g.index?data(g.index.array,1,true):undefined}
  geoCache.set(g,row)
  return row
}
function classify(mesh){
  const g=mesh.geometry,m=mesh.material
  if(mesh.name)return mesh.name
  if(m.name)return m.name
  if(m.metalness>.1)return 'Glass'
  if(g.attributes.color){
    if(m.side===T.DoubleSide)return mesh.isInstancedMesh?'Pine':'Grass'
    return 'Land'
  }
  if(g.type==='CylinderGeometry')return mesh.isInstancedMesh?'Bark':'Tower'
  if(g.type==='ExtrudeGeometry')return 'Stone'
  if(mesh.isInstancedMesh&&g.type==='RoundedBoxGeometry')return 'Limestone'
  if(mesh.isInstancedMesh&&g.index&&g.attributes.position.count>250)return 'Rock'
  return 'Masonry'
}
let triangles=0
function storeMesh(o){
  const g=o.geometry,kind=classify(o),material=surface(o.material,kind,!!g.attributes.uv)
  const primitive={...geometry(g),material}
  const mesh=doc.meshes.push({primitives:[primitive]})-1
  const node={name:kind+' '+mesh,mesh}
  triangles+=(g.index?.count??g.attributes.position.count)/3*(o.count??1)
  if(o.isInstancedMesh){
    const offset=new Float32Array(o.count*3),rot=new Float32Array(o.count*4),scale=new Float32Array(o.count*3)
    const tint=new Float32Array(o.count*3),m=new T.Matrix4(),p=v(),s=v(),q=new T.Quaternion(),col=new T.Color()
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m)
      m.decompose(p,q,s)
      assert(Math.min(s.x,s.y,s.z)>0)
      p.toArray(offset,i*3);q.normalize().toArray(rot,i*4);s.toArray(scale,i*3)
      o.getColorAt(i,col)
      col.toArray(tint,i*3)
    }
    node.extensions={[inst]:{attributes:{TRANSLATION:data(offset,3),ROTATION:data(rot,4),SCALE:data(scale,3),_COLOR_0:data(tint,3)}}}
  }else assert(o.matrixWorld.equals(new T.Matrix4()))
  doc.scenes[0].nodes.push(doc.nodes.push(node)-1)
}
const id=process.argv[3]
if(id&&!/^A0[1-9]$/.test(id))throw Error('Expected A01 to A09')
const design=id?await (await import('../vale/'+id+'.js')).compose():null
const grid=design?.grid??terrain(),lots=design?.lots??village(construction)
const foliage=design?.foliage??{...plants(lots),...riverLife(lots)}
flush()
if(!design||design.water){
const waves=stone(1,true).normalMap
const seaGeo=new T.PlaneGeometry(2,2,192,id==='A01'?240:640).rotateX(-Math.PI/2)
const xyz=seaGeo.attributes.position
function shore(u,r){
  if(design)return u*design.water.near+Math.sign(u)*(design.water.far-design.water.near)*Math.pow(Math.abs(u),12)
  return u*r+Math.sign(u)*(265-r)*Math.pow(Math.abs(u),20)
}
for(let i=0;i<xyz.count;i++){
  const x=shore(xyz.getX(i),14),z=shore(xyz.getZ(i),40)
  const a=fb(.32*x,.7*z),b=noise(1.8*x+z,3.9*z)
  const fade=design?1-ease((Math.hypot(x,z)/design.water.near-.6)/.6):1-ease((Math.max(Math.abs(z)/43,Math.abs(x)/15)-.82)/.25)
  const h=fade*(.018*a+.006*b+.009*sin(7*z+1.35*x+3.35*a+1.3*b)+.005*cos(x*9-z*4.4+b+2*a))
  xyz.setXYZ(i,x,h+(design?.water?.level??0),z)
  seaGeo.attributes.uv.setXY(i,x/7.4,z/7.4)
}
seaGeo.computeVertexNormals()
const water=new T.Mesh(seaGeo,new T.MeshStandardMaterial({color:'#135e5b',roughness:.125,normalMap:waves}))
water.name='River'
scene.add(water)
}
scene.updateMatrixWorld(true)
for(const o of scene.children)storeMesh(o)
const views=[0,100,163,236,290,333,375,475,545,690,815,955,1000].map(n=>({n,eye:track.getPoint(n/1000).toArray(),target:target.getPoint(n/1000).toArray()}))
doc.extras=design?{...design,id,triangles}:{views,fov:50,sun:v(.86,.48,.36).normalize().toArray(),triangles,grid,lots,foliage}
if(design){
  assert.equal(design.views.length,1)
  assert.equal(design.views[0].n,0)
  doc.asset.generator='Atelier · '+id
  lighting(doc)
  // The shared finish profile remains the default on earlier studies.
  // Store the valley overrides on the actual material so all renderers,
  // including the independent Blender verifier, see the same reflectance.
  if(id==='A01'&&design.enamel){
    for(const mat of doc.materials){
      if(!['Azure','Glacier'].includes(mat.name))continue
      mat.extras.specular*=design.enamel.reflection
      mat.extras.variation=Math.min(mat.extras.variation,
        mat.pbrMetallicRoughness.roughnessFactor-design.enamel.roughnessFloor)
    }
  }
}
// Optional A01 paint pass. Preserve all standard meshes and PBR materials.
if(process.argv[4]==='--pigment'){
  assert.equal(id,'A01')
  const {pigment}=await import('../vale/pigment.mjs')
  // Prevent fitting a stale composition after changing any mesh or lamp.
  const {readFile}=await import('node:fs/promises')
  const baseline=await readFile(path.join(path.dirname(process.argv[5]),'A01.glb'))
  const size=baseline.readUInt32LE(12)
  const before=JSON.parse(baseline.toString('utf8',20,20+size))
  assert.equal(JSON.stringify(doc.extras),JSON.stringify(before.extras),'Control camera or lighting changed')
  assert.ok(Buffer.concat(chunks).equals(baseline.subarray(size+28)),'Control geometry changed')
  assert.equal(JSON.stringify(doc.nodes),JSON.stringify(before.nodes),'Control instances changed')
  const {atlas,meta}=pigment(scene.children,process.argv[5],process.argv[6],Number(process.argv[7]??1))
  const n=2048,span=n*4,scan=Buffer.alloc((span+1)*n)
  for(let y=0;y<n;y++)atlas.copy(scan,y*(span+1)+1,y*span,(y+1)*span)
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    pngChunk('IHDR',Buffer.concat([be(n),be(n),Buffer.from([8,6,0,0,0])])),
    pngChunk('IDAT',deflateSync(scan)),pngChunk('IEND',Buffer.alloc(0))])
  const source=doc.images.push({bufferView:append(png),mimeType:'image/png',name:'A01-pigment'})-1
  const sampler=(doc.samplers??=[]).push({magFilter:9728,minFilter:9728,wrapS:33071,wrapT:33071})-1
  const texture=doc.textures.push({source,sampler})-1
  doc.extras.pigment={...meta,texture,controlGeometry:createHash('sha256').update(baseline).digest('hex')}
}
doc.buffers.push({byteLength:length})
const json=Buffer.from(JSON.stringify(doc))
const pad=(4-json.length%4)%4
const header=Buffer.alloc(20)
const bufHead=Buffer.alloc(8)
const total=20+json.length+pad+8+length
header.write('glTF')
header.writeUInt32LE(2,4)
header.writeUInt32LE(total,8)
header.writeUInt32LE(json.length+pad,12)
header.write('JSON',16)
bufHead.writeUInt32LE(length)
bufHead.write('BIN\0',4)
const file=Buffer.concat([header,json,Buffer.alloc(pad,32),bufHead,...chunks])
assert.equal(file.length,total)
const hash=createHash('sha256').update(file).digest('hex')
await writeFile(path.join(out,(id||'River')+'.glb'),file)
await writeFile(path.join(out,'geometry.json'),JSON.stringify({hash,bytes:total,images:doc.images.length,meshes:doc.meshes.length,...doc.extras},null,2)+'\n')
console.log(hash,total,triangles,doc.images.length,doc.meshes.length)
