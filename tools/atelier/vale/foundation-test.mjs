// Test the interior of each house pad at 25 verticals on a five-by-five
// grid. The central footprint can be supported by multiple shelves. Do
// not extrapolate from this test to every overhang or building contact.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {Box3} from 'three'
const [file,out,other]=process.argv.slice(2)
const sha=b=>createHash('sha256').update(b).digest('hex')
function parse(data){
  const n=data.readUInt32LE(12),doc=JSON.parse(data.toString('utf8',20,20+n))
  const array=id=>{
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
    const C=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType]
    return new C(data.buffer,data.byteOffset+28+n+v.byteOffset,v.byteLength/C.BYTES_PER_ELEMENT)
  }
  const pad=[],island=[]
  for(const o of doc.nodes){
    const {attributes:a,material,indices}=doc.meshes[o.mesh].primitives[0]
    const kind=doc.materials[material].name
    if(kind!=='Rock'||a.TEXCOORD_0===undefined||indices===undefined)continue
    const p=array(a.POSITION),ix=array(indices)
    if(Math.floor(array(a.TEXCOORD_0)[0])!==84)continue
    const {min,max}=new Box3().setFromArray(p)
    if(max.z<-7||min.z>16||min.x>45||max.x<36||max.y<11)continue
    const m={p,ix,min,max}
    if(min.y>10)pad.push(m)
    else island.push(m)
  }
  pad.sort((a,b)=>a.max.z-b.max.z)
  return {hash:sha(data),pad,island}
}
function heightRange(meshes,x,z){
  const hits=[]
  for(const {min,max,p,ix} of meshes){
    if(x<min.x||z<min.z||x>max.x||z>max.z)continue
    const heights=[]
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3
      const px=p[a],pz=p[a+2],u=p[b]-px,v=p[b+2]-pz,s=p[c]-px,t=p[c+2]-pz
      const det=u*t-v*s
      if(Math.abs(det)<1e-10)continue
      const l=((x-px)*t-(z-pz)*s)/det,m=((z-pz)*u-(x-px)*v)/det
      if(l>=-1e-9&&m>=-1e-9&&l+m<=1.000000001)heights.push(p[a+1]*(1-l-m)+p[b+1]*l+p[c+1]*m)
    }
    if(heights.length>=2)hits.push(heights.sort((a,b)=>a-b))
  }
  return hits
}
function measure(step,stone){
  const results=[]
  for(const [j,p] of step.pad.entries()){
    const {min:a,max:b}=p
    let inside=0,total=0,above=0,low=Infinity,high=-Infinity
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
      const x=(a.x+b.x)/2+(b.x-a.x)*dx*.094
      const z=(a.z+b.z)/2+(b.z-a.z)*dz*.094
      const base=heightRange([p],x,z)[0]
      if(!base)continue
      total++
      const hits=heightRange(stone.island,x,z)
      if(!hits.length)continue
      above++
      // The largest vertical overlap among adjacent pieces of cliff.
      // Require one continuous interior interval on each receiver.
      let depth=-Infinity
      for(const surface of hits)for(let i=0;i+1<surface.length;i+=2){
        depth=Math.max(depth,Math.min(surface[i+1],base[1])-Math.max(surface[i],base[0]))
      }
      if(depth>0)inside++
      low=Math.min(depth,low)
      high=Math.max(depth,high)
    }
    results.push({id:j,total,above,inside,low,high})
  }
  return results
}
const levels={full:parse(readFileSync(file))}
if(other){
  const js=readFileSync(other,'utf8')
  const boot=JSON.parse(js.slice(js.indexOf('{'),js.lastIndexOf('}')+1))
  levels.base=parse(gunzipSync(Buffer.from(boot.gzip,'base64')))
  assert.equal(levels.full.hash,boot.hash)
  assert.equal(levels.base.hash,boot.baseHash)
}
const runs=[]
for(const [floor,f] of Object.entries(levels))for(const [cliff,c] of Object.entries(levels)){
  const tests=measure(f,c)
  console.log(floor,cliff,f.pad.length,c.island.length)
  console.log(tests.map(t=>t.inside),Math.min(...tests.map(t=>t.low)))
  runs.push({floor,cliff,tests})
}
writeFileSync(out,JSON.stringify({hash:levels.full.hash,baseHash:levels.base?.hash,runs},null,2)+'\n')
for(const {tests} of runs){
  assert.equal(tests.length,7)
  for(const t of tests)assert.ok(t.low>0&&t.inside===25)
}
