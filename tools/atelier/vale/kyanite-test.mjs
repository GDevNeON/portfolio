// Check closed western rocks in both the source GLB and streamed boot
// mesh. Locate the outcrops by their world-space bounds, not node numbers.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Vector3,Box3,Matrix4,Quaternion} from 'three'
import assert from 'node:assert/strict'
const [file,out,manifest]=process.argv.slice(2)
const sha=b=>createHash('sha256').update(b).digest('hex')
function inspect(g,ix){
  const points=g.length/3,edges=new Map()
  function edge(x,y){
    const k=Math.min(x,y)*points+Math.max(x,y),e=edges.get(k)??[0,0]
    e[0]++
    e[1]+=x<y?1:-1
    edges.set(k,e)
  }
  const a=new Vector3(),b=a.clone(),c=a.clone(),normal=a.clone()
  let sixVolume=0,zeroArea=0,area=0
  for(let i=0;i<ix.length;i+=3){
    const x=ix[i],y=ix[i+1],z=ix[i+2]
    edge(x,y);edge(y,z);edge(z,x)
    a.fromArray(g,x*3);b.fromArray(g,y*3);c.fromArray(g,z*3)
    normal.crossVectors(b.sub(a),c.sub(a))
    const s=normal.length()
    if(s<1e-8)zeroArea++
    area+=s*.5
    sixVolume+=a.dot(normal)
  }
  const open=[...edges.values()].filter(([n,w])=>n!==2||w!==0).length
  const round=x=>+x.toFixed(6)
  return {points,faces:ix.length/3,open,zeroArea,volume:round(sixVolume/6),area:round(area)}
}
// Height and linear colours along five transects of the cut lane. Use
// barycentric interpolation on the actual emitted triangles, independently
// for each resolution. Sample the topmost sheet only, omitting the skirt.
function terrain(p,ix,colors){
  const bins=new Map(),key=(x,z)=>Math.floor(x)+Math.floor(z)*256
  for(let i=0;i<ix.length;i+=3){
    const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2]
    if(Math.min(p[a+1],p[b+1],p[c+1])<9.1)continue
    const x=p[a],z=p[a+2],u=p[b],v=p[b+2],s=p[c],t=p[c+2]
    for(let l=Math.floor(Math.min(x,u,s));l<=Math.max(x,u,s);l++)
      for(let k=Math.floor(Math.min(z,v,t));k<=Math.max(z,v,t);k++){
        const id=key(l,k)
        if(!bins.has(id))bins.set(id,[])
        bins.get(id).push([a,b,c])
      }
  }
  return (x,z)=>{
    let top=null
    for(const [a,b,c] of bins.get(key(x,z))??[]){
      const r=p[b]-p[a],s=p[c]-p[a],t=p[b+2]-p[a+2],q=p[c+2]-p[a+2]
      const det=r*q-s*t
      if(Math.abs(det)<1e-9)continue
      const u=((x-p[a])*q-(z-p[a+2])*s)/det,v=((z-p[a+2])*r-(x-p[a])*t)/det
      if(Math.min(u,v,1-u-v)<-1e-6)continue
      const mix=(g,k)=>g[a+k]*(1-u-v)+g[b+k]*u+g[c+k]*v
      const y=mix(p,1)
      if(!top||top.y<y)top={y,rgb:[0,1,2].map(i=>mix(colors,i))}
    }
    return top
  }
}
function compare(high,low){
  const height=[],tint=[]
  let missing=0
  for(const z of [2.55,9.24,10.54,14.38,16.7])for(let i=0;i<181;i++){
    const x=-34.1+i*.041
    const a=high(x,z),b=low(x,z)
    if(!a||!b){missing++;continue}
    height.push(Math.abs(a.y-b.y))
    tint.push(a.rgb.reduce((s,v,j)=>s+Math.abs(v-b.rgb[j]),0)/3)
  }
  const stats=arr=>{
    arr.sort((a,b)=>a-b)
    return {mean:arr.reduce((a,b)=>a+b,0)/arr.length,p95:arr[Math.floor(arr.length*.95)],max:arr.at(-1)}
  }
  return {samples:height.length,missing,heightMetres:stats(height),linearRGB:stats(tint)}
}
const banks=[]
function check(data){
  const n=data.readUInt32LE(12),doc=JSON.parse(data.toString('utf8',20,20+n))
  const view=id=>{
    const a=doc.accessors[id],b=doc.bufferViews[a.bufferView]
    const C=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType]
    return new C(data.buffer,data.byteOffset+28+n+b.byteOffset,b.byteLength/C.BYTES_PER_ELEMENT)
  }
  // Water level y=0. Check the carved inlet on the seaward side, where
  // previously the parent crags moved but chips could remain in mid-air.
  const m=new Matrix4(),position=new Vector3(),q=new Quaternion(),s=new Vector3(),point=new Vector3()
  const loose=[]
  let tested=0
  for(const node of doc.nodes){
    const ext=node.extensions?.EXT_mesh_gpu_instancing?.attributes
    if(!ext)continue
    const {attributes,material}=doc.meshes[node.mesh].primitives[0]
    if(doc.materials[material].name!=='Rock')continue
    const t=view(ext.TRANSLATION),r=view(ext.ROTATION),scale=view(ext.SCALE)
    const vertices=view(attributes.POSITION)
    for(let i=0;i<t.length/3;i++){
      const x=t[3*i],z=t[3*i+2]
      if(x<-54||x>=-39||z<-30||z>26)continue
      m.compose(position.fromArray(t,3*i),q.fromArray(r,4*i),s.fromArray(scale,3*i))
      let low=Infinity
      for(let k=0;k<vertices.length;k+=3)low=Math.min(low,point.fromArray(vertices,k).applyMatrix4(m).y)
      if(low>0)loose.push({x,z,low})
      tested++
    }
  }
  const parts=[]
  for(const mesh of doc.meshes){
    const {attributes,material,indices}=mesh.primitives[0]
    if(doc.materials[material].name!=='Rock'||indices===undefined)continue
    const p=view(attributes.POSITION),box=new Box3().setFromArray(p)
    const {min,max}=box
    const uv=attributes.TEXCOORD_0===undefined?null:view(attributes.TEXCOORD_0)
    const type=uv&&uv[0]>=64&&uv[0]<66?'vein':
      min.x<-37&&min.x>-43&&max.x>-25&&min.z<=-28&&max.z>=26?'bank':
      min.x<=-103&&max.x>=-53&&max.x<=-49&&min.z<-110&&max.z<-54?'slope':null
    if(!type)continue
    if(type==='bank')banks.push(terrain(p,view(indices),view(attributes.COLOR_0)))
    parts.push({type,low:+min.y.toFixed(3),high:+max.y.toFixed(3),...inspect(p,view(indices))})
  }
  const count=parts.length,faces=parts.reduce((n,p)=>n+p.faces,0)
  const issues=parts.filter(p=>p.open||p.zeroArea||p.volume<=0||p.low>=0||p.high<=0).length
  return {hash:sha(data),count,faces,issues,shingle:{tested,loose},parts}
}
const result={full:check(readFileSync(file))}
if(manifest){
  const js=readFileSync(manifest,'utf8')
  const boot=JSON.parse(js.slice(js.indexOf('{'),js.lastIndexOf('}')+1))
  result.base=check(gunzipSync(Buffer.from(boot.gzip,'base64')))
  assert.equal(result.full.hash,boot.hash)
  assert.equal(result.base.hash,boot.baseHash)
  assert.equal(banks.length,2)
  result.transects=compare(...banks)
}
writeFileSync(out,JSON.stringify(result,null,2)+'\n')
if(manifest){
  console.log(result.transects)
  assert.equal(result.transects.missing,0)
}
for(const level of [result.full,result.base].filter(Boolean)){
  console.table(level.parts)
  assert.equal(level.count,26)
  assert.equal(level.issues,0)
  assert.ok(level.shingle.tested>0)
  if(!process.argv.includes('--report'))assert.deepEqual(level.shingle.loose,[])
}
