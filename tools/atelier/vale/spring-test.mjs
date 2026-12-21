// Inspect the actual tufa beds and water meshes in the exported GLB
// and the boot package. Heights use vertical rays at each outlet and
// impact point. The sea receives the last discharge at nominal level 0.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Box3} from 'three'
import assert from 'node:assert/strict'
import {inspect} from './solid.mjs'
import {basins,discharge} from './travertine.js'

const [file,out,manifest]=process.argv.slice(2)
const sha=b=>createHash('sha256').update(b).digest('hex')
const {jets}=discharge()
function project(parts,x,z){
  let h=-Infinity
  for(const {p,ix} of parts)for(let i=0;i<ix.length;i+=3){
    const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3
    const px=p[a],pz=p[a+2],u=p[b]-px,v=p[b+2]-pz,s=p[c]-px,t=p[c+2]-pz
    const det=u*t-v*s
    if(Math.abs(det)<1e-9)continue
    const l=((x-px)*t-(z-pz)*s)/det,m=((z-pz)*u-(x-px)*v)/det
    if(l>=-1e-6&&m>=-1e-6&&l+m<=1.000001){
      h=Math.max(h,p[a+1]*(1-l-m)+p[b+1]*l+p[c+1]*m)
    }
  }
  return h
}
function measure(buffer){
  const n=buffer.readUInt32LE(12),doc=JSON.parse(buffer.toString('utf8',20,20+n))
  const view=id=>{
    const a=doc.accessors[id],b=doc.bufferViews[a.bufferView]
    const C=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType]
    return new C(buffer.buffer,buffer.byteOffset+28+n+b.byteOffset,b.byteLength/C.BYTES_PER_ELEMENT)
  }
  const parts=[],stone=[],water=[],threads=[]
  for(const mesh of doc.meshes){
    const {attributes,indices,material}=mesh.primitives[0]
    const kind=doc.materials[material].name
    if(indices===undefined||!['Rock','Glacier'].includes(kind))continue
    const p=view(attributes.POSITION),ix=view(indices)
    const {min,max}=new Box3().setFromArray(p)
    if(min.x<32||max.x>49||min.z<-23||max.z>2||max.y>7.17||max.y<4)continue
    const type=kind==='Rock'?(max.y<5.69&&min.x>35&&min.z<-16?'headland':'rim'):
      attributes.TEXCOORD_0===undefined||Math.floor(view(attributes.TEXCOORD_0)[0])===80?'water':'jet'
    const geom={p,ix}
    if(type==='water')water.push(geom)
    else if(type==='jet')threads.push(geom)
    else stone.push(geom)
    parts.push({type,y:+max.y.toFixed(3),...inspect(p,ix)})
  }
  assert.equal(water.length,basins.length)
  assert.equal(stone.length,basins.length+1)
  assert.equal(threads.length,jets.reduce((n,j)=>n+Math.ceil(j.width/.079),0))
  const samples=[]
  for(const {from,to,flight,path,width,speed} of jets){
    let startMiss=0,endMiss=0,blocked=0,peak=0
    for(let i=-4;i<=4;i++){
      const side=width*i/8
      const [x,,z]=path(side,-.138/speed)
      const [a,y,b]=path(side,flight)
      const source=project(water,x,z),pool=to===-1?0:project(water,a,b)
      if(!Number.isFinite(source)||Math.abs(source-basins[from][0])>.024)startMiss++
      if(!Number.isFinite(pool)||Math.abs(pool-y)>.024)endMiss++
      else peak=Math.max(peak,Math.abs(pool-y))
      if(project(stone,a,b)>pool+.024)blocked++
    }
    samples.push({from,to,points:9,flight:+flight.toFixed(4),peak:+peak.toFixed(5),startMiss,endMiss,blocked})
  }
  const defects=parts.filter(x=>x.open||x.zeroArea||x.volume<=0)
  const misses=samples.reduce((n,s)=>n+s.startMiss+s.endMiss+s.blocked,0)
  // Probe independent meshes. Test each filament's actual entry and
  // exit vertices against the receiver of its parent stream. For mixed
  // LODs keep the path and the receiver at separately chosen resolutions.
  return {report:{hash:sha(buffer),solids:parts.length,faces:parts.reduce((n,r)=>n+r.faces,0),
    defects,misses,parts,samples},water,stone,threads}
}
function contacts(flow,receiver){
  const rows=[]
  for(const {p} of flow.threads){
    let source=0,tip=0
    for(let k=3;k<p.length;k+=3){
      if(p[k+1]>p[source+1])source=k
      if(p[k+1]<p[tip+1])tip=k
    }
    let best=Infinity,index=-1
    for(const [i,{px,pz}] of jets.entries()){
      const d=Math.hypot(px-p[source],pz-p[source+2])
      if(d<best){best=d;index=i}
    }
    const {from,to,h,level}=jets[index]
    // The highest crest can be in mid-air. Check every vertex against
    // the pool's top face where the actual filament enters the lip.
    let wet=0
    for(let k=0;k<p.length;k+=3){
      const sup=project(receiver.water,p[k],p[k+2])
      if(Number.isFinite(sup)&&Math.abs(sup-h)<.025&&sup>=p[k+1])wet++
    }
    const sink=to===-1?0:project(receiver.water,p[tip],p[tip+2])
    const depth=Number.isFinite(sink)?sink-p[tip+1]:null
    rows.push({index,from,to,h,level,depth,sourceMiss:!wet,
      dry:depth===null||depth<0||Math.abs(sink-level)>.025})
  }
  const depths=rows.filter(s=>s.depth!==null).map(s=>s.depth)
  return {streams:rows.length,low:Math.min(...depths),high:Math.max(...depths),
    misses:rows.filter(s=>s.dry||s.sourceMiss)}
}
const levels={full:measure(readFileSync(file))}
if(manifest){
  const js=readFileSync(manifest,'utf8')
  const boot=JSON.parse(js.slice(js.indexOf('{'),js.lastIndexOf('}')+1))
  levels.base=measure(gunzipSync(Buffer.from(boot.gzip,'base64')))
  assert.equal(levels.full.report.hash,boot.hash)
  assert.equal(levels.base.report.hash,boot.baseHash)
}
const report=Object.fromEntries(Object.entries(levels).map(([k,o])=>[k,o.report]))
const pairs=[]
for(const [flow,a] of Object.entries(levels)){
  for(const [receiver,b] of Object.entries(levels)){
    const z=contacts(a,b)
    console.log(flow,receiver,z.streams,z.low,z.high,z.misses.length)
    pairs.push({flow,receiver,...z})
  }
}
writeFileSync(out,JSON.stringify({...report,pairs},null,2)+'\n')
for(const [key,v] of Object.entries(report)){
  console.log(key,v.solids,v.faces,v.defects.length,v.misses)
  if(v.defects.length)console.table(v.defects.slice(0,4))
  if(v.misses)console.table(v.samples.filter(r=>r.startMiss+r.endMiss+r.blocked))
}
for(const pair of pairs)assert.equal(pair.misses.length,0)
for(const v of Object.values(report)){
  assert.equal(v.defects.length,0)
  assert.equal(v.misses,0)
}
