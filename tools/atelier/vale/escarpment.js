import {loft,shape,cast,stoneAt,r,v,rod,oval,tone,noise,fb,color,tau,PI,sin,cos,abs,min,clamp} from './form.js'

// Closed basalt mesa. Horizontal ledges, columnar flutes and fractures vary
// around the perimeter. The crown grades from rock at the lip to pasture.
export function mesa(x,y,z,w,h,d,grass='#d6a637',seed=0,rock='#54405b',floating=false){
  const rows=72,n=117
  const g=loft(rows,n,(t,a,pole,j)=>{
    const u=cos(a),v=sin(a),q=seed*16.7
    const s=min(t/.81,1)
    const tooth=fb(q+u*6+s*.26,v*6+s*.18)+.23*noise(27*u+q,27*v)
    const ridge=abs(sin(a*36+.24*sin(t*18)+tooth))
    const layer=fb(u*3+q+t*.57,t*11+v*2)
    const rim=s>.98?1:.98+.03*layer+.009*ridge
    const rad=(pole?0:(.71+.29*s)*Math.pow(s,.13))*(.985+.085*tooth)*rim*(floating?Math.pow(s,.49):1)
    const f=j>58?(rows-j)/(rows-58):1
    const edge=f*rad,dx=w*edge*u,dz=d*edge*v
    const hgt=(j>58?0:-h*(1-s))+.27*fb((dx+x)*.33,(dz+z)*.31)+.075*layer
    const c=color(rock).lerp(color('#b39385'),clamp(.29+.21*layer+.13*tooth))
    c.multiplyScalar(.36+.59*s+.14*ridge)
    if(j>58)c.lerp(color(grass),.83+.11*layer)
    return [dx,hgt,dz,c]
  })
  cast(g,'Rock','#ffffff',[x,y,z])
  for(let i=0;i<98;i++){
    const a=i*tau/98,l=r(.61,.91),u=w*cos(a)*l,b=d*sin(a)*l
    stoneAt(tone(rock,r(.65,1.11)),[x+u,y-h*r(.3,.51),z+b],[w*r(.054,.136),h*r(.13,.29),d*r(.063,.13)],[.07,a,.1],4,i%7)
  }
}

export function fall(x,y,z,width,height,depth=2){
  const strand=shape('stream',()=>loft(44,12,(t,a,pole)=>{
    const w=pole?0:.86+.19*noise(t*33,cos(a)*2)+.12*sin(a*3+13*t)
    const k=(1-t)**.71
    const c=color('#c3f8ff').lerp(color('#329bad'),.34+.29*sin(a+.13*sin(t*12)))
    return [w*cos(a)+.18*sin(t*9),t,k*4.41+w*sin(a)+.09*noise(t*35,1),c]
  }))
  for(let j=0;j<107;j++){
    const a=(j/106-.5)*width
    const h=height*r(1,1.14)
    const p=[x+a,y-h,z+.41*sin(j*3.79)]
    cast(strand,j%5?'Glacier':'Foam',tone('#deffff',r(.74,1.22)),p,[width*r(.007,.024),h,depth*r(.63,1.18)],[0,0,.019*sin(j*33)])
    if(j%4===0)for(let k=0;k<14;k++){
      const t=r(0,1)
      const size=r(.028,.155)
      oval('Foam','#bee9f8',[p[0]+r(-1.12,1.12),y-t*h,p[2]+Math.pow(t,.71)*5.12*depth+r(.63,2.03)],[size,size*r(1,4),size],[],6)
    }
  }
}
// A continuous, tapered, volumetric wing pair. No billboard silhouettes.
export function flock(x,y,z,n,extent,scale,c='#fbfcfc'){
  const wing=shape('tern',()=>loft(16,8,(t,a,pole)=>{
    const s=pole?0:Math.pow(sin(t*PI),.71)
    return [s*cos(a)*.052+.26*sin(t*2.8)-.18*t,t,s*sin(a)*.14+.32*t*t,'#ffffff']
  }))
  for(let i=0;i<n;i++){
    const at=v(x+r(-extent,extent),y+r(-extent*.48,extent*.48),z+r(-extent,extent))
    const h=r(.32,.73)*scale
    const bank=r(-.7,.7),yaw=r(-.66,.66)
    oval('Petal',c,at,[h*.079,h*.09,h*.376],[0,yaw,bank],9)
    for(const k of [-1,1])cast(wing,'Petal',c,at,[h,h,h],[0,yaw,bank+k*r(.73,1.62)])
  }
}
export function snag(p,q,s){
  const a=v(...p),b=v(...q),m=a.clone().lerp(b,.64)
  m.y+=s*.43
  rod('Bark','#422d24',a,m,s,.72,14)
  rod('Bark','#5a392c',m,b,s*.74,.16,11)
  for(let j=0;j<7;j++){
    const t=a.clone().lerp(m,.14+j*.12)
    const e=t.clone().add(v(r(-2,2)*s,r(1.2,2.44)*s,r(-1.7,1.7)*s))
    rod('Bark','#54372b',t,e,s*.23,.12,6)
  }
}
