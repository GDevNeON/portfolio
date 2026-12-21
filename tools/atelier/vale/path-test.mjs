// Verify the actual unsimplified and boot meshes independently. Every probe
// is generated from a centre strip vertex of the full GLB. Test both LODs of
// the track against both terrain levels, including mixed loading states.
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const sha=b=>createHash('sha256').update(b).digest('hex')
const [file,folder,out,mode]=process.argv.slice(2)
const full=readFileSync(file),js=readFileSync(join(folder,'data.js'),'utf8')
const {hash,baseHash,gzip}=JSON.parse(js.slice(js.indexOf('{'),js.lastIndexOf('}')+1))
const base=gunzipSync(Buffer.from(gzip,'base64'))
assert.equal(sha(full),hash)
assert.equal(sha(base),baseHash)
const points=[]
function meshes(data){
  const len=data.readUInt32LE(12),doc=JSON.parse(data.toString('utf8',20,20+len))
  const get=i=>{
    const a=doc.accessors[i],view=doc.bufferViews[a.bufferView]
    const C=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType]
    return new C(data.buffer,data.byteOffset+28+len+view.byteOffset,view.byteLength/C.BYTES_PER_ELEMENT)
  }
  const trail=[],land=[]
  for(const mesh of doc.meshes){
    const {attributes:a,material,indices}=mesh.primitives[0]
    const kind=doc.materials[material].name
    if(kind!=='Land'&&kind!=='Limestone')continue
    const p=get(a.POSITION)
    if(kind==='Limestone'){
      if(a.TEXCOORD_0===undefined||a.COLOR_0===undefined||p.length<60)continue
      const uv=get(a.TEXCOORD_0)
      if(p[1]<6||p[2]>0||p[0]>25)continue
      trail.push({p,ix:get(indices)})
      if(data===full){
        assert.equal(p.length%30,0)
        assert.ok(uv[0]<-.5&&uv[18]>.5)
        for(let j=0;j<p.length;j+=30)for(const i of [3,5,7])points.push([p[j+3*i],p[j+3*i+2]])
      }
    }else land.push({p,ix:get(indices)})
  }
  assert.ok(trail.length&&land.length)
  return {trail,land}
}
// Bin projected triangles by metre. Evaluate barycentrics in XZ space.
function elevations(parts){
  const Y=points.map(()=>-Infinity),bins=new Map()
  const id=(x,z)=>x+256*z
  points.forEach(([x,z],j)=>{
    const key=id(Math.floor(x),Math.floor(z))
    if(!bins.has(key))bins.set(key,[])
    bins.get(key).push(j)
  })
  for(const {p,ix} of parts)for(let j=0;j<ix.length;j+=3){
    const a=3*ix[j],b=3*ix[j+1],c=3*ix[j+2]
    const x=p[a],z=p[a+2],x1=p[b],z1=p[b+2],x2=p[c],z2=p[c+2]
    if(Math.max(x,x1,x2)<-3||Math.min(x,x1,x2)>25||Math.max(z,z1,z2)<-103||Math.min(z,z1,z2)>0)continue
    const dx=x1-x,dz=z1-z,ex=x2-x,ez=z2-z,D=dx*ez-ex*dz
    if(Math.abs(D)<1e-10)continue
    for(let k=Math.floor(Math.min(x,x1,x2));k<=Math.max(x,x1,x2);k++)
      for(let l=Math.floor(Math.min(z,z1,z2));l<=Math.max(z,z1,z2);l++){
        for(const at of bins.get(id(k,l))??[]){
          const [s,t]=points[at]
          const u=((s-x)*ez-(t-z)*ex)/D,v=((t-z)*dx-(s-x)*dz)/D
          if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)
            Y[at]=Math.max(Y[at],p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]))
        }
      }
  }
  return Y
}
const surfaces={full:meshes(full),base:meshes(base)}
for(const level of Object.values(surfaces))for(const k of ['land','trail'])level[k]=elevations(level[k])
const probes=points.length
assert.ok(probes>1500)
const results=[]
for(const road of ['full','base'])for(const terrain of ['full','base']){
  const gap=surfaces[road].trail.map((h,i)=>h-surfaces[terrain].land[i])
  const valid=gap.filter(Number.isFinite)
  results.push({road,terrain,probes,missing:probes-valid.length,buried:valid.filter(x=>x<=0).length,
    min:Math.min(...valid),max:Math.max(...valid)})
}
console.table(results)
writeFileSync(out,JSON.stringify({hash,baseHash,results},null,2)+'\n')
if(mode!=='--report')for(const r of results)assert.equal(r.missing+r.buried,0)
