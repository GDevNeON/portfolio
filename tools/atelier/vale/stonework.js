import {T,cast,shape,loft,block,column,torus,lathe,wire,rod,stoneAt,color,r,PI,tau,sin,cos,abs,fb,noise,tone} from './form.js'

export function blade(p,s,lean,spin,j,c='#778fb5'){
  const geometry=shape('schist'+j,()=>loft(38,27,(t,a,pole)=>{
    const ribs=.7*abs(sin(4*a+.28*sin(t*7)+j))+.3*abs(cos(9*a+1.6*t))
    const cut=fb(cos(a)*4+1.8*t+j*7,sin(a)*3+t*6)
    const tip=pole?0:Math.pow(sin(PI*t),.51)*(1.26-.52*t)
    const d=tip*(.71+.36*ribs+.16*cut+.046*noise(t*41,cos(a)*13+j))
    const x=d*cos(a)+.34*sin(t*5+j)+.48*t*t
    const z=d*sin(a)+.43*sin(t*4)
    const y=t+.037*tip*cut
    const ink=color('#515d7b').lerp(color('#e5efff'),.23+.68*t)
    ink.lerp(color('#6fdfed'),.52*Math.pow(ribs,11))
    return [x,y,z,ink.multiplyScalar(.57+.36*ribs+.26*cut)]
  }))
  cast(geometry,'Glacier',c,p,s,[.058*sin(j),spin,lean])
}

export function span(x,y,z,width,rise,thickness,stone,trim){
  const w=width*.5
  const shape2d=new T.Shape()
  shape2d.moveTo(-w-1.2,-.56*rise)
  shape2d.lineTo(-w,-.56*rise)
  for(let k=0;k<=52;k++){
    const a=PI-k*PI/52
    shape2d.lineTo(w*cos(a),rise*sin(a))
  }
  shape2d.lineTo(w,-.56*rise)
  shape2d.lineTo(w+1.2,-.56*rise)
  shape2d.lineTo(w+1.2,rise+1.71)
  shape2d.lineTo(-w-1.2,rise+1.71)
  shape2d.closePath()
  const g=new T.ExtrudeGeometry(shape2d,{depth:thickness,bevelEnabled:true,bevelThickness:.087,bevelSize:.084,bevelSegments:2})
  cast(g,'Masonry',stone,[x,y,z-thickness*.5])
  const n=Math.ceil(width*2.2)
  for(let i=0;i<n;i++){
    const a=(i+.5)*PI/n,u=w*cos(a),v=rise*sin(a)
    const length=Math.hypot(w*sin(a),rise*cos(a))*PI/n
    const b=Math.atan2(w*sin(a),rise*cos(a))
    for(const k of [-1,1]){
      block('Limestone',tone(trim,r(.71,1.23)),[x+u+.32*cos(b),y+v+.32*sin(b),z+k*(thickness*.5+.04)],[.82,length*.99,.53],[0,0,b],true)
    }
    for(let j=-2;j<=2;j++){
      block('Masonry',tone(stone,r(.54,.92)),[x+u,y+v,z+j*thickness/5],[.13,length*.98,thickness*.198],[0,0,b])
    }
  }
  for(let j=0;j<n;j++){
    const u=x+((j+.5)/n-.5)*(width+2.41)
    block('Limestone',tone(trim,r(.72,1.16)),[u,y+rise+1.76,z],[(width+2.41)/n-.014,.29,thickness+.71],[],true)
    for(const k of [-1,1]){
      block('Limestone',stone,[u,y+rise+2.03,z+k*thickness*.476],[(width+2.41)/n-.012,.37,.31])
      if(j%5===0)block('Limestone',trim,[u,y+rise+2.29,z+k*thickness*.476],[.51,.92,.52],[],true)
    }
  }
}

const alabaster='#f0e5cd',blue='#363cb3',metal='#be8c42'
export function minaret(x,base,z,rad,h,large=false){
  const top=base+h
  column('Plaster',alabaster,[x,base+h*.5,z],rad,h,.935,large?80:32)
  const polar=(a,d,y)=>[x+sin(a)*rad*d,y,z+cos(a)*rad*d]
  const n=large?32:12
  const courses=large?Math.floor(h/.27):4
  for(let j=0;j<courses;j++){
    const t=(j+.5)/courses
    for(let i=0;i<n;i++){
      const a=tau*(i+.5*(j%2))/n
      const f=1-.065*t
      block('Limestone',tone(alabaster,r(.81,1.12)),polar(a,f,base+h*t),[2*rad*f*Math.tan(PI/n)-.01,h/courses*.97,rad*.054],[0,a,0])
    }
  }
  for(let i=0;i<n;i++){
    const a=tau*i/n,wd=rad*tau/n
    if(i%2===0){
      const cy=top-.95*rad
      block('Glass','#374b87',polar(a,.975,cy),[wd*.86,rad*1.14,rad*.063],[0,a,0])
      for(const k of [-1,1]){
        const side=a+k*PI/n
        column('Limestone',alabaster,polar(side,1,cy),wd*.109,rad*1.27,1,10)
        column('Copper',metal,polar(side,1,cy+rad*.56),wd*.18,rad*.076,1,10)
      }
      block('Copper',metal,polar(a,1.016,cy),[wd*.076,rad*1.13,.046],[0,a,0])
    }
    block('Copper',metal,polar(a,1.019,top-.07*rad),[wd*.48,.31*rad,.093*rad],[0,a,.11])
  }
  for(const [u,d,t] of [[.06,1,.032],[.09,1.05,.014],[.82,.997,.046],[.84,1.07,.012],[.98,1.07,.03],[1,1.115,.033]]){
    column('Limestone',u===.84?metal:alabaster,[x,base+h*u,z],rad*d,t*rad*3.2,1,48)
  }
  const profile=[[.001,0],[1.18,0],[1.11,.14],[1,.32],[.946,.53],[.8,.776],[.57,.94],[.32,1.08],[.247,1.21],[.22,1.74],[.01,2.48]]
  lathe('Azure',blue,[x,top,z],profile.map(([a,h])=>[a*rad,rad*h]),large?80:28)
  for(let i=0;i<(large?32:10);i++){
    const a=tau*i/(large?32:10)
    const path=profile.slice(1).map(([d,y])=>polar(a,d+.008,top+y*rad))
    if(large)wire('Copper',i%4===0?metal:'#5574cf',path,rad*.0088,5)
    else rod('Copper',metal,path[6],path[8],rad*.016)
  }
  for(const [d,y] of [[1.17,.01],[.251,1.2],[.231,1.73],[.172,1.94]]){
    torus('Copper',metal,[x,top+y*rad,z],d*rad,.022*rad,[PI/2,0,0],large?48:24)
  }
}

export function town(x,y,z,n){
  const lots=[]
  for(let i=0;i<n;i++){
    const a=i*2.399,s=Math.sqrt(i),w=r(1.91,3.13)
    const u=x+cos(a)*s*2.86,t=z+sin(a)*s*2.74
    const h=r(3.46,8.93)+4.7/(1+s)-.61*s+.87*cos(3*a)
    const base=y-8
    block('Limestone',tone(alabaster,r(.78,1.16)),[u,base+(h+8)/2,t],[w,h+8,w*1.12],[],true)
    const roof=new T.Euler(0,PI*.25,0)
    column('Azure',tone('#5a54bb',r(.67,1.32)),[u,y+h+.8,t],w*.856,1.71,.024,4,[roof.x,roof.y,0])
    for(let j=0;j<3;j++)for(const k of [-1,1]){
      block('Glass','#385286',[u+k*w*.24,y+h-1.04-j*1.49,t+w*.566],[w*.14,.86,.091])
      block('Glass','#385286',[u+w*.507,y+h-1.04-j*1.49,t+k*w*.26],[.083,.87,w*.14])
    }
    if(i%8===0)minaret(u+w*.41,y+h-3.4,t,w*.31,5.4)
    lots.push({x:u,z:t,w,d:w*1.12})
  }
  // Paired belfries rise above the terraced streets at the foot of the fan.
  for(const k of [-1,1]){
    const X=x+k*3.17,Z=z+4.34
    block('Plaster','#faf6ff',[X,9.12,Z],[2.87,19.42,2.47])
    for(let j=0;j<3;j++){
      block('Glass','#596499',[X+.66*(j-1),17.05,Z+1.26],[.28,1.48,.078])
      block('Limestone','#f1eaff',[X,18.39+.21*j,Z],[3+j*.13,.225,2.72+.13*j])
    }
    column('Azure','#766dc7',[X,20.03,Z],2.53,2.29,.04,4,[0,PI*.25,0])
    rod('Copper','#c69c58',[X,21.13,Z],[X,22.06,Z],.063,.12)
  }
  return lots
}
export function fraction(x,z,s,seed){
  for(let i=0;i<16;i++){
    const h=s*r(.38,1.09)
    stoneAt(tone('#b3937a',r(.51,1.08)),[x+r(-s,s)*.31,h*.44-2.14,z+r(-s,s)*.71],[r(.57,1.72),h,r(.74,1.92)],[r(-.25,.25),r(0,tau),r(-.17,.17)],4,(i+seed)%8)
  }
}
