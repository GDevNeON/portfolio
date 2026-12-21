import * as T from 'three'
import {add,faces,fb,noise,sin,cos,abs,min,max,ease,clamp,color,surface} from '../realism/site.js'

// World-space drainage, distances in metres. A second channel crosses below
// the gate. The upstream river bends past the citadel and out through the pass.
export function west(z){
  return -14-8*sin(.032*z+.66)-.063*z+3*sin(.012*z)
}
export function east(z){
  return 37-.221*z+2.65*sin(.042*z+.38)+.127*min(0,z+129)
}
const gauss=(x,z)=>Math.exp(-x*x-z*z)
export function banks(x,z){
  const fork=west(z),gorge=east(z)
  const a=abs(x-fork)-10.6-3*cos(.061*z)-4.6*sin(.027*z-.32)
  const b=abs(x-gorge)-12.2-2.1*sin(.068*z+.17)-14.5*gauss((z+101)/23,0)
  const lake=Math.hypot((x+4)*1.32,(z+99)*.412)-28
  const arms=min(a,b,lake,Math.hypot(x+15,(z+15)*.51)-12.9,Math.hypot((x+13)*.92,z-14)-12, x+47-.029*z, Math.hypot((x+34)*1.18,(z+84)*.4)-20)
  const bay=Math.hypot((x-47.2+.284*(z+38))*.97,(z+38)*.31)-12.7
  const lip=min(arms,bay)+1.24*fb(.117*x,.085*z)+.34*noise(x*.71,z*.58)+3.7*fb(x*.048,z*.049)
  // A low spur interrupts the western shore between the dark blades
  // and the two pools. Preserve the river mouth below the lower fall.
  const spur=1-Math.hypot((x+57+.38*(z+103))/18,(z+103)/34)
  const gate=Math.hypot((x-54)*.91,(z-5)*.83)-7.91
  const bend=x+45.7-.033*(z+102)-6.18*ease((z+117)/26)+1.82*sin(.126*z)
  const channel=Math.hypot(bend,(z+108)*.288)-13.48+.85*fb(x*.113,z*.116)
  return min(max(lip,spur*21+1.7*fb(.12*x,.06*z)),gate+2.45,channel)
}
export const road=z=>12.3+5.8*sin(z*.195+.86)-.077*z+18.4*ease((-z-67)/34)
// Inverse of the court axis. The same clearance is used by terrain,
// loose rocks and the staircase, including the bottom turn.
export function stairs(x,z){
  const ca=cos(1.035),sa=sin(1.035)
  const px=(x-57.15)*ca+(z-6.7)*sa-9.46
  const pz=-(x-57.15)*sa+(z-6.7)*ca-10.67
  return {turn:Math.atan2(pz,-px),across:abs(Math.hypot(px,pz)-9.46)}
}
export function bed(x,z){
  const a=banks(x,z)
  const relief=fb(.077*x,.064*z),grain=noise(.75*x,.82*z)
  const rim=abs(fb(.021*x+15,.029*z))
  const high=10.18+1.26*rim+.43*relief+.066*grain
  const slab=ease((a+.76+.14*grain)/1.91)
  const shoal=-3.36+1.83*ease((a+9)/6.8)+.51*relief+.16*grain
  let y=shoal+slab*(high-shoal)
  const u=ease((a-1.5)/7)
  y+=u*(.42*fb(.097*x,.11*z)+.32*fb(.013*x,.042*z)+.09*noise(.71*x,.45*z))
  const fore=gauss((x-15)/12,(z-6)/19)
  y-=.88*fore*slab
  y+=slab*gauss((x-8)/13,(z+26)/13)*1.37
  const path=ease((1.9-abs(x-road(z)))/1.66)*ease((a-1.3)/3)
  y=y*(1-.29*path)+path*.29*(high-.22)
  const city=ease((24-Math.hypot(x+44,z+211))/5)
  y=y*(1-city)+city*(9.41+.24*relief)
  const gate=Math.hypot((x-56)*.94,(z-3)*.83)
  const ledge=ease((17.5-gate+2.13*relief)/5.1)
  y=y*(1-ledge)+ledge*(17.32+.35*relief+.12*grain)
  const plain=ease((gate-7.7)/4.6)
  y=16.68*(1-plain)+y*plain
  // Follow the actual curved stair centreline. The floor under each
  // tread must stay below its nosing right down to the landing.
  const {turn,across}=stairs(x,z)
  const stair=ease((4.02-across)/1.14)*ease((turn+.091)/.148)*ease((1.58-turn)/.28)
  const under=16.66-3.46*max(0,turn)
  y+=stair*(min(under,y)-y)
  const landing=ease((4.61-Math.hypot(x-43.6,z-22.75))/1.86)
  y+=(12.57-y)*landing
  // Keep the channel open to the sea. Long slopes vary with lithology.
  const distance=Math.hypot(x*.96,z*.64)
  const base=ease((distance-104)/164)*ease((a-4)/21)
  const stratum=fb(.009*x,.013*z)
  const ravine=Math.abs(fb(.022*x-.002*z,.017*z))
  const rock=.6+3*stratum+3.5*ravine+.62*relief
  y+=base*max(.3,rock)
  y+=slab*gauss((x+65)/24,(z+121)/42)*(.31+2.51*stratum+1.17*relief)
  y-=slab*6.85*ease((-x-25)/19)*ease((z+154)/51)*ease((-z-38)/34)*ease((x+118)/42)
  return y
}
const hues=['#334764','#817786','#b69575','#f6cc00','#b5cf00','#8d7620','#345729','#377d87'].map(color)
export function landscape(onSurface,sculpt){
  const line=(low,mid,high,end)=>{
    const q=[]
    for(let x=low;x<end;){
      q.push(x)
      const gap=max(0,mid-x,x-high)
      x+=.548+min(8.42,gap*.063)
    }
    q.push(end)
    return q
  }
  const xs=line(-780,-47,78,780),zs=line(-820,-109,32,600)
  const w=xs.length,h=zs.length
  const ys=new Float32Array(w*h)
  const values=new Float32Array(w*h*3)
  const grads=new Float32Array(w*h*3)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const y=bed(xs[i],zs[j])
    ys[j*w+i]=sculpt?sculpt(xs[i],y,zs[j]):y
  }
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
    const trail=ease((.79-abs(x-road(z))+.28*cut)/.53)*ease((-z-92)/7)*ease((z+110)/7)
    // Exposed summer turf. Preserve the winding chalk track and rock walls.
    const field=ease((x+25)/13)*ease((35-x)/12)*ease((z+111)/28)*ease((36-z)/22)*ease((y-7)/3)*(1-ease((slope-.28)*2))
    c.lerp(color('#e8d603'),field*(.59-.22*cut))
    c.multiplyScalar(1+.14*field)
    c.lerp(color('#fff1c1'),trail)
    c.lerp(color('#405273'),ease((-x-32+cut*9)/13)*.94)
    c.lerp(color('#38475e'),.74*ease((-x-23+cut*5)/15)*ease((z+190)/37))
    c.lerp(color('#263657'),.96*ease((x-41+cut*3)/9)*ease((z-7)/8))
    c.lerp(color('#3e5066'),.81*ease((-x-21+cut*6)/12)*ease((z+137)/23))
    c.lerp(hues[1],.42*ease((z+14)/18)*ease((.16-cut)*2.5))
    c.lerp(color('#787033'),ease((z+128)/34)*ease((-z-55)/15)*ease((-x-17)/10)*.52)
    // Cold band under the western crystal mass and shadow beneath the court.
    c.multiplyScalar(1-.74*ease((-x-16+.08*z)/13)*ease((z+162)/52))
    c.multiplyScalar(1-.85*ease((x-42)/8)*ease((z-11)/7))
    if(x>0&&x<40&&z>-141&&slope<1.8){
      c.multiplyScalar(trail>.73?1.68:.65)
      if(trail<.5){c.b*=.045;c.r*=1.16;c.g*=.94}
    }
    if(z< -148&&y>6)c.lerp(hues[4],.56*ease((-z-148)/41))
    if(x< -28&&z>-89)c.multiplyScalar(.51)
    c.lerp(hues[4],.63*ease((1.4-slope)/1.1)*ease((x+36)/6)*ease((-x-21)/4)*ease((z+25)/18)*ease((18-z)/15))
    c.lerp(color('#455534'),.78*ease((-x-38)/18)*ease((-z-68)/32)*ease((z+186)/36)*ease((y-3)/3))
    const spur=ease((-x-35)/17)*ease((x+119)/26)*ease((-z-54)/27)*ease((z+170)/30)
    const bands=.5+.5*sin(y*3.01+.062*x+.14*z+2.2*patch)
    c.lerp(color('#283547'),spur*(.45+.37*bands))
    c.multiplyScalar(1-.51*spur)
    const upland=ease((-x-31)/12)*ease((x+69)/17)*ease((-z-70)/32)*ease((z+190)/39)
    c.lerp(color('#646432'),upland*.72*ease((.86-slope)*2))
    const valley=ease((x+33)/24)*ease((102-x)/12)*ease((-z-146)/58)
    c.lerp(color('#5a6596'),valley*(.23+.49*ease(slope-.46)))
    c.multiplyScalar(1-.33*valley)
    c.lerp(hues[0],1-ease((y-1.8)/5.9))
    c.lerp(hues[7],1-ease((y+1.3)/2.6))
    c.multiplyScalar(.615+.261*noise(x*1.1,z*1.27)+.086*cut)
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
  // The cell diagonal runs from (i,j) to (i+1,j+1). Match its linear
  // interpolation so the road stays grounded over folded turf.
  const cell=(a,p)=>{
    let l=0,u=a.length-1
    while(l+1<u){
      const k=(l+u)>>1
      if(p<a[k])u=k
      else l=k
    }
    return [l,(p-a[l])/(a[u]-a[l])]
  }
  onSurface?.((x,z)=>{
    const [i,u]=cell(xs,x),[j,v]=cell(zs,z),k=j*w+i
    return (1-max(u,v))*ys[k]+min(u,v)*ys[k+w+1]+abs(u-v)*ys[u>v?k+1:k+w]
  })
  return {xSamples:w,zSamples:h,triangles:2*(w-1)*(h-1),maxLocalStep:.548}
}
