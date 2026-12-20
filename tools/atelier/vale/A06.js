import {T,v,tone,color,fb,noise,r,tau,PI,sin,cos,abs,rod,oval,wire,torus,ground,stoneAt,cast,loft,clamp} from './form.js'
import {sweep,wing} from './fauna.js'
import {bush,meadow} from './growth.js'
import {cumulus,bank} from './clouds.js'
import {blade} from './stonework.js'

const silver='#dce4f5',dusk='#61739b',pale='#f4f4ec',indigo='#343853'
function sail(k,id,l,h,z,s,arc){
  // Each sail is a closed tapering volume with a curved leading spar and
  // independent fingers. Scalloping at the trailing edge follows the ribs.
  const pt=(t,u)=>{
    const reach=2.1+t*l,camber=sin(PI*t)
    const rib=.106*abs(sin(t*PI*8))+.062*abs(sin(t*PI*17))
    const width=(.48+.76*camber)*(2.13+4.19*t)*s
    const fall=t*arc+.72*camber*camber-.71*sin(PI*t*1.49)
    const sweep=id<2?1:-1
    return [k*reach,h+fall+sweep*(u*width*(1-rib)-.31*u*u+.037*sin(t*84)*u),z+s*1.24-1.13*u*camber+t*(id-1)*1.18]
  }
  const body=loft(144,26,(t,a,pole)=>{
    const u=pole?0:(1+cos(a))*.5*Math.pow(sin(PI*t),.23)
    const p=pt(t,u),q=pole?0:.074*sin(a)*Math.pow(sin(t*PI),.39)
    p[2]+=q
    const c=color(dusk).lerp(color(pale),clamp(t*.83+.21*u+.06*fb(u*4,t*48)))
    return [...p,c]
  })
  cast(body,'Fin',silver,[0,0,0])
  const root=pt(0,0),joint=pt(.12,0)
  const socket=id<2?[.29*k,13.77,-17.42]:[.51*k,13.46,-20.64]
  const elbow=[k*1.68,h+.17,(socket[2]+root[2])*.5]
  sweep([socket,elbow,root,joint],(t,a)=>{
    const d=s*(.256+.52*(1-t)**1.21+.044*cos(7*a))
    return [d,d*.95]
  },(t,a)=>color(indigo).lerp(color(silver),.25+t*.51+.12*sin(a*9)),'Shell')
  for(let i=0;i<5;i++){
    const start=pt(i*.075+.013,0),end=pt(i*.075+.082,.14)
    const p=[start[0],start[1],start[2]+.07]
    const q=[end[0],end[1],end[2]+.13]
    sweep([p,[(p[0]+q[0])*.5,(p[1]+q[1])*.5,p[2]+.149],q],
      t=>[.199*s*(1-t)+.033,.172*s*(1-t)+.068],()=>color(silver),'Shell',[0,0,1],16,10)
  }
  const controls=Array.from({length:19},(_,i)=>pt(i/18,0))
  wire('Shell',dusk,controls,.217*s,10)
  wire('Shell',silver,controls.map(([x,y,z])=>[x,y+.174*s,z+.168*s]),.088*s,8)
  for(let j=1;j<8;j++){
    const t=j/8,span=Math.pow(sin(t*PI),.23)
    const u=pt(t,0),m=pt(t,.44*span),e=pt(t,span*.962)
    rod('Shell',silver,u,m,.089*s,.65,8)
    rod('Shell',silver,m,e,.072*s,.51,12)
    if(j>0&&j<8){
      const a=pt(t-.008,0),b=pt(t+.008,0)
      rod('Copper',j===3?'#c9ad7f':dusk,a,b,.246*s,.99,16)
      const dir=v(...e).sub(v(...m)).normalize()
      rod('Shell',pale,e,v(...e).addScaledVector(dir,.48*s),.086*s,.032,13)
    }
  }
}
let plate
function scalePlate(){
  plate??=loft(12,14,(t,a,pole)=>{
    const d=pole?0:sin(t*PI)**.73*(1.4-.89*t)
    return [d*cos(a),t*2-1,d*sin(a)+.44*t*t,tone('#edf5ff',.82+.25*t+.16*cos(5*a))]
  })
  return plate
}
function dragon(){
  const body=[[0,24,-21],[.2,15.1,-18],[.1,12.6,-16.34],[.33,10.86,-14.61],[.06,8.6,-12.9],[-.24,7.96,-12.1]]
  sweep(body,(t,a)=>{
    const s=.17+1.32*Math.pow(sin(t*PI),.57)+.091*cos(16*a)
    return [s,s*.86]
  },(t,a)=>color(dusk).lerp(color(silver),.6+.21*cos(8*a)+.14*sin(76*t)),'Shell',[1,0,0],136,46)
  sweep([[0,12.3,-16],[0,14.14,-18.51],[-.43,15.12,-22],[0,13,-24.9]],
    (t,a)=>[1.87*sin(PI*t)**.59+.061*cos(10*a),2.21*sin(PI*t)**.64+.057],
    (t,a)=>color(indigo).lerp(color(dusk),.61+.25*cos(8*a+4*t)),'Shell',[1,0,0])
  const curve=new T.CatmullRomCurve3(body.map(p=>v(...p)))
  for(let j=1;j<24;j++){
    const t=j/25,base=curve.getPoint(t),f=curve.getTangent(t)
    const u=v(1,0,0).cross(f).normalize(),w=f.clone().cross(u)
    const s=.19+1.32*Math.pow(sin(PI*t),.57)
    for(let m=0;m<17;m++){
      const a=m*tau/17+.16*(j%2)
      const d=u.clone().multiplyScalar(cos(a)).addScaledVector(w,sin(a))
      const p=base.clone().addScaledVector(d,s*.91)
      const tip=p.clone().addScaledVector(f,-.81).addScaledVector(d,.16)
      const crest=p.clone().addScaledVector(f,-.38).addScaledVector(d,.199)
      const pearly=tone(m%4?dusk:silver,r(.88,1.21))
      const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
        f.clone().cross(d).normalize(),f.clone().negate(),d.clone().negate()))
      const tile=scalePlate()
      cast(tile,'Shell',pearly,crest.toArray(),[.246*s,.691,.21],q)
      if(m%3===0)rod('Copper','#b49767',crest,tip,.044,.27,7)
    }
  }
  for(const k of [-1,1]){
    sail(k,0,20.86,12.97,-17.68,1.11,4.43)
    sail(k,1,16.12,13.96,-21.31,1.24,8.22)
    sail(k,2,12.33,10.9,-23.76,.73,-5.69)
    sail(k,3,11.96,11.89,-26.93,.69,-.84)
    for(let j=0;j<4;j++){
      const p=[.65*k,9.14+j*.22,-12.31-j*.41]
      sweep([p,[k*(1.21+j*.23),10.13+j*.33,-12.4-j*.55],[k*(1.72+j*.42),11.69+j*.68,-13.83-j*.55]],
        t=>[.284*(1-t)+.019,.39*(1-t)+.014],(t,a)=>color('#8a92ad').lerp(color(pale),.54+.42*cos(5*a)),'Shell',[1,0,0],31,10)
    }
    sweep([[k*.75,9.14,-13],[k*1.41,8.73,-12.48],[k*1.37,8.01,-12.06],[k*.52,7.27,-11.52]],
      t=>[.211*(1-t)+.085,.26*(1-t)+.044],t=>color(indigo).lerp(color(dusk),t),'Shell',[1,0,0])
    oval('Glow','#bff9ff',[k*.48,8.66,-11.73],[.099,.061,.165],[0,0,.23*k])
    for(let j=0;j<14;j++){
      const a=j/14
      rod('Shell',pale,[k*.61,9.04+a*4.51,-12.5-a*6],[k*(1.47+.19*sin(a*18)),9.64+a*4.51,-12.31-a*6],.193,.019,6)
    }
  }
  sweep([[.16,9.83,-13.42],[0,8.81,-12.15],[-.19,7.84,-11.18]],(t,a)=>[1.01*(1-t)+.13+.048*cos(a*6),.74*(1-t)+.13],
    (t,a)=>color(silver).lerp(color('#fffbe6'),.43+.38*cos(a*6)),'Shell',[1,0,0],52,18)
  for(const k of [-1,1]){
    sweep([[.61*k,9.31,-12.05],[k*.51,8.55,-11.63],[k*.22,7.99,-11.12],[-.19,7.18,-10.9]],
      (t,a)=>[(.44+.047*cos(5*a))*(1-t)+.017,.34*(1-t)+.027],
      (t,a)=>color(dusk).lerp(color('#f8f5e7'),.53+.37*cos(3*a)),'Shell',[1,0,0],47,16)
    for(let j=0;j<4;j++){
      const y=8.22+j*.193
      sweep([[k*.47,y,-11.65],[k*.98,y+.198,-11.64],[k*(1.3+.104*j),y+.641,-11.92]],
        t=>[.182*(1-t)+.016,.228*(1-t)+.018],t=>color(dusk).lerp(color(pale),t),'Shell',[0,1,0],26,12)
    }
    oval('Glow','#99d9ff',[k*.53,8.59,-11.374],[.134,.046,.071],[0,0,k*.44])
  }
  sweep([[.39,12.45,-15.3],[.24,10.11,-11.99],[0,8.67,-11.03],[-.18,7.27,-10.89]],
    (t,a)=>[.26*sin(PI*t)+.062,.22*sin(PI*t)+.038*cos(6*a)],
    (t,a)=>color(silver).lerp(color(pale),.5+.42*sin(6*a)),'Shell',[1,0,0],62,12)
  torus('Glow','#ffc243',[.45,8.78,-10.36],.856,.046,[.07,.04,.09],96)
  const path=[[-.43,15.12,-22],[-3.89,12.64,-21],[-4.07,8.44,-18],[-2.61,5.08,-17],[1,3.23,-16],[5.63,2.64,-16.81],[8.32,3.04,-18.73]]
  sweep(path,(t,a)=>[(1.13+.061*sin(12*a))*(1-t)**1.91+.047,.89*(1-t)**1.74+.061],t=>color(indigo).lerp(color(silver),t),'Shell',[0,0,1],154,34)
  for(let j=0;j<4;j++)wing([[5.76,2.79,-17],[7.84,2.54+j*.23,-18],[10.11,2.11+j*.76,-19.8]],.54,silver,pale,[0,1,0],.26)
  sweep([[0,9.23,-14.1],[-.98,6.84,-13.31],[-3.52,3.26,-13.01]],t=>[.22*(1-t)+.023,.31*(1-t)+.018],()=>silver,'Shell',[1,0,0])
}
function archer(x,y,z){
  const p=(a,b,c)=>[x+a,y+b,z+c]
  const gold='#d2a658',skin='#e8bea0'
  for(const k of [-1,1]){
    const foot=p(k*.182,.074,k*.083),knee=p(k*.119,.43,-.04)
    rod('Shell',skin,p(k*.081,.79,0),knee,.077,.89,14)
    rod('Shell',skin,knee,foot,.061,.63,14)
    oval('Cloth',indigo,foot,[.068,.078,.121])
    rod('Cloth',pale,p(k*.15,1.29,0),p(k*.219,1.07,.028),.081,.73,14)
    rod('Cloth',silver,p(k*.219,1.07,.028),p(k*.32,.89,-.066),.067,.57,14)
    oval('Cloth',indigo,p(k*.32,.897,-.066),[.046,.074,.046])
  }
  const g=loft(44,60,(t,a,pole)=>{
    const s=pole?0:.162+.32*(1-t)**3+.032*cos(9*a)*(1-t)
    return [s*cos(a),.695+.67*t+.061*(1-t)*sin(4*a),s*.71*sin(a),tone(pale,.92+.079*cos(a*9))]
  })
  cast(g,'Cloth','#ffffff',[x,y,z])
  for(const [level,d,s,c] of [[.989,.211,.069,indigo],[1.06,.179,.032,gold],[1.09,.177,.018,indigo]]){
    const sash=loft(8,48,(t,a,pole)=>{
      const w=pole?0:d*(.99+.036*cos(t*PI))
      return [w*cos(a),level+s*(t-.5)+.008*cos(3*a),w*.78*sin(a),color(c)]
    })
    cast(sash,'Cloth','#ffffff',[x,y,z])
  }
  for(const height of [.02,.057]){
    const trim=Array.from({length:73},(_,i)=>{
      const a=tau*i/72,t=.05+height,d=.172+.32*(1-t)**3+.032*cos(9*a)*(1-t)
      return p(d*cos(a),.695+.67*t+.061*(1-t)*sin(4*a),d*.72*sin(a))
    })
    wire('Cloth',height<.03?indigo:gold,trim,.008,5)
  }
  for(const k of [-1,1]){
    const waist=p(0,1.045,.147),strap=p(k*.151,1.29,.073)
    rod('Cloth',indigo,waist,strap,.017,.73)
    oval('Copper',gold,strap,[.024,.027,.024])
    for(let j=0;j<6;j++){
      const t=j*.11
      const a=p(k*.16+k*t*.114,1.258-t*.31,.044)
      oval('Cloth',j===4?indigo:silver,a,[.081,.048,.085],[0,0,.45*k])
    }
    rod('Cloth',indigo,p(k*.182,.075,k*.083),p(k*.16,.242,k*.035),.062,.87)
  }
  oval('Shell',skin,p(0,1.489,-.022),[.124,.152,.123])
  oval('Cloth',gold,p(0,1.544,.013),[.164,.17,.142])
  for(let i=0;i<46;i++){
    const a=i*tau/46,u=.131*cos(a),w=.129*sin(a)
    wire('Cloth',tone(gold,r(.63,1.33)),[p(u*.31,1.692,w*.3),p(u,1.61,w),p(u-.043,1.49,w+.036),p(u-.139,1.42+r(-.076,.07),w+.049)],.015,5)
  }
  wire('Timber','#77502b',[p(.61,1.68,-.081),p(.49,1.41,.062),p(.36,.92,-.006),p(.46,.47,.021),p(.73,.23,-.1)],.024,8)
  rod('Copper',gold,p(.61,1.68,-.081),p(.73,.23,-.1),.003)
  for(let j=0;j<9;j++){
    const t=j/9
    const u=.38+.213*t
    wing([p(u,1+t*.52,.012),p(u+.089,1.097+t*.52,.021),p(u+.159,1.274+t*.5,.03)],.044,dusk,silver,[1,0,0])
  }
  wire('Cloth',indigo,[p(0,.8,.21),p(.46,.67,.16),p(.92,.81,.046),p(1.31,.74,.14)],.026)
}
export function compose(){
  const h=(x,z)=>.063*fb(x*1.06,z*.99)+.019*noise(x*6,z*7)+.16*abs(x)+.51*fb(x*.06,z*.08)
  ground('Land',-142,-135,142,130,392,392,(x,z)=>[h(x,z),tone('#728038',.71+.32*fb(.89*x,.84*z))])
  const tufts=meadow(h,23700,()=>[r(-9,9),r(-8,9),r(.1,.51)],['#233529','#919d45'])
  meadow(h,2501,()=>[r(-3,3),r(-3,2),r(.19,.42)],['#f7cf53','#f9edd4'],true)
  for(const k of [-1,1]){
    for(let j=0;j<24;j++){
      const x=k*r(3.3,10),z=r(-4,6)
      bush('#31482b',[x,h(x,z)+.116,z],r(.16,.58),j)
    }
    for(let j=0;j<18;j++){
      const x=k*r(12,41),z=r(-64,-31)
      blade([x+k*10,-2,z],[r(1.1,3.28),r(9,17),1.7],k*.29,.024,j%7,'#bec5d3')
    }
  }
  for(let j=0;j<7;j++)stoneAt('#707577',[4.65+r(-.66,.47),1.21,-1.71+j*.36],[.5,1.43,.66],[.12,.067,.76],7,j)
  for(let j=0;j<6;j++)rod('Bark','#493f32',[-5.4+j*.51,.23,2],[-5.76+j*.54,1.87-.13*j,1.73],.039)
  wire('Bark','#584533',[[-5.51,1.68,1.76],[-4.16,1.29,1.91],[-2.94,1.34,1.59]],.029)
  archer(-.26,h(-.26,0),0)
  dragon()
  bank(0,7,-89,39,23,98,4.1)
  for(let i=0;i<6;i++)cumulus(r(-63,63),r(8,29),-89,r(6,12))
  for(let i=0;i<78;i++){
    const a=r(0,tau),x=r(-5,6),z=r(-3.5,2),y=h(x,z)
    if(abs(x)<.47)continue
    const u=x+.14*cos(a),v=z+.14*sin(a),height=r(.18,.51)
    rod('Grass','#67703d',[x,y,z],[u,y+height,v],.004,.67,5)
    for(let j=0;j<6;j++){
      const b=j*tau/6
      oval('Petal','#fff4b3',[u+.029*cos(b),y+height,v+.029*sin(b)],[.026,.009,.016],[.4,-b,0],8)
    }
    oval('Glow','#ffda61',[u,y+height+.01,v],[.017,.012,.017],[],7)
  }
  return {title:'Người bảo hộ',aspect:1200/675,fov:42.43,views:[{n:0,eye:[0,.96,10.51],target:[0,3.56,0]}],
    grid:{},lots:[],foliage:{tufts},near:.068,far:440,sun:v(.92,.62,.34).normalize().toArray(),exposure:-.16,energy:8.79,
    mist:[19,158],haze:.49,air:[.73,1.12,1.72],horizon:[1.82,2.23,2.89],zenith:[.064,.21,.66],skyHeight:.41,skySign:1,skylight:.52,bloom:.21,lights:[[.44,2.7,-1.33,131,1,.87,.62,1.15]]}
}
