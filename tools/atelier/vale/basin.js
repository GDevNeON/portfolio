import * as T from 'three'
import {add,faces,fb,noise,sin,cos,abs,min,max,ease,clamp,color,surface} from '../realism/site.js'

// World-space drainage, distances in metres. A second channel crosses below
// the gate. The upstream river bends past the citadel and out through the pass.
export function west(z){
  return -12-10*sin(.036*z+.85)-.052*z+9*sin(.012*z)
}
export function east(z){
  return 39-.21*z+2.65*sin(.042*z+.38)+.127*min(0,z+129)
}
const gauss=(x,z)=>Math.exp(-x*x-z*z)
export function banks(x,z){
  const fork=west(z),gorge=east(z)
  const a=abs(x-fork)-9.8-3*cos(.061*z)-4.6*sin(.027*z-.32)
  const b=abs(x-gorge)-10.9-2.1*sin(.068*z+.17)-15*gauss((z+101)/23,0)
  const lake=Math.hypot((x-1)*.67,(z+94)*.405)-25
  const arms=min(a,b,lake,Math.hypot(x+16,(z+15)*.51)-7,Math.hypot((x+4)*.82,z-14)-14)
  const lip=arms+1.24*fb(.117*x,.085*z)+.34*noise(x*.71,z*.58)+3.7*fb(x*.048,z*.049)
  const gate=Math.hypot((x-54)*.91,(z-5)*.83)-7.91
  return min(lip,gate+2.45)
}
export const road=z=>14.5+4.52*sin(z*.091)-.072*z+14.7*ease((-z-63)/37)
export function bed(x,z){
  const a=banks(x,z)
  const relief=fb(.077*x,.064*z),grain=noise(.75*x,.82*z)
  const rim=abs(fb(.021*x+15,.029*z))
  const high=8.73+1.78*rim+.71*relief+.09*grain
  const slab=ease((a+.76+.14*grain)/2.53)
  const shoal=-3.36+1.83*ease((a+9)/6.8)+.51*relief+.16*grain
  let y=shoal+slab*(high-shoal)
  const u=ease((a-1.5)/7)
  y+=u*(1.23*fb(.097*x,.11*z)+.81*fb(.013*x,.042*z)+.15*noise(.71*x,.45*z))
  const fore=gauss((x-15)/12,(z-6)/19)
  y-=3.3*fore*slab
  const path=ease((2.7-abs(x-road(z)))/1.66)*ease((a-1.3)/3)
  y=y*(1-.59*path)+path*.59*(high-.91)
  const city=ease((24-Math.hypot(x+44,z+211))/5)
  y=y*(1-city)+city*(11.09+.24*relief)
  const gate=Math.hypot((x-56)*.94,(z-3)*.83)
  const ledge=ease((20-gate+1.53*relief)/5.1)
  y=y*(1-ledge)+ledge*(17.32+.66*relief+.12*grain)
  const plain=ease((gate-7.7)/4.6)
  y=17.81*(1-plain)+y*plain
  // Follow the actual curved stair centreline. The floor under each
  // tread must stay below its nosing right down to the landing.
  const ca=cos(.66),sa=sin(.66)
  const px=(x-56.8)*ca+(z-7)*sa-9.46
  const pz=-(x-56.8)*sa+(z-7)*ca-10.67
  const turn=Math.atan2(pz,-px)
  const across=Math.abs(Math.hypot(px,pz)-9.46)
  const stair=ease((3.34-across)/1.14)*ease((turn+.091)/.148)*ease((1.58-turn)/.28)
  const under=17.39-4.51*max(0,turn)
  y+=stair*(min(under,y)-y)
  const landing=ease((4.61-Math.hypot(x-50.1,z-27.1))/1.86)
  y+=(12.04-y)*landing
  // Keep the channel open to the sea. Long slopes vary with lithology.
  const distance=Math.hypot(x*.96,z*.64)
  const base=ease((distance-104)/164)*ease((a-4)/21)
  const stratum=fb(.009*x,.013*z)
  const ravine=Math.abs(fb(.022*x-.002*z,.017*z))
  const rock=1.4+9*stratum+13*ravine+1.4*relief
  y+=base*max(.3,rock)
  return y
}
const hues=['#334764','#817786','#b69575','#f6d609','#a49f06','#8d7620','#345729','#377d87'].map(color)
export function landscape(){
  const line=(low,mid,high,end)=>{
    const q=[]
    for(let x=low;x<end;){
      q.push(x)
      const gap=max(0,mid-x,x-high)
      x+=.385+min(6.46,gap*.039)
    }
    q.push(end)
    return q
  }
  const xs=line(-780,-51,89,780),zs=line(-820,-132,47,600)
  const w=xs.length,h=zs.length
  const ys=new Float32Array(w*h)
  const values=new Float32Array(w*h*3)
  const grads=new Float32Array(w*h*3)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)ys[j*w+i]=bed(xs[i],zs[j])
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=xs[i],z=zs[j],index=j*w+i,y=ys[index]
    const l=max(0,i-1),r=min(i+1,w-1),b=max(0,j-1),t=min(j+1,h-1)
    const dx=(ys[j*w+r]-ys[j*w+l])/(xs[r]-xs[l])
    const dz=(ys[t*w+i]-ys[b*w+i])/(zs[t]-zs[b])
    const slope=Math.hypot(dx,dz)
    const k=1/Math.hypot(slope,1)
    grads.set([-dx*k,k,-dz*k],index*3)
    const cut=fb(.17*x,.095*z),patch=fb(.043*x,.04*z)
    const c=hues[4].clone().lerp(hues[3],clamp(.47-.77*patch+.63*cut))
    c.lerp(hues[6],ease((patch-.22)*1.18)*.83)
    c.lerp(hues[5],ease((cut-.29)*1.5)*.65)
    c.lerp(hues[1],ease((slope-1.55-.22*patch)*.73))
    c.lerp(hues[2],ease((slope-1.08)*2)*.37*ease(.49+.82*cut))
    const trail=ease((1.16-abs(x-road(z))+.31*cut)/.59)*ease((z+110)/7)*ease((37-z)/5)
    c.lerp(color('#ffdfa1'),trail*.94)
    c.lerp(color('#405273'),ease((-x-32+cut*9)/18)*.94)
    c.lerp(hues[0],1-ease((y-1.8)/5.9))
    c.lerp(hues[7],1-ease((y+1.3)/2.6))
    c.multiplyScalar(.86+.18*noise(x*1.1,z*1.27)+.086*cut)
    values.set(c.toArray(),index*3)
  }
  const land=new T.MeshStandardMaterial({name:'Land',vertexColors:true,...surface,roughness:.86})
  for(let j=0;j<h-1;j+=144)for(let i=0;i<w-1;i+=144){
    const nx=min(145,w-i),nz=min(145,h-j)
    const p=[],c=[],uv=[],ns=[],indices=[]
    for(let a=0;a<nz;a++)for(let b=0;b<nx;b++){
      const id=(j+a)*w+i+b,x=xs[i+b],z=zs[j+a],u=id*3
      p.push(x,ys[id],z);uv.push(x/3.4,z/3.4)
      c.push(values[u],values[u+1],values[u+2])
      ns.push(grads[u],grads[u+1],grads[u+2])
      const n=a*nx+b
      if(a&&b)indices.push(n-nx-1,n-1,n,n-nx-1,n,n-nx)
    }
    const g=faces(p,c,indices,false)
    g.setAttribute('normal',new T.Float32BufferAttribute(ns,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    add(g,land)
  }
  return {xSamples:w,zSamples:h,triangles:2*(w-1)*(h-1),maxLocalStep:.385}
}
