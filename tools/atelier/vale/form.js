// Metres, Y up, right-handed. All helpers emit physical meshes or instances.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {scene,add,faces,flush,transform,batch,fb,noise,abs,sin,cos,ease,min,max,PI,color,clamp,surface,r,v} from '../realism/site.js'
export {T,scene,add,faces,flush,transform,batch,fb,noise,abs,sin,cos,ease,min,max,PI,color,clamp,surface,r,v}
export const tau=PI*2,unit=v(0,1,0)
const cache=new Map(),materials=new Map()
const shiny={Copper:[.34,.71],Glass:[.15,.28],Crystal:[.18,.13],Azure:[.22,.25],Foam:[.43,0],Glacier:[.31,.15],Glow:[.26,0],Shell:[.42,.2]}
const organic=['Grass','Leaves','Petal','Fin','Bark','Cloth']
export function mat(kind){
  if(!materials.has(kind)){
    const [roughness,metalness]=shiny[kind]??[.84,0]
    const m=new T.MeshStandardMaterial({name:kind,roughness,metalness,
      ...(!(kind in shiny)&&!organic.includes(kind)?surface:{}),
      side:organic.includes(kind)||kind==='Foam'?T.DoubleSide:T.FrontSide})
    if(kind==='Limestone')m.roughnessMap=surface.map
    materials.set(kind,m)
  }
  return materials.get(kind)
}
export const tone=(c,n=1)=>color(c).multiplyScalar(n)
export function cast(g,kind,c,p,scale=[1,1,1],angles=[0,0,0]){
  const a=Array.isArray(angles)?new T.Quaternion().setFromEuler(new T.Euler(angles[0]||0,angles[1]||0,angles[2]||0,'YXZ')):angles
  batch(g,mat(kind),new T.Matrix4().compose(v(...p),a,v(...scale)),color(c))
}
export function shape(key,build){
  if(!cache.has(key))cache.set(key,build())
  return cache.get(key)
}
export function block(kind,c,p,s,angles=[0,0,0],bevel=false){
  cast(shape(kind+'box'+bevel,()=>bevel?new RoundedBoxGeometry(1,1,1,1,.054):new T.BoxGeometry()),kind,c,p,s,angles)
}
export function oval(kind,c,p,s,angles=[0,0,0],n=16){
  cast(shape(kind+'oval'+n,()=>new T.SphereGeometry(1,n,Math.ceil(n*.65))),kind,c,p,s,angles)
}
export function column(kind,c,p,rad,h,ratio=1,n=32,angles=[0,0,0]){
  cast(shape(kind+'col'+n+'_'+ratio,()=>new T.CylinderGeometry(ratio,1,1,n)),kind,c,p,[rad,h,rad],angles)
}
export function rod(kind,c,p,q,rad,end=.8,n=8){
  const a=v(...p),b=v(...q),d=b.clone().sub(a),h=d.length()
  if(h<.00001)return
  column(kind,c,a.lerp(b,.5),rad,h+.001,end,n,new T.Quaternion().setFromUnitVectors(unit,d.normalize()))
}
export function wire(kind,c,pts,rad,n=6,closed=false){
  const curve=new T.CatmullRomCurve3(pts.map(p=>v(...p)),closed)
  const g=new T.TubeGeometry(curve,Math.max(12,pts.length*4),rad,n,closed)
  cast(g,kind,c,[0,0,0])
}
export function torus(kind,c,p,rad,thick,angles=[PI/2,0,0],n=48){
  const ratio=Number((thick/rad).toFixed(5))
  cast(shape(kind+'ring'+ratio+'_'+n,()=>new T.TorusGeometry(1,ratio,8,n)),kind,c,p,[rad,rad,rad],angles)
}
export function lathe(kind,c,p,profile,segments=48,angles=[0,0,0]){
  const g=shape(kind+'lathe'+JSON.stringify(profile)+segments,()=>new T.LatheGeometry(profile.map(t=>new T.Vector2(...t)),segments))
  cast(g,kind,c,p,[1,1,1],angles)
}
// Closed longitudinal loft with individual pole vertices. Rings run in the
// x,z plane, from base to tip. Each row can twist, drift or change section.
export function loft(rows,n,sample){
  const p=[],cs=[],ix=[],uv=[]
  for(let j=0;j<=rows;j++){
    const pole=j===0||j===rows
    for(let i=0;i<(pole?1:n);i++){
      const t=j/rows,a=tau*i/n
      const [x,y,z,c]=sample(t,a,pole,j,i)
      p.push(x,y,z);cs.push(...color(c));uv.push(i/n,t)
      if(pole)continue
      const k=1+(j-1)*n+i,l=1+(j-1)*n+(i+1)%n
      if(j===1)ix.push(0,k,l)
      else ix.push(k-n,k,l,l,l-n,k-n)
      if(j===rows-1)ix.push(k,1+(rows-1)*n,l)
    }
  }
  const g=faces(p,cs,ix)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return g
}
// Heavily bedded, irregular stone. Shared closed surfaces with a varied
// outline and a local fracture field. Details do not depend on any camera.
export function crag(seed,res=4,hard=.57){
  return shape('crag'+[seed,res,hard],()=>{
    const raw=new T.IcosahedronGeometry(1,res)
    const f=raw.attributes.position
    const pow=t=>Math.sign(t)*Math.pow(abs(t),hard)
    for(let i=0;i<f.count;i++){
      const x=f.getX(i),y=f.getY(i),z=f.getZ(i)
      const w=y+.17*x+.07*z
      const t=seed*9.71,grain=fb(t+.73*x+z*1.11,w*3.7)
      const cleave=.039*sin(w*21+fb(z,t+x))+.045*noise(x*6,z*8+w*5)
      const d=.97+grain*.117+cleave
      f.setXYZ(i,pow(x)*d+.17*w,pow(w)*(.94+.099*fb(x*2+t,z*2))+.043*grain,pow(z)*d-.11*w)
    }
    const g=mergeVertices(raw)
    g.computeVertexNormals()
    return g
  })
}
export function stoneAt(c,p,s,angles=[0,0,0],res=4,seed=0){
  cast(crag(seed,res),'Rock',c,p,s,angles)
}
export function ground(kind,x0,z0,x1,z1,nx,nz,fn){
  const p=[],cs=[],uv=[],ix=[]
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=x0+(x1-x0)*i/nx,z=z0+(z1-z0)*j/nz
    const [y,c]=fn(x,z)
    p.push(x,y,z);cs.push(...color(c));uv.push(x/3,z/3)
    if(i&&j){
      const n=j*(nx+1)+i
      ix.push(n-nx-2,n-1,n,n-nx-2,n,n-nx-1)
    }
  }
  const g=faces(p,cs,ix)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return add(g,mat(kind))
}
