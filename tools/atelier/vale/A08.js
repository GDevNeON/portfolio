import {v,r,PI,tau,sin,cos,abs,noise,fb,ease,clamp,ground,stoneAt,color,tone,wire,oval,torus,rod,loft,cast} from './form.js'
import {bank,cumulus,billow} from './clouds.js'
import {fall,mesa,flock} from './escarpment.js'
import {bush,tree,meadow} from './growth.js'
import {blade} from './stonework.js'
import {cluster} from './mineral.js'
import {sweep} from './fauna.js'

function globe(x,y,z,s,large){
  const glass=loft(136,154,(t,a,pole)=>{
    const d=pole?0:sin(t*PI),u=d*cos(a),b=-cos(t*PI),w=d*sin(a)
    const n=fb(u*3+b,b*5+w*2),q=sin(b*12+w*5+n*3)
    const c=color('#427be9').lerp(color('#f0eeff'),clamp(.47+n*.43+b*.6))
    c.lerp(color('#e575fb'),ease((q-.39)*1.7))
    c.lerp(color('#85ffff'),ease((-.68-q)*4))
    return [u,b,w,c]
  })
  cast(glass,'Crystal','#ffffff',[x,y,z],[s,s,s])
  const helix=(t,phase,d)=>{
    const a=t*2.8*PI+phase+.46*sin(12*t+phase)
    const lat=(t-.5)*2.51+.29*sin(1.57*a+t*6+phase)+.093*cos(3*a)
    return [x+s*d*cos(a)*cos(lat),y+s*d*sin(lat),z+s*d*sin(a)*cos(lat)]
  }
  for(let j=0;j<7;j++){
    const p=Array.from({length:86},(_,k)=>helix(k/85,j*2.399,1.018))
    wire(j%2?'Glow':'Azure',j%2?'#52c6ff':'#c23ed1',p,s*(j%2?.004:.018),6)
    for(let k=0;k<12;k++)oval('Glow','#fed2ff',helix(r(.19,.88),j*2.399,1.022),[s*.016,s*.016,s*.016],[],8)
  }
  if(large){
    for(let j=0;j<3;j++){
      const phase=.49+j*1.79
      const points=Array.from({length:65},(_,n)=>{
        const t=n/64,a=phase+t*2.63
        const lat=-.86+.37*j+t*.71+.19*sin(t*4.6+j)
        const d=s*1.101
        return [x+d*cos(a)*cos(lat),y+d*sin(lat),z+d*sin(a)*cos(lat)]
      })
      sweep(points,t=>[s*(.006+.082*sin(PI*t)**.74),s*.012,t*PI*.49],
        t=>color('#5237bb').lerp(color('#c755ef'),t),'Azure',[0,1,0],96,14)
      wire('Glow','#85f3ff',points,s*.0038,6)
    }
    for(const k of [-1,1]){
      const path=[]
      for(let i=0;i<=16;i++){
        const angle=-1.19+2.53*i/16
        path.push([x+k*s*1.82*cos(angle),y+s*1.64*sin(angle)-.396*s,z+.21*s*sin(angle*.61)])
      }
      sweep(path,(t,a)=>[s*(1-t)*.239*(1+.07*cos(a*5)),s*(1-t)*.35],(t,a)=>tone('#ffbc34',.83+.22*cos(5*a)),'Copper',[1,0,0],91,13)
    }
  }
}
const ridge=x=>5.27+.175*x+.0045*x*x
const field=(x,z)=>{
  const d=z+.38*x+16+2.11*sin(x*.19)
  const y=ridge(x)+1.23*fb(x*.077,z*.079)+.121*noise(.76*x,z)
  const wing=ease((21-abs(d)+fb(.21*x,.11*z)*1.1)/19)
  const side=8.6*ease((abs(x)-7)/16)
  const front=ease((z+3)/13)
  const pool=1-ease((Math.hypot(x-4,z-6)-3.71)/1.24)
  return -3.36+(1-front)*(y+3.36)*wing+front*(4.76+side+1.42*fb(.23*x,.23*z))-4.31*pool
}
export function compose(){
  ground('Land',-103,-116,103,79,476,454,(x,z)=>{
    const h=field(x,z),w=fb(x*.21,z*.256)
    const c=color('#179668').lerp(color('#c1ea22'),clamp(.31+.64*w+.29*noise(x*.36,z*.6)))
    if(z>4)c.lerp(color('#123675'),ease((z-4)/8)*.86)
    return [h,c]
  })
  globe(-6,20.93,-77,10.82,true)
  globe(4.2,3.04,6.21,.897,false)
  for(let j=0;j<6;j++)torus('Glow','#59d7ff',[4.2,.11+j*.022,6.21],1.1+j*.34,.014,[PI/2,0,0],76)
  for(let j=0;j<13;j++){
    const a=j*tau/13,u=4+cos(a)*5.31,w=6+sin(a)*5.71
    cluster(u,field(u,w),w,r(1.13,3.27),'#37edfb',10)
  }
  for(let j=0;j<5;j++){
    const path=[]
    for(let k=0;k<76;k++){
      const x=-31+k,z=-.38*x-16-2.11*sin(x*.19)+j*.56
      path.push([x,field(x,z)+.19,z])
    }
    wire('Petal',['#fb42a4','#ffcc27','#f78345','#de55df','#d2ff2e'][j],path,.071,6)
  }
  for(const k of [-1,1]){
    for(let j=0;j<24;j++){
      const u=k*r(32,87),z=r(-142,-49)
      blade([u,-3,z],[r(3,11),r(24,71),r(3.6,13)],k*r(-.07,.24),r(-.24,.23),j%7,j%2?'#4abbf2':'#67529f')
    }
    for(let j=0;j<6;j++){
      const x=k*r(24,61),z=r(-95,-48)
      const y=r(11,24)
      mesa(x,y,z,10,27,12,'#2dba75',j,'#3750a0')
      for(let i=0;i<19;i++)bush('#178b61',[x+r(-7,7),y+.58,z+r(-6,6)],r(.81,3.1),i)
    }
  }
  mesa(-19,12,-36,8.16,22,9.42,'#719f36',7,'#3959a6')
  fall(-18.6,12.1,-28.26,5.1,14.3,1.22)
  flock(-9.56,3.46,-6,49,4.61,.62)
  for(let i=0;i<318;i++){
    const a=r(-21,21),z=r(-26,5),h=field(a,z)
    if(h<.13||abs(a-4)<4&&z>0)continue
    const s=r(.13,.53)
    stoneAt('#446f89',[a,h-.15,z],[s,s*.71,s*.68],[.19,r(0,PI),.2],2,i%7)
  }
  const tufts=meadow((x,z)=>field(x,z)>.47?field(x,z):NaN,16519,()=>[r(-32,32),r(-31,17),r(.19,.52)],['#088a76','#d0ec2a'])
  for(let i=0;i<64;i++){
    const x=r(-37,37),z=r(-36,18),y=field(x,z)
    if(abs(x)<11||y<.6)continue
    bush(i%3?'#126955':'#6048b3',[x,y+.21,z],r(.51,1.55),i)
    if(i%5===0)tree(x,y,z,r(3,5),'#21996e')
  }
  for(const k of [-1,1]){
    const x=12*k,z=13,y=field(x,z)
    rod('Bark','#075472',[x,y,z],[x-.83*k,y+3.51,z],.21,.19)
    for(let j=0;j<11;j++){
      const a=j*2.399
      const scale=r(1.13,2.15),lift=.43+.22*cos(a)+.031*j
      const root=[x-.83*k*j/11,y+3.51*j/11,z]
      const point=(t,w=0)=>[scale*t*cos(a)-w*sin(a),
        t*lift+.47*sin(PI*t)+.136*w*sin(4*a)+.19*abs(w),scale*t*sin(a)+w*cos(a)]
      const leaf=loft(32,16,(t,b,pole)=>{
        const span=pole?0:sin(PI*t)**.76
        const w=cos(b)*(.43+.053*sin(t*47+a))*span
        const p=point(t,w)
        p[1]+=.041*span*sin(b)
        return [...p,tone('#6dceb6',.56+.38*t+.13*cos(t*31-abs(w)*8))]
      })
      cast(leaf,'Leaves','#197991',root)
      const vein=(t,w=0)=>point(t,w).map((d,i)=>d+root[i]+(i===1?.042:0))
      wire('Leaves','#228597',Array.from({length:13},(_,i)=>vein(i/13)),.022,6)
      for(const sign of [-1,1])for(let n=2;n<9;n++){
        const t=n*.092
        rod('Leaves','#218994',vein(t),vein(t+.096,sign*.32*sin(t*PI)),.012,.23,5)
      }
    }
  }
  bank(0,19,-135,96,19,116,15,'#b9eaff')
  for(const [x,y,z,s] of [[-28,6,-46,5],[23,7,-27,5.2],[-14,3,-52,4.39],[-14,28,-105,11],[29,32,-89,11]])cumulus(x,y,z,s)
  for(let i=0;i<118;i++){
    const x=r(-31,36),z=-.38*x-16-2.11*sin(x*.19)+r(-7.84,7.53)
    if(abs(z+.38*x+16+2.11*sin(x*.19))<2.4||abs(x)<6.7)continue
    const h=field(x,z)
    if(h>.63)bush(i%4?'#067768':'#377b36',[x,h+.23,z],r(.51,1.82),i,true)
  }
  for(const [x,z] of [[-7.31,11.56],[7.81,9.77],[-9.76,12.72],[9.08,11.97]]){
    for(let i=0;i<22;i++){
      const u=x+r(-1.7,1.7),w=z+r(-1.46,1.46)
      bush(i%6?'#0b6a72':'#3e5f9a',[u,field(u,w)+.17,w],r(.47,1.14),i,true)
    }
  }
  // A trail of blooming ground cover follows the same undulating crest.
  meadow(field,6200,()=>{
    const x=r(-29,34),z=-.38*x-16-2.11*sin(x*.19)+r(-1.13,3.1)
    return [x,z,r(.16,.46)]
  },['#ff49bd','#fff141'],true)
  for(let j=0;j<66;j++){
    const x=r(7,23),z=r(-13,-4),u=r(.44,2.26)
    billow([x,field(x,z)+.81,z],[u*1.31,u,u],j,'#dcf5ff',6)
  }
  for(let i=0;i<1261;i++){
    const a=i*2.399,d=r(.92,3.13)
    const s=r(.009,.031)
    oval('Glow',i%2?'#57f3ff':'#fff5e9',[4.2+d*sin(a),r(.11,.41)+.51/d,6.21+d*cos(a)],[s,s,s],[],6)
  }
  for(let i=0;i<590;i++){
    const u=r(0,1),s=r(.018,.046)
    oval('Foam','#ddffff',[-19+u*9+r(-2,2),3+u*6+r(-2,2),-23+r(-1.7,1.7)],[s,s,s],[],6)
  }
  for(let j=0;j<28;j++){
    const x=-6+sin(j*2.4)*r(6,12),z=-70+cos(j*2.4)*r(3,8)
    const h=r(9,16)
    blade([x,-4,z],[r(1.63,3.34),h,2.65],r(-.31,.31),j,j%5,'#3b92c2')
  }
  return {title:'Quỹ đạo pha lê',aspect:1920/831,fov:37.9,views:[{n:0,eye:[0,8.11,32],target:[0,8.24,0]}],
    grid:{},lots:[],foliage:{tufts},near:.12,far:620,water:{near:72,far:332,tint:[.021,.36,.71]},
    sun:v(.54,.79,.3).normalize().toArray(),energy:8.46,skylight:.49,exposure:-.25,cloudStrength:.11,skyHeight:.34,skySign:1,
    mist:[24,243],haze:.57,air:[0.11,.71,1.84],horizon:[.32,1.68,3.01],zenith:[.013,.39,1.56],
    lights:[[4.2,3.91,7,421,.07,.71,1,.913],[-3,24,-60,14343,.69,.39,1,5],[-19,9,-19,3724,.51,.86,1,3.61]],bloom:.29}
}
