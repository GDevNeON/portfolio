import {T,v,loft,cast,sin,cos,PI,tau,color,clamp,fb,r,oval,wire,torus,rod,tone,noise} from './form.js'

// A swept elliptical section with transported frames. Tangent and normals
// come solely from the centreline. The caps converge to unique end points.
export function sweep(pts,profile,paint,kind,axis=[0,1,0],rows=64,n=24){
  const curve=new T.CatmullRomCurve3(pts.map(p=>v(...p)))
  let up=v(...axis),side
  let at,twist
  const geom=loft(rows,n,(t,a,pole,j,i)=>{
    if(i===0){
      at=curve.getPoint(t)
      const dir=curve.getTangent(t)
      side=dir.clone().cross(up).normalize()
      up=side.clone().cross(dir).normalize()
    }
    const [u,w,turn=0]=profile(t,a)
    twist=a+turn
    const p=at.clone()
    if(!pole){
      p.addScaledVector(up,u*cos(twist))
      p.addScaledVector(side,-w*sin(twist))
    }
    return [...p,paint(t,a,p)]
  })
  cast(geom,kind,'#ffffff',[0,0,0])
  return curve
}
export function wing(pts,span,c,tip,axis,spin=.25,seed=1){
  return sweep(pts,(t,a)=>{
    const s=Math.pow(sin(PI*t),.59)
    return [span*s*(1.24-.75*t+.047*sin(t*46)),s*span*(.127+.012*sin(11*a)),spin*t]
  },(t,a)=>{
    const pattern=fb(t*13+seed,cos(a)*4)
    const m=color(c).lerp(color(tip),clamp(t+.68*pattern-.2))
    return m.multiplyScalar(.87+.095*cos(a*21+t*13)+.082*pattern)
  },'Fin',axis,77,21)
}
export function whale(){
  const sky='#f8f9ee',belly='#9091b2',fern='#badd58'
  const p=[[-18,18.26,-28],[-14.88,16.85,-28.67],[-10,15.31,-29.73],[-4,14.11,-30],
    [1,14.43,-29.84],[6.5,13.43,-30.77],[10.47,12.45,-31.64],[15,13.29,-31.6],[20,11.45,-33]]
  const radial=t=>t<.21?Math.sqrt(t/.21)*(3.05+.13*cos(t*31)):
    (3.04+.17*sin(t*15))*(1-.94*Math.pow((t-.21)/.79,.93))
  const spine=sweep(p,(t,a)=>{
    const s=radial(t)*(1+.024*fb(t*47,cos(a)*17))
    const grooves=.046*clamp(-cos(a)*2)*sin(a*56+t*8)
    return [s+grooves,.93*s+grooves,.07*sin(t*12)]
  },(t,a)=>{
    const b=fb(51*t,17*cos(a)+3*sin(a)),w=fb(t*13+2.9,cos(a)*6)
    const c=color(belly).lerp(color(sky),clamp(.71+.69*cos(a)+.09*w))
    c.lerp(color(fern),clamp((cos(a)+.53*w+.32*b-.61)*5))
    return c.multiplyScalar(.95+.097*b+.05*noise(t*289,a*23))
  },'Shell',[0,1,0],236,119)
  // The pearl-like nodules and speckled garden follow the whale's spine.
  for(let i=0;i<1480;i++){
    const u=.061+.63*((i+.5)/1480),a=2.39996*i
    const point=spine.getPoint(u),d=spine.getTangent(u)
    const side=d.clone().cross(v(0,1,0)).normalize(),up=side.clone().cross(d)
    const b=1.19*sin(a)*(.71+.22*cos(37*u))
    point.addScaledVector(up,radial(u)*cos(b)*.982)
    point.addScaledVector(side,-.93*radial(u)*sin(b))
    const s=.053+.056*(1+sin(a*4.7))
    oval('Leaves',i%9?'#aec648':'#fff4c3',point.toArray(),[s*1.43,s*.72,s],[.1,a,.22],8)
  }
  // Curved mouth, throat pleats, sensory bumps and a small inset eye.
  for(const side of [-1,1]){
    wire('Bark','#665868',[[-17.98,18.34,-28],[-17.17,18.38,-28+side*1.22],[-15.07,17.98,-28.6+side*2.08],[-12.12,17.05,-29.44+side*2.48],[-10.71,16.1,-29.69+side*2.59]],.059)
    oval('Bark','#585166',[-12.01,16.43,-29.31+side*2.62],[.461,.346,.183])
    oval('Glass','#162431',[-12.11,16.44,-29.31+side*2.77],[.303,.24,.126])
    oval('Glow','#a3feff',[-12.18,16.52,-29.31+side*2.88],[.073,.074,.031])
    for(let i=0;i<61;i++){
      const a=i*2.399,d=Math.sqrt(i/61)
      const x=-12+d*2.41*cos(a),y=16.3+d*1.1*sin(a)-.31*(x+12)
      const z=-29.32+side*(2.64-.21*d*d+.11*(x+12))
      oval('Shell',tone('#8a7381',r(.75,1.32)),[x,y,z],[.104,.091,.092],[],9)
    }
    for(let i=0;i<8;i++){
      const u=i/8
      wire('Fin','#e1dfdc',[[-17.01+u,17.36,-28.21+side*(.41+.81*u)],[-14,14.89+u,-29+side*(.62+u*1.3)],
        [-10.77,12.31+1.13*u,-29.56+side*(.85+1.4*u)],[-6.81,11.76+.43*u,-30+side*(.45+.78*u)]],.051)
    }
    const f=side>0?1:-1
    wing([[-7.4,14.6,-30+2*f],[-5.64,13.09,-30+5*f],[-3.42,10.71,-30+8*f],[-1.44,8.45,-30+10*f],[.3,6.06,-30+12*f]],1.84,side>0?sky:belly,side>0?fern:belly,[1,0,0],-.41*f)
    wing([[.5,14,-30+1.5*f],[2,12.44,-30+3*f],[5,10.81,-30+5*f],[7,8.02,-30+6*f]],1.25,sky,fern,[1,0,0],.51)
    wing([[8.1,12.74,-31.25+.88*f],[9,11.91,-31+2.1*f],[13.18,10.94,-32+4*f]],.83,sky,fern,[0,1,0],-.7)
  }
  for(let i=0;i<5;i++){
    const a=i*.87-14.13
    wing([[a,13.17+.22*(4-i),-29],[a+.33,12.31,-28],[a+.74,11.06+r(-.57,.48),-27.31]],.46,belly,belly,[1,0,0])
  }
  wing([[-11,17.53,-30],[-8.4,17.44,-30],[-4.3,18.37,-29.46]],1.02,'#076e81','#58fbed',[0,1,0])
  wing([[-5,16.42,-30],[-2.5,18.04,-31],[2.4,20.39,-32],[6.73,20.18,-32]],.95,sky,fern,[0,1,0])
  wing([[-6.2,16.63,-29.8],[-3.1,19.41,-30.4],[.12,20.59,-30]],.61,sky,fern,[0,1,0])
  for(let i=0;i<2;i++)wing([[16,13.14,-32],[18.7,12.6,-32+i*1.91],[21.6,11.21+i,-34+i*3]],.7,sky,sky,[0,1,0])
  torus('Glow','#48e8f1',[-10.8,19.39,-31.98],6.71,.042,[PI*.454,.016,-.08],124)
  for(let i=0;i<160;i++){
    const a=r(0,tau),d=r(6.63,6.88)
    oval('Glow','#7fd1f2',[-10.8+d*cos(a),19.39+.146*d*sin(a)+r(-.106,.11)-.078*d*cos(a),-31.98+.986*d*sin(a)],[.024,.025,.025],[],6)
  }
}

export function manta(p,s,angle=0,person=false){
  const dir=(a,b,c)=>[p[0]+s*(a*cos(angle)+c*sin(angle)),p[1]+b*s,p[2]+s*(c*cos(angle)-a*sin(angle))]
  sweep([dir(-1,.12,0),dir(-.3,.07,0),dir(.33,.02,0),dir(1.71,-.21,.073),dir(2.56,-.16,.27),dir(3.05,.043,.58)],
    t=>[.17*(1-t)**2+.008,.36*(1-t)**3+.008].map(k=>s*k),
    (t,a)=>color('#131534').lerp(color('#516799'),.44+.41*cos(a)),'Shell')
  for(const k of [-1,1]){
    wing([dir(-.57,.097,0),dir(-.39,.024,k*.46),dir(-.41,-.13,k*.93),dir(-.98,-.51,k*1.72)],.6*s,'#191945','#394977',[1,0,0],-.12)
    rod('Shell','#303567',dir(-.74,.15,k*.194),dir(-1.21,.251,k*.24),s*.066,.09)
  }
  if(person){
    const gold='#ef9d16',skin='#d29977',boot='#321f2c'
    oval('Cloth',boot,dir(-.32,.189,0),[s*.155,s*.064,s*.143],[0,angle,.1],24)
    sweep([dir(-.28,.232,0),dir(-.37,.317,0),dir(-.486,.372,0)],
      t=>[s*(.067+.018*t),s*(.064+.029*t)],(t,a)=>tone(gold,.94+.14*cos(10*a+t)),'Cloth',[0,1,0],28,20)
    oval('Shell',skin,dir(-.544,.393,0),[.053*s,.066*s,.061*s],[0,angle,-.27],24)
    oval('Cloth','#202238',dir(-.537,.427,.002),[.063*s,.054*s,.063*s],[0,angle,-.27],24)
    for(const k of [-1,1]){
      const knee=dir(-.431,.136,.164*k),hand=dir(-.666,.219,.113*k)
      rod('Cloth','#494270',dir(-.312,.265,.052*k),knee,.052*s,.69,14)
      rod('Shell',skin,knee,dir(-.262,.063,.223*k),.032*s,.65,14)
      rod('Cloth',boot,dir(-.301,.081,.207*k),dir(-.224,.036,.227*k),.028*s,.73,14)
      rod('Cloth',gold,dir(-.462,.347,.061*k),dir(-.51,.274,.101*k),.048*s,.66,14)
      rod('Shell',skin,dir(-.51,.274,.101*k),hand,.023*s,.56,12)
      oval('Cloth',boot,hand,[s*.031,s*.017,s*.024])
      wire('Timber','#53384c',[hand,dir(-.79,.147,k*.18),dir(-.87,.083,k*.28)],s*.006,6)
      for(let i=0;i<13;i++){
        const t=i/13
        const p=dir(-.44+t*.51,.146-.053*t,.138*k)
        oval('Shell',i%4?'#757fbc':'#e7d8bd',p,[.013*s,.014*s,.018*s])
      }
    }
    for(let j=0;j<22;j++){
      const u=.043*cos(j*2.39),w=.043*sin(j*2.39)
      wire('Cloth',j%6?'#1d2442':'#594060',[dir(-.53,.429+u,w),dir(-.38,.469+u,.01+w),
        dir(-.14,.436+u*.61,.02+w),dir(.092,.493+u*.3,.09+w*.51),dir(.281,.524+.028*sin(j),.15+w)],s*.006,5)
    }
    wire('Cloth','#ffd050',[dir(-.44,.371,.013),dir(-.19,.313,.02),dir(.05,.367,.01),dir(.21,.351,.09)],s*.012)
  }
}
