import * as T from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {batch,transform,r,color,v,fb,noise,river,height,add,faces,PI,sin,cos,abs,min,clamp,surface} from './site.js'

function boulder(){
  const g=new T.IcosahedronGeometry(1,4)
  const xyz=g.attributes.position
  const seed=r(1,80)
  for(let i=0;i<xyz.count;i++){
    const a=v().fromBufferAttribute(xyz,i)
    const f=1+.15*fb(seed+a.x*1.3+a.z*.83,a.y*1.87+a.z)
    const k=n=>Math.sign(n)*Math.pow(abs(n),.76)
    xyz.setXYZ(i,k(a.x)*f,k(a.y)*f+.17*a.x,k(a.z)*f)
  }
  const merged=mergeVertices(g)
  merged.computeVertexNormals()
  return merged
}
function pine(){
  const verts=[],tints=[]
  const leaf=(p,q,s,c)=>{
    verts.push(...p,...q,...s)
    for(const h of [.56,1.03,.94])tints.push(c.r*h,c.g*h,c.b*h)
  }
  for(let j=0;j<98;j++){
    const y=.105+.882*(j/98),a=j*2.399+r(-.13,.13)
    const radial=.199*(1-y)**.74*r(.72,1.15),depth=(1-y)*.135
    const dir=v(cos(a),0,sin(a)),side=v(-sin(a),0,cos(a))
    const base=v(0,y,0),tip=base.clone().addScaledVector(dir,radial)
    tip.y-=depth*r(.25,1)
    const c=color('#45633a').multiplyScalar((.48+y*.7)*r(.5,1.64))
    for(let i=0;i<7;i++){
      const u=i/7,p=base.clone().lerp(tip,u)
      const q=p.clone().addScaledVector(side,(1-u)*radial*r(.15,.53)*(i%2?1:-1)).addScaledVector(dir,radial*r(.18,.43))
      q.y+=r(-.024,.026)
      const s=p.clone().addScaledVector(dir,radial*.27);s.y+=r(.003,.018)
      leaf(p,q,s,c)
      const m=q.clone().addScaledVector(side,r(-.009,.009));m.y-=r(.004,.015)
      leaf(s,q,m,c)
    }
  }
  return faces(verts,tints)
}
export function plants(pads){
  const free=(x,z,s)=>!(abs(z)<2.42+s&&abs(x)<20+s)&&!pads.some(t=>abs(t.x-x)<t.w/2+s&&abs(t.z-z)<t.d/2+s)
  const rocks=Array.from({length:5},boulder)
  const granite=new T.MeshStandardMaterial({...surface,roughness:.78})
  for(let i=0;i<1990;i++){
    const z=r(-47,40),bank=i%2?1:-1
    const x=river(z)+bank*(6.2+r(-2,2)+r()**3*15)
    const y=height(x,z)
    if(y<-.63||!free(x,z,.42))continue
    const size=.036+r()**3*(y>1.4?.96:.54)
    const tint=color('#9e9282').lerp(color('#42453b'),r()).multiplyScalar(y<.21?.46:1)
    batch(rocks[i%5],granite,transform(x,y-.04,z,size,size*r(.44,.96),size*r(.71,1.52),r(-.35,.35),r(0,6.28),r(-.32,.35)),tint)
  }
  const trees=Array.from({length:4},pine),stem=new T.CylinderGeometry(.009,.019,1,8)
  const leafMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.95})
  const bark=new T.MeshStandardMaterial({color:'#49352a',roughness:.87})
  for(let i=0;i<1280;i++){
    const z=r(-85,65),x=r(-66,66),y=height(x,z)
    if(!free(x,z,1.4)||y<1.45||abs(x-river(z))<10||noise(.084*x,.084*z)<-.4 || (z>7 && z<31 && x<12 && x>-11))continue
    const h=r(4,13)*min(1,.57+y/13)
    const hue=color('#f3fff7').lerp(color('#899b7e'),r()).multiplyScalar(r(.54,1.27))
    batch(trees[i%4],leafMat,transform(x,y-.27,z,h,h,h,0,r(0,PI)),hue)
    batch(stem,bark,transform(x,y+h*.38-.55,z,h,h*.9,h),hue)
  }
  const cells=new Map()
  for(let j=0;j<42000;j++){
    const z=r(-30,28),x=river(z)+(j%2?1:-1)*r(5.3,14.6)
    const level=height(x,z)
    if(level<.13||!free(x,z,.14)||noise(x*1.5,z*1.5)<-.35)continue
    const key=Math.floor(x/18)*100+Math.floor(z/15)
    if(!cells.has(key))cells.set(key,{pts:[],cs:[],idx:[]})
    const {pts,cs,idx}=cells.get(key)
    const m=clamp(.55+fb(x*.5,z*.5)*.47)
    const c=color('#556125').lerp(color('#b6a444'),m).multiplyScalar(r(.53,1.42))
    const h=r(.11,.46)
    for(let k=0;k<4;k++){
      const a=r(0,PI*2),lx=cos(a),lz=sin(a)
      const u=x+.05*lx,w=z+.05*lz,dx=.018*lz,dz=-.018*lx
      const y=height(u,w)-.038,b=h*r(.52,1.1),base=pts.length/3
      pts.push(u-dx,y,w-dz,u+dx,y,w+dz,u+.055*lx-dx*.6,y+b*.67,w+.055*lz-dz*.6,
        u+.055*lx+dx*.6,y+b*.67,w+.055*lz+dz*.6,u+.19*lx+.034,y+b,w+.19*lz)
      for(const val of [.21,.21,.8,.8,1.4])cs.push(c.r*val,c.g*val,c.b*val)
      idx.push(base,base+1,base+2,base+2,base+1,base+3,base+2,base+3,base+4)
    }
  }
  const meadow=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91})
  let grassBlades=0
  for(const {pts,cs,idx} of cells.values()){
    add(faces(pts,cs,idx),meadow)
    grassBlades+=pts.length/15
  }
  return {grassBlades}
}
