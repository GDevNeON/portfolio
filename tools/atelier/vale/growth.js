import {T,v,cast,faces,shape,rod,color,PI,sin,cos,r,tone,tau,fb,max,min} from './form.js'

function bunch(seed,leaflets=270,density=1){
  return shape('bunch'+seed+'_'+leaflets+'_'+density,()=>{
    const p=[],cs=[],ix=[]
    for(let i=0;i<leaflets;i++){
      if(i>=Math.ceil(leaflets*density)){
        // Maintain the random sequence for subsequent plants and terrain.
        for(let sample=0;sample<8;sample++)r()
        continue
      }
      const a=i*2.399+.57*seed,t=r(-.99,.99),s=r(.32,1),u=Math.sqrt(1-t*t)
      const base=v(u*cos(a)*s,t*s*.68,sin(a)*u*s)
      const pitch=r(-.42,1.05)+t*.77
      const side=v(-sin(a),0,cos(a)).multiplyScalar(r(.042,.115)/Math.sqrt(density))
      const d=v(cos(a),pitch,sin(a)).normalize().multiplyScalar(r(.18,.4)/density**.19)
      const mid=base.clone().addScaledVector(d,.51),tip=base.clone().add(d)
      tip.y-=r(.036,.11)
      const corner=p.length/3
      p.push(...base,...mid.clone().add(side),...mid.clone().add(v(0,.068,0)),...mid.clone().sub(side),...tip)
      const c=color('#d1e7a6').lerp(color('#fffec6'),r()).multiplyScalar(r(.56,1.24)*(.93+t*.33))
      for(const k of [.51,.92,1.16,.99,1.33])cs.push(c.r*k,c.g*k,c.b*k)
      for(const n of [0,1,2,1,4,2,2,4,3,0,2,3])ix.push(corner+n)
    }
    return faces(p,cs,ix)
  })
}
export function bush(c,p,s,j=0,dense=false,density=1){
  cast(bunch(j%4,dense?420:96,density),'Leaves',c,p,[s,s*r(.65,1.15),s],[r(-.23,.23),r(0,tau),.1])
}
export function tree(x,y,z,height,green='#76a042',lean=.18,rich=false,density=1){
  const at=(a,b,c)=>v(x+a*height,y+b*height,z+c*height)
  const bark='#4b3428'
  let last=at(0,-.12,0)
  for(let i=0;i<6;i++){
    const t=(i+1)/6
    const next=at(lean*t+.042*sin(t*7),.92*t,.068*cos(t*8))
    rod('Bark',bark,last,next,height*(.05-.036*t),.89,rich?12:7)
    if(i===0)for(let j=0;j<6;j++){
      const a=j*1.047
      rod('Bark',bark,next,at(.17*cos(a),-.042,.17*sin(a)),height*.031,.4,7)
    }
    if(i>0)for(let j=0;j<(rich?4:2);j++){
      const a=i*2.399+j*1.657+r(-.58,.48),len=r(.16,.37)*(1.2-.6*t)
      const joint=next.clone().addScaledVector(v(cos(a),r(.12,.45),sin(a)),height*len*.66)
      const tip=joint.clone().addScaledVector(v(cos(a),r(.28,1.6),sin(a)),height*len*.61)
      rod('Bark',bark,next,joint,height*.018,.69,7)
      rod('Bark',bark,joint,tip,height*.013,.29,6)
      for(let k=0;k<(rich?4:2);k++){
        const b=a+.86*(k%2?1:-1),q=joint.clone().lerp(tip,(k+1)/(rich?4:2))
        const end=q.clone().addScaledVector(v(cos(b),r(.02,1.28),sin(b)),height*r(.045,.13))
        rod('Bark',bark,q,end,height*.005,.35,5)
        bush(tone(green,r(.66,1.26)),end,height*r(.064,.148),i+k,rich,density)
      }
    }
    last=next
  }
}
// Each blade bends along two tapered sections. Patches share one branching
// pattern but have independent pigment, position, slope and scale.
function tuft(j,flowers){
  return shape('tuft'+j+flowers,()=>{
    const p=[],cs=[],ix=[]
    for(let k=0;k<(flowers?9:17);k++){
      const a=k*2.399+j,h=r(.35,1),u=cos(a),w=sin(a),m=r(.08,.58)
      const b=v(u*m,0,w*m),side=v(-w,0,u).multiplyScalar(r(.018,.049))
      const mid=b.clone().add(v(.13*u,h*.58,w*.11))
      const tip=b.clone().add(v(.38*u+.12,h,w*.28))
      const n=p.length/3
      p.push(...b.clone().sub(side),...b.clone().add(side),...mid.clone().sub(side),...mid.clone().add(side),...tip)
      for(const s of [.26,.26,.76,.82,1.2])cs.push(s,s,.86*s)
      ix.push(n,n+1,n+2,n+2,n+1,n+3,n+2,n+3,n+4)
      if(flowers)for(let l=0;l<5;l++){
        const q=p.length/3,t=l*PI*.4
        const dx=v(cos(t),.46,sin(t)).multiplyScalar(.082),wd=v(-sin(t),.1,cos(t)).multiplyScalar(.032)
        const center=tip.clone().addScaledVector(dx,.63)
        p.push(...tip,...center.clone().sub(wd),...center.clone().add(wd),...tip.clone().add(dx))
        cs.push(.8,.56,.27,.99,.97,1,.98,.96,1,1,1,1)
        ix.push(q,q+1,q+2,q+1,q+3,q+2)
      }
    }
    return faces(p,cs,ix)
  })
}
export function meadow(ground,count,loc,colors,flowers=false,cleared){
  let accepted=0
  for(let i=0;i<count;i++){
    const [x,z,s]=loc(i),y=ground(x,z)
    if(!Number.isFinite(y))continue
    const xh=ground(x+s*.49,z),zh=ground(x,z+s*.49)
    if(!Number.isFinite(xh+zh)||max(Math.abs(xh-y),Math.abs(zh-y))>s*.31)continue
    const d=fb(x*.34,z*.21)
    const c=color(colors[0]).lerp(color(colors[1]),min(1,max(0,.48+.63*d+r(-.15,.15))))
    const blades=tuft(i%5,flowers)
    if(cleared?.(x,z))continue
    cast(blades,'Grass',c,[x,y-s*.14,z],[s,s,s],
      [-Math.atan2(zh-y,s*.49),0,Math.atan2(xh-y,s*.49)])
    accepted++
  }
  return accepted
}
export function crown(c,p,s,j=0){
  cast(bunch(j%4,170),'Leaves',c,p,[s,s*.72,s],new T.Quaternion().setFromAxisAngle(v(0,1,0),r(0,tau)))
}
