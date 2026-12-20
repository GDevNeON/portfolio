import {v,PI,tau,r,sin,cos,abs,fb,noise,tone,ground,stoneAt,rod,oval,column,block,wire,torus} from './form.js'
import {bush,meadow,tree} from './growth.js'
import {mesa,flock} from './escarpment.js'
import {bank,cumulus} from './clouds.js'
import {blade} from './stonework.js'
import {pilgrim} from './figures.js'

const chalk='#dfebe8',shadow='#354b77',leaf='#248977',gold='#ba9962'
function ruin(x,z,y,h,s,n,sculpt=false){
  const pos=(a,d,t)=>[x+sin(a)*d,y+t,z+cos(a)*d]
  // Full fluted core extents and individual shafts. The broken rim is
  // different on every side rather than clipped to one projected edge.
  column('Limestone',chalk,[x,y+h*.397,z],s*.738,h*.844,.862,n)
  for(let j=0;j<n;j++){
    const a=j*tau/n,cap=h*r(.82,1.075)
    const w=2*s*Math.tan(PI/n)
    const d=s*.88
    block('Plaster',tone(chalk,r(.74,1.12)),pos(a,d,cap*.5),[w*.736,cap,s*.29],[0,a,0],true)
    for(const k of [-1,1]){
      const u=a+k*PI/n*.66
      column('Limestone',chalk,pos(u,s*1.016,.48*cap),w*.104,.96*cap,.84,14)
      for(const t of [.18,.28,.69,.82,.937])column('Copper',gold,pos(u,s*1.014,t*cap),w*.13,w*.067,1,13)
    }
    for(let i=0;i<6;i++){
      const t=.29*cap+i*cap*.09
      block('Glass',shadow,pos(a,s*1.033,t),[w*.19,.055*h,s*.018],[0,a,0])
      block('Limestone',chalk,pos(a,s*1.058,t-.03*h),[w*.31,w*.084,w*.18],[0,a,0])
    }
    if(sculpt){
      const arch=Array.from({length:16},(_,i)=>{
        const t=PI*i/15
        return pos(a+.35*tau/n*cos(t),s*1.084,.21*h+.58*w*sin(t))
      })
      block('Glass',shadow,pos(a,s*1.033,h*.153),[w*.65,h*.117,.08],[0,a,0])
      wire('Limestone',chalk,arch,.155,7)
      for(const k of [-1,1])column('Limestone',chalk,pos(a+k*.35*tau/n,s*1.084,.15*h),.127,h*.12,.94,10)
      for(let i=0;i<7;i++){
        const t=r(.19,.84)
        const p=pos(a,s*1.02,t*cap)
        stoneAt('#a6bbc6',p,[w*.23,w*.91,w*.16],[r(-.3,.41),a,r(-.1,.1)],3,i)
      }
    }
    stoneAt(chalk,pos(a,d,cap-.43),[w*.36,w*r(.29,.61),s*.16],[.31,a,.21],4,j%9)
  }
  for(const t of [.05,.082,.217,.235,.273,.641,.663,.758]){
    column('Limestone',chalk,[x,y+h*t,z],1.09*s,s*.096,.971,48)
    torus('Copper',gold,[x,y+h*t+.03*s,z],1.091*s,s*.008,[PI/2,0,0],64)
  }
  for(let j=0;j<34;j++){
    const a=r(0,tau),t=r(.12,.93),w=r(.029,.101)*s
    for(let k=0;k<7;k++)bush(j%5?leaf:'#e487bd',pos(a+.058*sin(k*.73),s*1.027,t*h-k*w*.72),w,k)
  }
}
function cottage(x,y,z,w){
  const wood='#52372d',tile='#25465d',grass='#71a844'
  block('Plaster','#dbbb89',[x,y+w*.3,z],[w,w*.63,w*1.04],[],true)
  const front=z+w*.54
  for(const k of [-1,1]){
    for(let j=0;j<25;j++){
      const a=j/25,b=(j+1)/25
      const pt=(u,Z)=>[x+k*w*(.62*u+.051*sin(u*PI)),y+w*(1.13-.61*u+.081*sin(PI*u*2)),Z]
      const p=pt(a,z),q=pt(b,z)
      const slope=Math.atan2(q[1]-p[1],q[0]-p[0])
      const length=Math.hypot(q[0]-p[0],q[1]-p[1])
      const mx=(p[0]+q[0])*.5,my=(p[1]+q[1])*.5
      block('Azure',tile,[mx,my,z],[length+.023,.139,w*1.31],[0,0,slope])
      for(const s of [-1,1])block('Timber',wood,[mx,my-.034,z+s*w*.661],[length+.035,.219,.148],[0,0,slope])
      for(let i=0;i<15;i++){
        const u=z+(i/14-.5)*w*1.26
        block('Azure',tone(tile,r(.6,1.25)),[mx,my+.081,u],[length+.023,.052,w*.088],[0,0,slope])
        if(r()<.19)bush(grass,[mx,my+.139,u],r(.126,.26),i)
      }
    }
    column('Timber',wood,[x+.41*k*w,y+.376*w,front],.157,w*.78,1.06,16)
    block('Timber',wood,[x+.43*k*w,y+.38*w,z],[.149,.221,w*1.21])
  }
  block('Timber',wood,[x,y+w*.287,front],[w*.44,w*.59,.14],[],true)
  for(let j=0;j<9;j++)block('Timber',tone('#93553b',r(.61,1.04)),[x+(j-4)*w*.043,y+w*.266,front+.07],[w*.041,w*.54,.096])
  for(let j=0;j<3;j++)block('Copper',gold,[x,y+w*(.12+.16*j),front+.15],[w*.386,.053,.041])
  block('Timber',wood,[x,y+w*.58,front],[w*.98,.22,.24])
  column('Limestone','#d4ae88',[x,y+.754*w,z],w*.34,.84*w,1,32,[PI/2,0,0])
  oval('Glow','#f29e4c',[x,y+.77*w,front+.029],[.158*w,.158*w,.051])
  torus('Timber',wood,[x,y+.77*w,front+.091],.173*w,.049*w,[0,0,0])
  for(let j=0;j<6;j++){
    const a=j*PI/6
    rod('Copper',gold,[x-.16*w*cos(a),y+.77*w-.16*w*sin(a),front+.191],[x+.16*w*cos(a),y+.77*w+.16*w*sin(a),front+.191],.022)
  }
}
const meadowY=(x,z)=>.25+.28*fb(.31*x,.28*z)+.042*noise(x*3,z*2)+.17*abs(x)+.024*z
export function compose(){
  ground('Land',-63,-11,63,67,342,291,(x,z)=>[meadowY(x,z),tone('#436756',.78+.22*fb(x*.37,z*.42))])
  ground('Land',-392,-482,392,-11,212,228,(x,z)=>[-12+3*fb(x*.028,z*.037),'#253b75'])
  mesa(-31,28,-142,19,51,28,'#648884',1,'#3b567f')
  ruin(-29,-145,24,73,6.45,11,true)
  for(let j=0;j<11;j++){
    const a=j*tau/11
    const x=-31+cos(a)*14,z=-142+sin(a)*18
    ruin(x,z,14,r(13,26),r(1.1,1.81),7)
  }
  for(const [x,z,w,h] of [[4,-217,15,36],[37,-143,8,23],[-69,-112,20,73],[-49,-123,9,27]]){
    mesa(x,h-7,z,w,h+14,w*1.21,'#56a589',w,'#304e75')
    ruin(x,z,h-9,h*.93,w*.19,7,true)
    for(let j=0;j<17;j++){
      const a=j*tau/17
      blade([x+w*.91*cos(a),-5,z+w*.91*sin(a)],[w*.21,r(.61,1.24)*h,w*.27],r(-.29,.27),a,j%5,'#619cb2')
    }
  }
  ruin(31.51,-88,3,58,1.39,7,true)
  for(const [x,y,z,w,h] of [[19,32,-98,3.2,10],[51,19,-73,3.91,8],[44,50,-101,7,11],[29,14,-164,3.7,11],[21,19,-115,1.58,4],[-59,28,-95,3.19,9]]){
    mesa(x,y,z,w,h,w*.85,'#4ca587',Math.floor(h),'#44557c',true)
    for(let i=0;i<8;i++)bush(leaf,[x+r(-.62,.62)*w,y+.26,z+r(-.64,.64)*w],w*r(.11,.32),i)
    if(x===19)ruin(x,z,y-.51,5.6,.53,7)
  }
  for(let j=0;j<78;j++){
    const x=r(-198,183),z=r(-319,-185)
    blade([x,-12,z],[r(3,8),r(12,44),r(3,7)],r(-.26,.26),r(0,tau),j%8,'#a1cddf')
  }
  for(const [x,z,w] of [[10.46,2.15,3.43],[18.11,-2,4.42],[8.59,-8.1,3.16]])cottage(x,meadowY(x,z)-.12,z,w)
  for(const [x,z,h] of [[-8.71,8,3.39],[-11,4,6.11],[10.18,8,8.24],[13.1,1,7.15]]){
    tree(x,meadowY(x,z)-.28,z,h,leaf,x>0?-.24:.33,true)
  }
  const tufts=meadow(meadowY,14490,()=>[r(-14,14),r(-10,16),r(.08,.33)],['#133958','#578152'])
  for(let j=0;j<190;j++){
    const x=r(-13,13),z=r(-9,14)
    if(abs(x)<5.1)continue
    bush(j%6?'#155c4c':'#713e8b',[x,meadowY(x,z),z],r(.17,.48),j)
  }
  pilgrim(6.64,meadowY(6.64,1.81),1.81,1.61,'#85356f',0,true)
  flock(14,23,-78,24,7.38,.57,'#335166')
  bank(0,-3.46,-215,94,61,101,4)
  for(let i=0;i<78;i++){
    const a=i*tau/78,scale=r(1.74,5.56)
    const x=-32+18*cos(a),z=-139+26*sin(a),y=r(-6,19)
    stoneAt('#456183',[x,y,z],[scale,scale*2.66,scale],[.12,r(0,PI),r(-.39,.39)],6,i%7)
    if(i%3===0)bush(leaf,[x,y+scale*2.57,z],scale*.9,i)
  }
  for(let i=0;i<48;i++){
    const x=r(-10,-1.19),z=r(-12,-5),s=r(.32,1.46)
    stoneAt('#446077',[x,meadowY(x,z)-s*.4,z],[s,s*.61,s],[.13,i,.2],4,i%6)
  }
  for(let i=0;i<5;i++){
    const x=4.5+i*.614,z=-4+i*.69
    column('Limestone',chalk,[x,meadowY(x,z)+.48,z],.14,1.14,.74,12)
    oval('Copper',gold,[x,meadowY(x,z)+1.1,z],[.134,.18,.134])
  }
  for(let j=0;j<13;j++)cumulus(r(-91,91),r(32,62),-199,r(11,25))
  return {title:'Thành cổ giữa trời',aspect:1920/943,fov:37.51,views:[{n:0,eye:[0,4.35,22],target:[0,7.01,0]}],grid:{},lots:[],foliage:{tufts},
    near:.13,far:930,water:{near:143,far:571,tint:[.023,.36,.51],level:-2.7},
    sun:v(-.71,.63,.21).normalize().toArray(),energy:10.11,skylight:.49,exposure:.016,
    mist:[60,456],haze:.72,air:[.34,1.26,2.37],horizon:[.81,2.13,3.88],zenith:[.016,.25,1.28],skyHeight:.34,skySign:1,bloom:.21}
}
