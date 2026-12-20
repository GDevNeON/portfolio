import {v,fb,noise,tone,color,r,tau,PI,cos,sin,oval,column,torus,wire,rod,block,stoneAt,loft,cast,ground} from './form.js'
import {flock} from './escarpment.js'
import {bank,cumulus,billow} from './clouds.js'

function cat(){
  const coat='#312e28'
  const body=loft(36,32,(t,a,pole)=>{
    const neck=1-.28*t+.19*sin(t*tau)
    const width=pole?0:.092*neck*Math.pow(sin(t*PI),.34)
    const h=.366*t+.011
    return [cos(a)*width,h,sin(a)*width*1.36+.051-.125*t,tone('#dad8c9',.68+.28*t+.14*cos(a*12))]
  })
  cast(body,'Bark',coat,[0,0,0])
  oval('Bark',coat,[0,.36,-.075],[.084,.083,.076],[0,.3,0],26)
  for(const k of [-1,1]){
    oval('Bark',coat,[.061*k,.094,.062],[.075,.091,.107])
    rod('Bark',coat,[.059*k,.204,-.041],[.058*k,.042,-.106],.029,.81,14)
    oval('Bark','#ded1ae',[.064*k,.029,-.118],[.027,.023,.047])
    column('Bark',coat,[.052*k,.431,-.077],.037,.091,.031,13,[.04,0,-k*.24])
    for(let j=0;j<5;j++)rod('Petal','#deddd6',[.051*k,.35+j*.003,-.14],[.128*k,.33+.015*j,-.151],.00088,.2,5)
  }
  wire('Bark',coat,[[.021,.06,.1],[.13,.026,.147],[.17,.03,.109],[.186,.063,.066],[.207,.089,.027],[.261,.076,.031]],.017,9)
  for(let i=0;i<1870;i++){
    const a=r(0,tau),t=r(.04,.98)
    const w=.091*(1-.28*t+.19*sin(t*tau))*Math.pow(sin(t*PI),.34)
    const x=w*cos(a),y=.366*t+.011,z=sin(a)*w*1.36+.051-.125*t
    rod('Bark',tone(coat,r(.67,1.68)),[x,y,z],[x+.011*cos(a),y-.016,z+.01*sin(a)],.0018,.11,4)
  }
}
function posts(){
  for(let i=-18;i<=18;i++){
    const x=i*2.76+1.38
    column('Limestone','#bcbab2',[x,.324,-.31],.088,.648,.94,36)
    for(let j=0;j<4;j++){
      const y=[.04,.574,.611,.635][j]
      column('Copper',j===1?'#574133':'#b3aa94',[x,y,-.31],.091,.023,1,28)
      torus('Copper','#aba596',[x,y+.008,-.31],.089,.004,[PI/2,0,0],28)
    }
    oval('Limestone','#e0ddd3',[x,.642,-.31],[.088,.018,.088],[],20)
    for(const k of [-1,1])block('Limestone',tone('#d6ccb1',r(.67,1.12)),[x+.69*k,-.077,-.291],[1.374,.15,.857],[],true)
  }
}
export function compose(){
  // Physical breakwater. Ocean surface sits below the promenade.
  ground('Rock',-70,-.47,70,62,371,265,(x,z)=>[-.017+.004*fb(x*5,z*5),
    color('#908675').lerp(color('#4c5b68'),.51+.24*noise(x*3,z*3))])
  block('Limestone','#827769',[0,-1.16,12.06],[145,2.18,25.52])
  for(let i=0;i<57;i++){
    const z=r(.51,13),x=r(-7,7)
    const pts=[]
    for(let j=0;j<9;j++)pts.push([x+.049*j,-.009,z+r(-.037,.037)+.026*j])
    wire('Bark','#423f37',pts,r(.001,.003),4)
  }
  for(let i=0;i<2300;i++){
    const z=r(.21,11.5),x=r(-5,5),s=r(.001,.004)
    stoneAt(tone('#726355',r(.48,1.59)),[x,-.013,z],[s,s*.75,s*1.13],[.14,r(0,tau),.3],1,i%7)
  }
  for(let i=0;i<12;i++)block('Plaster','#2c3953',[-14.6,2.3,i*5.67],[5.2,r(4,6.6),5.6])
  posts()
  cat()
  // Cumulonimbus rooted near the far horizon. Independent high wisps,
  // cloud bank at sea level, and a ragged top lit from the west.
  for(const [x,y,z,s] of [[-4,59,-140,14.21],[5,45,-141,12.2],[-4,32,-135,16.44],
    [-16,20,-128,15.1],[-33,9,-146,9.8],[15,11,-142,12.61]]){
    cumulus(x,y,z,s,'#edf7ff',true)
  }
  for(let i=0;i<52;i++){
    const y=r(5,51),x=r(-18,21)+.22*y
    billow([x,y,-152+r(-4,5)],[r(2.6,7.6),r(2.5,5.6),r(4,9)],i)
  }
  bank(0,3.8,-182,44,13,87,5.1,'#d8eeff')
  for(let j=0;j<32;j++){
    const x=r(21,57)
    billow([x,64+.096*x+r(-1.3,1.31),-146+r(-3,3)],[r(2.5,9.1),r(.21,1.7),r(1.3,4.4)],j)
  }
  flock(-7.39,13.6,-31,11,1.72,.42)
  flock(7.76,14.7,-32,19,2.76,.36)
  return {title:'Bờ biển',aspect:1153/2048,fov:50,views:[{n:0,eye:[0,1.16,12.92],target:[0,3.931,0]}],
    sun:v(-.91,.49,.24).normalize().toArray(),near:.045,far:2600,water:{near:72,far:2400,tint:[.008,.38,.72],level:-1.52},
    grid:{quay:140},lots:[],foliage:{},mist:[68,648],haze:.16,air:[.063,.35,.87],
    horizon:[.024,.48,1.53],zenith:[.001,.031,.154],skyHeight:.54,skySign:1,cloudStrength:.079,skylight:.52,
    energy:9.7,exposure:-.21,bloom:.11}
}
