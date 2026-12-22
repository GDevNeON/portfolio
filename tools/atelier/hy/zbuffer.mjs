// Deterministic triangle rasterizer for geometry-only comparison of both published meshes.
// Integer pixel centres. Ignore vertex colours, compositor effects and atmospheric volumes.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import path from 'node:path'
const [folder,target]=process.argv.slice(2)
const meta=JSON.parse(await readFile(path.join(folder,'A01.mesh.json'),'utf8'))
const mesh=await readFile(path.join(folder,'A01.mesh'))
assert.equal(meta.geometryHash,createHash('sha256').update(mesh).digest('hex'))
await mkdir(target,{recursive:true})
const w=1920,h=476
const sub=(p,q)=>p.map((v,i)=>v-q[i])
const unit=a=>a.map(v=>v/Math.hypot(...a))
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const hits={}
// A diagnostic-only viewpoint, outside the short camera travel of the production shots.
const stress={...meta.cameras.front,eye:[20.5,0,43]}
for(const [key,cam] of Object.entries({...meta.cameras,stress})){
  const d=unit(sub(cam.center,cam.eye))
  const right=unit(cross(d,[0,0,1])), up=cross(right,d)
  const fx=w/(cam.right-cam.left),fy=h/(cam.top-cam.bottom)
  const depth=new Float32Array(w*h),index=new Int32Array(w*h),shade=new Uint8Array(w*h)
  const further=new Uint8Array(w*h),faceId=new Uint32Array(w*h)
  let base=0
  for(let pass=0;pass<2;pass++){
    for(const [i,obj] of meta.objects.entries()){
      if(pass && obj.sky)continue
      const n=obj.points
      const xyz=new Float32Array(mesh.buffer,mesh.byteOffset+obj.start,n*3)
      const faces=new Uint32Array(mesh.buffer,mesh.byteOffset+obj.start+n*16,obj.triangles*3)
      const screen=new Float64Array(n*3)
      for(let j=0;j<xyz.length;j+=3){
        const x=xyz[j]-cam.eye[0],y=xyz[j+1]-cam.eye[1],z=xyz[j+2]-cam.eye[2]
        const dist=x*d[0]+y*d[1]+z*d[2]
        if(dist<=cam.near || dist>=cam.far)continue
        screen[j]=((x*right[0]+y*right[1]+z*right[2])/dist-cam.left)*fx-.5
        screen[j+1]=(cam.top-(x*up[0]+y*up[1]+z*up[2])/dist)*fy-.5
        screen[j+2]=1/dist
      }
      for(let j=0;j<faces.length;j+=3){
        const a=faces[j]*3,b=faces[j+1]*3,c=faces[j+2]*3
        const xa=screen[a],ya=screen[a+1],za=screen[a+2],xb=screen[b],yb=screen[b+1],zb=screen[b+2]
        const xc=screen[c],yc=screen[c+1],zc=screen[c+2]
        if(!za || !zb || !zc)continue
        const left=Math.max(0,Math.ceil(Math.min(xa,xb,xc)-1e-6)),top=Math.max(0,Math.ceil(Math.min(ya,yb,yc)-1e-6))
        const end=Math.min(w-1,Math.floor(Math.max(xa,xb,xc)+1e-6)),bottom=Math.min(h-1,Math.floor(Math.max(ya,yb,yc)+1e-6))
        if(left>end||top>bottom)continue
        const abx=xb-xa,aby=yb-ya,acx=xc-xa,acy=yc-ya
        const det=abx*acy-acx*aby
        if(Math.abs(det)<1e-12)continue
        let gray=0
        if(!pass){
          const u=xyz[b]-xyz[a],v=xyz[b+1]-xyz[a+1],s=xyz[b+2]-xyz[a+2]
          const l=xyz[c]-xyz[a],m=xyz[c+1]-xyz[a+1],t=xyz[c+2]-xyz[a+2]
          const nx=v*t-s*m,ny=s*l-u*t,nz=u*m-v*l
          const sign=det<0?1:-1
          const lit=(-.55*nx-.58*ny+.60*nz)*sign/Math.sqrt(nx*nx+ny*ny+nz*nz)
          gray=obj.sky?45:Math.min(255,Math.round(65+180*Math.max(0,lit)))
        }
        for(let y=top;y<=bottom;y++)for(let x=left;x<=end;x++){
          const p=((x-xa)*acy-(y-ya)*acx)/det,q=((y-ya)*abx-(x-xa)*aby)/det
          if(p< -1e-6 || q< -1e-6 || p+q>1.000001)continue
          const k=y*w+x
          const z=1/(za+(zb-za)*p+(zc-za)*q)
          if(pass){
            // A deeper, separate non-sky object on the same sightline.
            if(index[k]!==i+1 && depth[k]>0 && z>1.1*depth[k])further[k]=1
          }else if(!depth[k]||z<depth[k]){
            depth[k]=z
            shade[k]=gray
            index[k]=i+1
            faceId[k]=base+1+j/3
          }
        }
      }
      base+=obj.triangles
    }
  }
  const prefix=path.join(target,key)
  const visible=new Set(faceId)
  visible.delete(0)
  hits[key]=visible.size
  for(const [name,data] of Object.entries({depth,index,shade,further}))
    await writeFile(prefix+'.'+name,Buffer.from(data.buffer))
  console.log(key,'pixels',depth.length,'uncovered',depth.filter(z=>z===0).length,'second surface',further.reduce((a,b)=>a+b,0))
}
await writeFile(path.join(target,'geometry.json'),JSON.stringify({width:w,height:h,hash:meta.geometryHash,cameras:meta.cameras,stress,visibleTriangles:hits,objects:meta.objects.map(({name,sky})=>({name,sky}))},null,2))
