// Offline LOD build for the static A01 camera study. The complete GLB remains
// the reference for Blender, collision tests and verifying all LOD0 indices.
import {MeshoptSimplifier as opt} from 'meshoptimizer'
import {Box3,Matrix4,Quaternion,Vector3} from 'three'
import {createHash} from 'node:crypto'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {gzipSync,inflateSync,deflateSync,crc32} from 'node:zlib'
import assert from 'node:assert/strict'
const sha=b=>createHash('sha256').update(b).digest('hex')
const word=x=>{const b=Buffer.alloc(4);b.writeUInt32LE(x);return b}
const pngWord=x=>word(x).reverse()
const align=n=>Buffer.alloc((-n)&3)
const ext='EXT_mesh_gpu_instancing'
const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}
function overview(image){
  // pack.mjs emits one unfiltered IDAT. Pick the nearest coherent depth
  // group within each 2x2 footprint before reducing the colour correction.
  const src=inflateSync(image.subarray(41,41+image.readUInt32BE(33)))
  assert.equal(src.length,8193*2048)
  const dst=Buffer.alloc(4097*1024)
  for(let y=0;y<1024;y++)for(let x=0;x<1024;x++){
    const i=2*y*8193+8*x+1,k=y*4097+4*x+1
    const a=[i,i+4,i+8193,i+8197].filter(j=>src[j+3]!==0)
    if(!a.length)continue
    const z=src[a.sort((l,r)=>src[l+3]-src[r+3])[a.length>>1]+3]
    const hits=a.filter(j=>Math.abs(src[j+3]-z)<2)
    for(let c=0;c<3;c++)dst[k+c]=Math.round(hits.reduce((sum,j)=>sum+src[j+c],0)/hits.length)
    dst[k+3]=z
  }
  const chunk=(key,data)=>{
    const b=Buffer.concat([Buffer.from(key),data])
    return Buffer.concat([pngWord(data.length),b,pngWord(crc32(b))])
  }
  return Buffer.concat([image.subarray(0,8),chunk('IHDR',Buffer.concat([pngWord(1024),pngWord(1024),image.subarray(24,29)])),
    chunk('IDAT',deflateSync(dst)),chunk('IEND',Buffer.alloc(0))])
}
function select(attrs,ids){
  const out={}
  for(const [key,{array,size}] of Object.entries(attrs)){
    const values=new Float32Array(ids.length*size)
    for(let j=0;j<ids.length;j++)for(let k=0;k<size;k++)values[j*size+k]=array[ids[j]*size+k]
    out[key]={array:values,size}
  }
  return out
}
function compact(attrs,indices){
  const index=Uint32Array.from(indices)
  const [remap,n]=opt.compactMesh(index)
  const ids=new Uint32Array(n)
  for(let i=0;i<remap.length;i++)if(remap[i]<n)ids[remap[i]]=i
  return {attrs:select(attrs,ids),index:n<65536?Uint16Array.from(index):index}
}
// growth.js models each folded blade as four triangles. Tag the midrib
// and lateral edges before decimation, so both levels use the same vein UVs.
// Flower and drifting-leaf templates retain their own UVs.
function leafCoordinates(g){
  if(g.attrs.TEXCOORD_0||!g.index)return
  const pattern=[0,1,2,1,4,2,2,4,3,0,2,3]
  const n=g.attrs.POSITION.array.length/15
  if(!Number.isInteger(n)||g.index.length!==12*n)return
  for(let i=0;i<g.index.length;i++)if(g.index[i]!==pattern[i%12]+5*Math.floor(i/12))return
  const uv=new Float32Array(n*10)
  // Put the chart in [2,4] to distinguish it from the ordinary UV square.
  for(let i=0;i<n;i++)uv.set([3,0,2,.51,3,.51,4,.51,3,1],i*10)
  g.attrs.TEXCOORD_0={array:uv,size:2}
}
// A legal collapse on its own may pinch two neighbouring ridges into
// one four-face edge. Protect only the original one-ring of the bad edge
// and retry at the same triangle target. Leave existing open sheets alone.
function preserveShell(g,indices,weights,target,error){
  const p=g.attrs.POSITION.array,n=p.length/3
  const defects=ix=>{
    const edges=new Map()
    for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
      const a=ix[i+j],b=ix[i+(j+1)%3]
      const key=Math.min(a,b)*n+Math.max(a,b)
      edges.set(key,(edges.get(key)??0)+1)
    }
    const bad=new Set()
    for(const [key,count] of edges)if(count!==2){
      bad.add(Math.floor(key/n));bad.add(key%n)
    }
    return bad
  }
  let bad=defects(indices)
  if(!bad.size||defects(g.index).size)return indices
  const original=Uint32Array.from(g.index),lock=new Uint8Array(n)
  for(let pass=0;pass<3&&bad.size;pass++){
    for(let i=0;i<original.length;i+=3){
      const a=original[i],b=original[i+1],c=original[i+2]
      if(bad.has(a)||bad.has(b)||bad.has(c))lock[a]=lock[b]=lock[c]=1
    }
    const [retry]=opt.simplifyWithAttributes(original,p,3,g.attrs.COLOR_0.array,3,
      weights,lock,target,error,[])
    indices=retry
    bad=defects(retry)
  }
  return bad.size?g.index:indices
}
function reduce(g,kind,seam=false){
  if(!g.index||g.index.length<180||kind==='River')return g
  const land=kind==='Land',cloud=kind==='Cloud'
  if(seam){
    // Preserve the two rut bottoms and crown at every transect, including
    // switchbacks where a shortcut across the centre cuts into the hill.
    const locked=new Uint8Array(g.attrs.POSITION.array.length/3)
    for(let k=0;k<locked.length;k+=10)for(const col of [3,5,7])locked[k+col]=1
    const [idx]=opt.simplifyWithAttributes(Uint32Array.from(g.index),g.attrs.POSITION.array,3,
      g.attrs.NORMAL.array,3,[.003,.003,.003],locked,Math.floor(g.index.length*.6/3)*3,.002,['LockBorder'])
    return idx.length>=g.index.length*.94?g:compact(g.attrs,idx)
  }
  // West trail and turf share vertices. Retain colour across the pale
  // groove as well as the silhouette when simplifying the far mesh.
  const u=g.attrs.TEXCOORD_0?.array[0]
  if(kind==='Glacier'&&u>=88&&u<89){
    // Lock the submerged ends of each filament, but allow the flight
    // between them to simplify. Avoid opening the six-sided sections.
    const p=g.attrs.POSITION.array,uv=g.attrs.TEXCOORD_0.array
    const lock=new Uint8Array(p.length/3)
    for(let i=0;i<lock.length;i++){
      const t=uv[2*i+1]
      if(t>.88||t<.12)lock[i]=1
    }
    const limit=Math.floor(g.index.length*.47/3)*3
    const [idx]=opt.simplifyWithAttributes(Uint32Array.from(g.index),p,3,
      g.attrs.COLOR_0.array,3,[.003,.003,.003],lock,limit,.021,[])
    // The profile is small. Retain it if the solver pinches the outlet.
    const closed=preserveShell(g,idx,[.003,.003,.003],limit,.021)
    if(closed!==idx||idx.length>=g.index.length*.94)return g
    return compact(g.attrs,idx)
  }
  if(kind==='Rock'&&u>=72&&u<=73&&g.attrs.COLOR_0?.size===3){
    const weights=[.21,.22,.23],limit=Math.floor(g.index.length*.32/3)*3
    const [raw]=opt.simplifyWithAttributes(Uint32Array.from(g.index),g.attrs.POSITION.array,3,
      g.attrs.COLOR_0.array,3,weights,null,limit,.009,[])
    const idx=preserveShell(g,raw,weights,limit,.009)
    return idx.length>=g.index.length*.94?g:compact(g.attrs,idx)
  }
  const target=cloud?.09:land?.17:kind==='Leaves'?.26:.33
  const limit=Math.max(36,Math.floor(g.index.length*target/3)*3)
  const error=land?.017:cloud?.11:kind==='Leaves'?.05:.032
  const [raw]=opt.simplify(Uint32Array.from(g.index),g.attrs.POSITION.array,3,limit,error,
    land?['LockBorder']:[])
  // Eastern spring beds, their narrow discharges and western rocks
  // are in world space. Keep each closed in the coarse representation.
  const x=g.attrs.POSITION.array[0],z=g.attrs.POSITION.array[2]
  const coast=x>32&&x<59&&z>-34&&z<18
  const shell=g.attrs.COLOR_0?.size===3&&(
    (kind==='Rock'&&(x< -20||coast))||(kind==='Glacier'&&coast)
  )
  const idx=shell?preserveShell(g,raw,[.005,.005,.005],limit,error):raw
  if(idx.length<12||idx.length>=g.index.length*.94)return g
  return compact(g.attrs,idx)
}
// Group distant repetitive motifs more broadly than hero foliage and terrain.
const binKey=(p,width=32)=>[p.x,p.z].map(v=>Math.floor(v/width)).join('_')
const add=(map,k,i)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(i)}
const count=g=>(g.index?.length??g.attrs.POSITION.array.length/3)/3
export async function districtPackage(input,folder,dest){
  await opt.ready
  const hash=sha(input),len=input.readUInt32LE(12)
  const original=JSON.parse(input.toString('utf8',20,20+len))
  assert.ok(original.extras.id==='A01'&&original.extras.pigment)
  const root=join(dest,'chunks')
  await mkdir(root,{recursive:true})
  const manifest=[],groups=new Map()
  async function save(meta,compressed){
    const script='globalThis.valePage("'+meta.id+'","'+compressed.toString('base64')+'");\n'
    await writeFile(join(root,meta.id+'.js'),script)
    manifest.push({...meta,bytes:script.length})
  }
  const textures=JSON.parse(await readFile(join(folder,'pages/pages.json')))
  assert.equal(textures.hash,hash)
  for(const page of textures.pages)await save(page,await readFile(join(folder,'pages',page.id+'.gz')))
  const doc={...original,nodes:[],meshes:[],accessors:[],bufferViews:[],scenes:[{nodes:[]}],images:[]}
  const blocks=[]
  let size=0,low=0,high=0
  function store(buffer,target){
    const bytes=Buffer.from(buffer.buffer,buffer.byteOffset,buffer.byteLength)
    const id=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:bytes.length,target})-1
    const pad=align(bytes.length)
    blocks.push(bytes,pad);size+=bytes.length+pad.length
    return id
  }
  function view(i){
    const {byteOffset,byteLength}=original.bufferViews[i]
    return input.subarray(28+len+byteOffset,28+len+byteOffset+byteLength)
  }
  for(const im of original.images){
    const bytes=view(im.bufferView)
    doc.images.push({...im,bufferView:store(im.name==='A01-pigment'?overview(bytes):bytes)})
  }
  const get=i=>{
    const a=original.accessors[i],b=view(a.bufferView)
    const C={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
    return {array:new C(b.buffer,b.byteOffset,b.length/C.BYTES_PER_ELEMENT),size:widths[a.type]}
  }
  const read=src=>Object.fromEntries(Object.entries(src).map(([key,i])=>[key,get(i)]))
  // Mark the ground directly under the chalk ribbon before cutting Land
  // into districts. A one-cell apron covers the full 0.548 m grid diagonal.
  // The ribbon is authored in world space and has an across-track UV seam.
  const supports=new Set(),track=new Set()
  const cell=(x,z)=>x+4096*z
  for(const mesh of original.meshes){
    const {attributes:a,material}=mesh.primitives[0]
    if(doc.materials[material].name!=='Limestone'||a.COLOR_0===undefined||a.TEXCOORD_0===undefined)continue
    const p=get(a.POSITION).array,uv=get(a.TEXCOORD_0).array
    if(p.length<60||p.length%30||uv[0]>=-.5||uv[18]<=.5)continue
    track.add(a.POSITION)
    for(let i=0;i<p.length;i+=3){
      const x=Math.floor(p[i]),z=Math.floor(p[i+2])
      for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)supports.add(cell(x+u,z+v))
    }
  }
  function groundProxy(g){
    if(!supports.size)return reduce(g,'Land')
    const p=g.attrs.POSITION.array,locked=new Uint8Array(p.length/3)
    let n=0
    for(let j=0;j<locked.length;j++)if(supports.has(cell(Math.floor(p[3*j]),Math.floor(p[3*j+2])))){
      locked[j]=1;n++
    }
    if(!n)return reduce(g,'Land')
    const [idx]=opt.simplifyWithAttributes(Uint32Array.from(g.index),p,3,g.attrs.NORMAL.array,3,
      [.003,.003,.003],locked,Math.max(36,Math.floor(g.index.length*.17/3)*3),.017,['LockBorder'])
    return idx.length>=g.index.length*.94?g:compact(g.attrs,idx)
  }
  const written=new WeakMap()
  function accessor({array,size}){
    if(written.has(array))return written.get(array)
    const min=Array(size).fill(Infinity),max=min.map(()=>-Infinity)
    for(let i=0;i<array.length;i++){
      min[i%size]=Math.min(min[i%size],array[i])
      max[i%size]=Math.max(max[i%size],array[i])
    }
    const index=doc.accessors.push({bufferView:store(array,size===1?34963:34962),
      type:['','SCALAR','VEC2','VEC3','VEC4'][size],count:array.length/size,min,max,
      componentType:array instanceof Uint16Array?5123:array instanceof Uint32Array?5125:5126})-1
    written.set(array,index)
    return index
  }
  const saveAttrs=attrs=>Object.fromEntries(Object.entries(attrs).map(([k,a])=>[k,accessor(a)]))
  // Every slot keeps its own transforms, instance colours and material at all
  // distances. Only vertex/index buffers are replaced when its cell arrives.
  function emit(g,proxy,material,instances,bounds){
    const kind=doc.materials[material].name
    const slot=doc.nodes.length,mesh=doc.meshes.length
    const n=instances?instances.TRANSLATION.array.length/3:1
    low+=count(proxy)*n; high+=count(g)*n
    const prim={attributes:saveAttrs(proxy.attrs),material}
    if(proxy.index)prim.indices=accessor({array:proxy.index,size:1})
    doc.meshes.push({primitives:[prim]})
    const node={mesh,name:kind+'_'+slot+'_LOD1',extras:{slot}}
    if(instances)node.extensions={[ext]:{attributes:saveAttrs(instances)}}
    doc.nodes.push(node);doc.scenes[0].nodes.push(slot)
    if(g===proxy)return
    const centre=bounds.getCenter(new Vector3())
    const key=(kind==='Cloud'?'cloud/':'')+binKey(centre)
    if(!groups.has(key))groups.set(key,{box:new Box3(),jobs:[],extra:0})
    const group=groups.get(key)
    group.box.union(bounds)
    group.jobs.push({slot,g})
    group.extra+=(count(g)-count(proxy))*n
  }
  for(const node of original.nodes){
    const {attributes,indices,material}=original.meshes[node.mesh].primitives[0]
    const kind=doc.materials[material].name
    const g={attrs:read(attributes),index:indices===undefined?null:get(indices).array}
    if(kind==='Leaves')leafCoordinates(g)
    const verts=g.attrs.POSITION.array,p=new Vector3()
    if(kind==='Land'&&g.index){
      // Partition by triangle centroid, then lock every cut edge. Neighbours
      // at mixed resolutions share identical boundary vertices and normals.
      const tiles=new Map(),q=new Vector3()
      for(let k=0;k<g.index.length;k+=3){
        p.setScalar(0)
        for(let j=0;j<3;j++)p.add(q.fromArray(verts,3*g.index[k+j]))
        p.divideScalar(3).clampScalar(-192,192)
        add(tiles,binKey(p,Math.max(Math.abs(p.x),Math.abs(p.z))>129?128:32)+'/'+(Math.max(Math.abs(p.x),Math.abs(p.z))>129?'far':'near'),k)
      }
      for(const starts of tiles.values()){
        const part=compact(g.attrs,starts.flatMap(k=>[g.index[k],g.index[k+1],g.index[k+2]]))
        emit(part,groundProxy(part),material,null,new Box3().setFromArray(part.attrs.POSITION.array))
      }
      continue
    }
    const proxy=reduce(g,kind,track.has(attributes.POSITION)),box=new Box3().setFromArray(verts)
    const inst=node.extensions?.[ext]?.attributes
    if(!inst){emit(g,proxy,material,null,box);continue}
    const instances=read(inst),{TRANSLATION:t,ROTATION:r,SCALE:s}=instances
    const cells=new Map(),bounds=[],m=new Matrix4(),q=new Quaternion(),v=new Vector3()
    for(let i=0;i<t.array.length/3;i++){
      m.compose(p.fromArray(t.array,i*3),q.fromArray(r.array,i*4),v.fromArray(s.array,i*3))
      const b=box.clone().applyMatrix4(m)
      bounds.push(b)
      const centre=b.getCenter(p)
      const width=kind==='Cloud'?240:kind==='Glow'?160:kind==='Rock'&&count(g)<350?76:32
      add(cells,proxy===g?'all':binKey(centre,width),i)
    }
    for(const ids of cells.values()){
      const b=new Box3()
      for(const id of ids)b.union(bounds[id])
      emit(g,proxy,material,select(instances,ids),b)
    }
  }
  assert.equal(high,original.extras.triangles)
  assert.ok(low<high*.72,'insufficient LOD reduction')
  let chunkNo=0
  for(const {box,jobs,extra} of groups.values()){
    const arrays=[],cache=new Map(),items=[]
    let offset=0
    function pack(a){
      const bytes=Buffer.from(a.buffer,a.byteOffset,a.byteLength)
      const at=offset,pad=align(bytes.length)
      arrays.push(bytes,pad);offset+=bytes.length+pad.length
      return [at,a.length,a.BYTES_PER_ELEMENT]
    }
    for(const {slot,g} of jobs){
      if(!cache.has(g)){
        const attrs=Object.fromEntries(Object.entries(g.attrs).map(([k,a])=>[k,[...pack(a.array),a.size]]))
        const item={slots:[],attrs,index:pack(g.index)}
        items.push(item);cache.set(g,item)
      }
      cache.get(g).slots.push(slot)
    }
    const header=Buffer.from(JSON.stringify(items))
    const data=Buffer.concat([word(header.length),header,align(header.length),...arrays])
    const bounds=[...box.min,...box.max].map(x=>+x.toFixed(3))
    await save({id:'mesh-'+chunkNo++,hash:sha(data),bounds,extra},gzipSync(data,{level:3}))
  }
  assert.equal(low+manifest.reduce((n,m)=>n+(m.extra??0),0),high)
  doc.buffers=[{byteLength:size}]
  doc.extras={...original.extras,baseTriangles:low,sourceHash:hash}
  const json=Buffer.from(JSON.stringify(doc)),pad=align(json.length).fill(32)
  const n=json.length+pad.length
  const base=Buffer.concat([Buffer.from('glTF'),word(2),word(28+n+size),word(n),Buffer.from('JSON'),json,pad,word(size),Buffer.from('BIN\0'),...blocks])
  const boot={hash,views:[0],gzip:gzipSync(base,{level:3}).toString('base64'),baseHash:sha(base),manifest}
  await writeFile(join(dest,'data.js'),'globalThis.riverPackage='+JSON.stringify(boot)+';\n')
  const receipt={hash,baseHash:boot.baseHash,baseTriangles:low,triangles:high,slots:doc.nodes.length,
    cells:chunkNo,pages:textures.pages.length,baseBytes:JSON.stringify(boot).length+26,
    chunkBytes:manifest.reduce((n,item)=>n+item.bytes,0)}
  await writeFile(join(dest,'stream.json'),JSON.stringify(receipt,null,2)+'\n')
  console.log(receipt)
}
