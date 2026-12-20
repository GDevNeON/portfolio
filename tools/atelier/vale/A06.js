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
    const rib=.153*abs(sin(t*PI*8))
    const width=(.48+.76*camber)*(2.13+4.19*t)*s
    const fall=t*arc+1.06*camber*camber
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
function dragon(){
  const body=[[0,24,-21],[.2,15.1,-18],[.1,12.6,-16.34],[.33,10.86,-14.61],[.06,8.6,-12.9],[-.24,7.96,-12.1]]
  sweep(body,(t,a)=>{
    const s=.17+1.32*Math.pow(sin(t*PI),.57)+.091*cos(16*a)
    return [s,s*.86]
  },(t,a)=>color(dusk).lerp(color(silver),.6+.21*cos(8*a)+.14*sin(76*t)),'Shell',[1,0,0],136,46)
  const curve=new T.CatmullRomCurve3(body.map(p=>v(...p)))
  for(let j=1;j<20;j++){
    const t=j/25,base=curve.getPoint(t),f=curve.getTangent(t)
    const u=v(1,0,0).cross(f).normalize(),w=f.clone().cross(u)
    const s=.19+1.32*Math.pow(sin(PI*t),.57)
    for(let m=0;m<17;m++){
      const a=m*tau/17+.16*(j%2)
      const d=u.clone().multiplyScalar(cos(a)).addScaledVector(w,sin(a))
      const p=base.clone().addScaledVector(d,s*.91)
      const tip=p.clone().addScaledVector(f,-.83).addScaledVector(d,.37)
      rod('Shell',tone(m%3?dusk:silver,r(.7,1.2)),p.clone().addScaledVector(d,-.084),tip,s*.183,.041,5)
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
  torus('Glow','#ffc243',[.45,9.18,-10.77],.856,.046,[.07,.04,.09],96)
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
  oval('Cloth',indigo,p(0,1.04,.01),[.185,.113,.14])
  oval('Shell',skin,p(0,1.489,-.022),[.124,.152,.123])
  oval('Cloth',gold,p(0,1.544,.013),[.164,.17,.142])
  for(let i=0;i<46;i++){
    const a=i*tau/46,u=.131*cos(a),w=.129*sin(a)
    wire('Cloth',tone(gold,r(.63,1.33)),[p(u*.31,1.692,w*.3),p(u,1.61,w),p(u-.043,1.49,w+.036),p(u-.139,1.42+r(-.076,.07),w+.049)],.015,5)
  }
  wire('Timber','#77502b',[p(.61,1.68,-.081),p(.49,1.41,.062),p(.36,.92,-.006),p(.46,.47,.021),p(.73,.23,-.1)],.024,8)
  rod('Copper',gold,p(.61,1.68,-.081),p(.73,.23,-.1),.003)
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
  return {title:'Người bảo hộ',aspect:1200/675,fov:42.43,views:[{n:0,eye:[0,.96,10.51],target:[0,3.56,0]}],
    grid:{},lots:[],foliage:{tufts},near:.068,far:440,sun:v(.92,.62,.34).normalize().toArray(),exposure:-.16,energy:8.79,
    mist:[19,158],haze:.49,air:[.73,1.12,1.72],horizon:[1.82,2.23,2.89],zenith:[.064,.21,.66],skyHeight:.41,skySign:1,skylight:.52}
}
