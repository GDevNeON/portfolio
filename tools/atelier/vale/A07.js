import {v,PI,tau,cos,sin,r,block,column,torus,lathe,rod,oval,wire} from './form.js'
import {bank,billow,cumulus} from './clouds.js'
import {manta} from './fauna.js'

const bronze='#c77839',cream='#ffdb8d',dark='#342540',wood='#7b4136',fabric='#f2ab46'
function gondola(x,y,z,size,detail=false){
  const at=(a,b,c)=>[x+a*size,y+b*size,z+c*size]
  function pier(d,h,a,b,ratio,c,segments=32){
    column(c===dark?'Masonry':'Copper',c,at(0,h,0),d*size,a*size,ratio,segments,[0,b,0])
  }
  const around=(a,d,h)=>at(d*cos(a),h,d*sin(a))
  const sections=detail?80:30
  const profile=[[.005,-.31],[.41,-.3],[.66,-.25],[.87,-.18],[1,-.032],[.996,.018],[.94,.089],[.81,.165],[.56,.22],[.28,.252],[.04,.258],[.001,.256]]
  lathe('Cloth',fabric,[x,y,z],profile.map(([a,b])=>[a*size,b*size]),sections)
  for(let i=0;i<sections;i++){
    const a=tau*i/sections
    if(detail){
      wire('Copper',i%5===0?cream:bronze,profile.slice(1,-1).map(([d,h])=>around(a,d*1.004,h)),size*.0034,5)
      const rim=(alpha,h,d)=>around(alpha,d,h)
      const b=a+PI/sections
      for(const k of [-1,1]){
        rod('Copper',cream,rim(a,-.033,1.006),rim(b+k*PI/sections,-.098,.961),size*.006,.94,7)
        rod('Timber',dark,rim(b,-.175,.883),rim(b+k*PI/sections,-.266,.701),size*.008,1,6)
      }
      oval('Glow','#ffc368',rim(b,-.054,.996),[size*.009,size*.009,size*.009],[],8)
      for(const k of [-1,1])rod('Copper',cream,around(b-.024*k,.92,-.115),around(b+.025*k,.996,-.018),size*.005,.95,5)
    }
    if(i%2===0){
      rod('Copper',bronze,around(a,.724,-.219),around(a,.384,-.45),size*.009,.84,6)
      rod('Timber',dark,around(a,.416,-.425),around(a,.26,-.793),size*.017,.59,8)
    }
  }
  for(const [d,h,b] of [[.979,-.061,.013],[.859,-.17,.009],[.814,.167,.007],[.37,-.461,.013]]){
    torus('Copper',cream,at(0,h,0),d*size,b*size,[PI/2,0,0],sections)
  }
  pier(.463,-.441,.078,0,1.03,bronze)
  pier(.381,-.578,.263,0,.87,dark)
  pier(.448,-.74,.074,0,1.11,bronze)
  pier(.137,-1.036,.548,0,1.9,dark)
  pier(.19,-1.254,.108,0,1.184,wood)
  pier(.022,-1.55,.56,0,6.5,bronze)
  pier(.033,.44,.42,0,.09,bronze)
  for(let j=0;j<(detail?48:12);j++){
    const n=detail?48:12,a=j*tau/n
    const pos=around(a,.382,-.591)
    block('Glow',j%3===1?'#ffc279':'#905848',pos,[.036*size,.081*size,.021*size],[0,PI/2-a,0])
    if(j%4===0)rod('Timber',wood,around(a,.31,-.791),around(a,.22,-1.19),.012*size,.61)
  }
  if(detail){
    for(let j=0;j<24;j++){
      const a=tau*j/24,k=j%3
      const [u,b,w]=around(a,.492,-.77),d=size*.094,h=size*(.096+.053*k)
      block('Timber',wood,[u,b+h*.5,w],[d,h,d],[0,-a,0],true)
      column('Copper',bronze,[u,b+h+d*.89,w],d*.96,d*1.81,.06,6,[0,-a,0])
      for(const s of [-1,1])for(let n=0;n<3;n++){
        block('Glow',cream,[u+cos(a)*d*.51-s*sin(a)*d*.23,b+.61+n*.81,w+sin(a)*d*.51+s*cos(a)*d*.23],[d*.043,.37,d*.121],[0,-a,0])
      }
    }
    for(let j=0;j<8;j++){
      const a=j*tau/8
      const p=around(a,.42,-.76),q=around(a,.73+.16*cos(3*a),-.91+.156*sin(5*a))
      const start=around(a,.39,-.695)
      for(const k of [-1,1]){
        const rail=(t,h)=>[start[0]*(1-t)+q[0]*t+k*.034*size*sin(a),
          start[1]*(1-t)+q[1]*t+h*size,start[2]*(1-t)+q[2]*t-k*.034*size*cos(a)]
        for(let j=0;j<7;j++){
          rod('Timber',wood,rail(j/7,-.046),rail((j+1)/7,0),.004*size,.91,6)
          rod('Copper',cream,rail(j/7,0),rail(j/7,.051),.002*size,1,6)
        }
        for(const h of [-.046,0,.048])rod('Copper',bronze,rail(0,h),rail(1,h),size*.004,.97,8)
      }
      if(j%2===0){
        const pt=(dx,dy,dz)=>[q[0]+size*dx,q[1]+dy*size,q[2]+size*dz]
        column('Masonry',dark,pt(0,.306,0),.026*size,.24*size,1,12)
        oval('Cloth',fabric,pt(0,.493,0),[.213*size,.095*size,.213*size],[],40)
        torus('Copper',cream,pt(0,.493,0),.213*size,.009*size,[PI/2,0,0],42)
        for(let i=0;i<16;i++){
          const a=tau*i/16
          rod('Timber',dark,pt(0,.26,0),pt(.16*cos(a),.45,.16*sin(a)),size*.004,.84,6)
        }
      }
      rod('Copper',bronze,p,q,.013*size,.93)
      column('Masonry',dark,q,.078*size,.28*size,1.21,12)
      for(let row=0;row<3;row++){
        const h=q[1]+size*(row*.086-.082),d=(.094-.005*row)*size
        column('Copper',bronze,[q[0],h-.033*size,q[2]],d*1.07,.011*size,1,24)
        for(let n=0;n<8;n++){
          const a=tau*n/8
          block('Glow',n%3?'#e99753':'#ffd79b',[q[0]+d*cos(a),h,q[2]+d*sin(a)],
            [.009*size,.037*size,.022*size],[0,-a,0])
        }
      }
      column('Copper',cream,[q[0],q[1]+size*.19,q[2]],.132*size,.121*size,.13,8)
      rod('Timber',wood,q,around(a,.23,-1.23),.012*size,.72)
    }
  }
}

export function compose(){
  const lots=[]
  for(const [x,y,z,s,hero] of [[-32,78,-97,38.41,1],[-57,63,-92,16,1],[-46,47,-96,18,1],
    [-11,62,-91,8,1],[1,58,-94,6,1],[-67,53,-124,13],[66,27,-185,19],[-105,53,-174,9]]){
    gondola(x,y,z,s,hero)
    lots.push({x,y,z,s})
  }
  for(let j=0;j<56;j++){
    const x=r(-175,188),z=r(-389,-168),y=r(4,39),s=r(2.34,9.47)
    gondola(x,y,z,s)
    lots.push({x,y,z,s})
  }
  for(const [p,s,c] of [[[165,21,-503],64,'#3d8898'],[[222,19,-456],17,'#5d8299'],[[207,187,-411],18,'#38516b']]){
    oval('Shell',c,p,[s,s,s],[],72)
  }
  bank(0,1,-158,142,172,332,14)
  for(let j=0;j<146;j++){
    const x=r(-255,261),z=r(-492,97)
    const s=r(9,33)
    billow([x,r(-27,-8),z],[s*1.56,s,s*1.48],j,'#dbecff',11)
  }
  for(const [x,y,z,s] of [[-72,38,-101,19],[-46,15,-83,12],[-28,11,-67,14],[-11,4,-85,16],
    [-18,2,-24,15],[18,9,-46,13],[-92,86,-151,29],[-66,113,-142,26]]){
    cumulus(x,y,z,s,'#e8f5ff',true)
  }
  for(let i=0;i<42;i++){
    const t=i/42
    billow([-69+57*t,76+11*sin(t*4),-84-13*t],[r(1,4.8),r(.88,4.5),r(2,6)],i,'#f4eefa')
  }
  for(let j=0;j<32;j++){
    const t=j/31
    billow([-68+52*t,69+22*t,-59-6*cos(11*t)],[5.8+3*cos(11*t),1.51+.93*sin(9*t),3.41],j,'#c8dbfa')
  }
  cumulus(-48,88,-54,13.11,'#bfcfe6')
  cumulus(-45,31,-42,11.13,'#e4edff')
  manta([23.6,44.98,34.6],4.62,-.37,true)
  for(let i=0;i<11;i++){
    const x=r(26,117),y=r(38,88),z=r(-147,-64)
    manta([x,y,z],r(1.32,3.22),r(-.72,.94))
  }
  return {title:'Thành phố trên mây',aspect:1920/1063,fov:47.7,views:[{n:0,eye:[0,60,75],target:[0,51.68,-21]}],
    grid:{},foliage:{},lots,near:.25,far:1500,sun:v(.71,.81,.33).normalize().toArray(),energy:10.37,skylight:.48,exposure:-.31,
    horizon:[.003,.62,1.65],zenith:[.001,.014,.074],cloudStrength:.09,skyHeight:.27,skySign:1,
    mist:[91,404],air:[.064,.53,.99],haze:.71,bloom:.25}
}
