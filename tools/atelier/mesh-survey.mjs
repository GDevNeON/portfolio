// Forensic measurements on the exact triangle buffers supplied to WebGL.
// Shape ratios flag regions to inspect; slender blades, cables etc. are often intentional.
import {readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

function examine(bytes,o,eye){
  const xyz=new Float32Array(bytes.buffer,bytes.byteOffset+o.start,o.points*3)
  const ix=new Uint32Array(bytes.buffer,bytes.byteOffset+o.start+o.points*16,o.triangles*3)
  const low=[Infinity,Infinity,Infinity], high=low.map(x=>-x)
  let area=0,thinArea=0,thin=0,collapsed=0,radial=0,radialArea=0,maxLength=0
  for(let i=0;i<xyz.length;i++) {
    low[i%3]=Math.min(low[i%3],xyz[i])
    high[i%3]=Math.max(high[i%3],xyz[i])
  }
  for(let i=0;i<ix.length;i+=3){
    const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2]
    const x=xyz[a],y=xyz[a+1],z=xyz[a+2]
    const u=xyz[b]-x,v=xyz[b+1]-y,w=xyz[b+2]-z
    const l=xyz[c]-x,m=xyz[c+1]-y,n=xyz[c+2]-z
    const nx=v*n-w*m, ny=w*l-u*n, nz=u*m-v*l
    const twice=Math.sqrt(nx*nx+ny*ny+nz*nz)
    if(!twice){collapsed++;continue}
    const length2=Math.max(u*u+v*v+w*w,l*l+m*m+n*n,(u-l)**2+(v-m)**2+(w-n)**2)
    maxLength=Math.max(maxLength,Math.sqrt(length2))
    area+=twice
    if(length2>twice*20){thin++;thinArea+=twice}
    const dx=x+(u+l)/3-eye[0],dy=y+(v+m)/3-eye[1],dz=z+(w+n)/3-eye[2]
    const r=Math.sqrt(dx*dx+dy*dy+dz*dz)
    if(Math.abs(nx*dx+ny*dy+nz*dz)<.02*r*twice){radial++;radialArea+=twice}
  }
  assert.ok(Number.isFinite(area))
  const rnd=x=>Number(x.toFixed(4))
  const pct=a=>area?rnd(a*100/area):null
  return {name:o.name,sky:o.sky,triangles:o.triangles,collapsed,thin,thinAreaPct:pct(thinArea),
    edgeOn:radial,edgeOnAreaPct:pct(radialArea),maxEdge:rnd(maxLength),bounds:[low.map(rnd),high.map(rnd)]}
}
const [, ,input,output,only]=process.argv
if(only) assert.match(only,/^A0[1-9]$/)
const rows=[]
for(let k=1;k<=9;k++){
  const id='A0'+k
  if(only && only!==id)continue
  const root=path.join(input,id+'.mesh')
  const index=JSON.parse(await readFile(root+'.json','utf8'))
  const data=await readFile(root)
  assert.equal(index.geometryHash,createHash('sha256').update(data).digest('hex'))
  const objects=index.objects.map(o=>examine(data,o,index.cameras.front.eye))
  const total=key=>objects.filter(o=>!o.sky).reduce((sum,o)=>sum+o[key],0)
  const cameras=Object.entries(index.cameras).map(([name,{near,far}])=>({name,near,far,ratio:Math.round(far/near)}))
  rows.push({id,geometryHash:index.geometryHash,cameras,allExceptSky:{triangles:total('triangles'),thin:total('thin'),collapsed:total('collapsed'),edgeOn:total('edgeOn')},objects})
  console.log(id,total('triangles'),total('thin'),total('collapsed'),total('edgeOn'))
}
await writeFile(output,JSON.stringify({definition:'World positions. thin = longest edge / least altitude > 20, collapsed = zero cross product. edgeOn = abs(dot(unit face normal, unit direction from original eye to centroid)) < 0.02. Counts overlap. No visibility culling. These are inspection flags, not error counts.',rows},null,2)+'\n')
