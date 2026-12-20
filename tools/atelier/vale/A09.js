import {v,PI,tau,r,ease,lathe,sin,cos,abs,fb,noise,tone,ground,stoneAt,rod,oval,column,block,wire,torus} from './form.js'
import {bush,meadow,tree} from './growth.js'
import {mesa,flock} from './escarpment.js'
import {bank,cumulus} from './clouds.js'
import {blade,span} from './stonework.js'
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
const meadowY=(x,z)=>{
  const coast=ease((z+11)/(.01+4.7+1.12*sin(x*1.41)+1.33*fb(x*.29,.13*z)))
  const seabed=-12+3*fb(x*.028,z*.037)
  const hill=.25+.28*fb(.31*x,.28*z)+.042*noise(x*3,z*2)+.17*abs(x)+.024*z
  return seabed+(hill-seabed)*coast
}

function arcade(){
  // Two stepped galleries cut into the headland. Full arches stand on
  // shafts and piers. Landings tie them to the long flight below.
  const tan='#dcdcd2',grey='#7796ad'
  for(const [x,y,z,count] of [[-33,18,-114,5],[-28,10.8,-107,5],[-52,21,-101,4]]){
    block('Rock',grey,[x+2.8*(count-1),y*.5-3,z-5],[count*5.6,y+9,8.7],[],true)
    for(let i=0;i<count;i++){
      const u=x+i*5.6
      span(u,y,z,3.21,2.88,3.42,tan,'#a2c2d7')
      for(const f of [-1,1]){
        const px=u+f*2.264
        column('Limestone',tan,[px,y*.5-2,z],1.06,y+4,.81,16)
        for(const h of [-2.64,-1.8,4.77]){
          column('Copper',gold,[px,y+h,z],1.05,.16,1.06,16)
        }
      }
      for(let k=0;k<11;k++){
        const v=u+r(-2.43,2.43)
        const h=r(.43,1.19)
        const w=r(.38,1.33)
        bush(k%5?leaf:'#e981bb',[v,y+5.11-h,z+1.76],w,k)
        if(k%4===0)for(let n=0;n<6;n++)bush(leaf,[v+.26*sin(n),y+4.23-n*.54,z+1.88],w*.67,n)
      }
    }
  }
  for(let j=0;j<81;j++){
    const t=j/80,x=-24-t*8.43,z=-75-t*23,y=-2.61+t*17.94
    block('Masonry','#adcbd1',[x,y-.27,z],[4.77,.55,.51],[0,.35,0])
    for(const k of [-1,1]){
      const dx=x+2.33*k,dz=z-.84*k
      block('Limestone',tan,[dx,y*.5-1.6,dz],[.39,y+5.22,.59],[0,.35,0])
      if(j%6===0)column('Copper',gold,[dx,y+1.01,dz],.25,.46,1.14,10)
    }
  }
  for(let j=0;j<63;j++){
    const a=j*tau/63,x=-29+19*cos(a),z=-125+23*sin(a)
    const t=r(7.31,16.45),s=r(2.76,5.37)
    stoneAt('#46648b',[x,t-7,z],[s,t,3.88],[.31,a,.24],5,j%9)
    if(j%3===0)bush('#27967d',[x,t*1.85-7,z],r(1.62,3.07),j)
  }
}

function gate(){
  const stone='#71909e'
  for(const [x,z,w] of [[4.28,.83,1.78],[-6.61,-2.78,3.67],[7.1,1.43,1.53]]){
    const y=meadowY(x,z)+.86
    for(let i=0;i<7;i++){
      for(let j=0;j<4;j++){
        block('Limestone',tone(stone,.75+.21*noise(i,j)),[x+w*((j+.5)/4-.5),y-.169*i,z],[w*.249,.161,.361],[],true)
      }
    }
    for(const k of [-1,1]){
      const u=x+k*w*.51
      block('Masonry',stone,[u,y-.387,z],[.381,1.326,.48],[],true)
      block('Limestone',chalk,[u,y+.292,z],[.39,.102,.52])
      lathe('Azure','#265575',[u,y+.343,z],[[.001,0],[.093,0],[.146,.08],[.163,.2],[.121,.34],[.073,.426],[.091,.469],[.065,.47],[.052,.441],[.052,.19],[.001,.13]],32)
      for(const [d,h] of [[.162,.19],[.147,.263],[.09,.46]])torus('Copper',gold,[u,y+.343+h,z],d,.009,[PI/2,0,0],24)
    }
  }
  for(let i=0;i<390;i++){
    const z=r(-4.3,5.7),x=8.79+.22*z+r(-.86,.81)
    const y=meadowY(x,z)
    stoneAt(tone('#bcaf97',r(.68,1.12)),[x,y+.046,z],[.126,.069,.159],[.074,r(0,PI),.093],2,i%7)
  }
  for(let j=0;j<9;j++){
    const x=8.2+r(-1.24,1.11),z=r(1.69,4.11),y=meadowY(x,z)
    bush('#146e5d',[x,y+.14,z],.36,j)
    for(let n=0;n<8;n++){
      const a=tau*n/8
      oval('Petal',n%2?'#cd6c9c':'#b46acd',[x+.22*cos(a),y+r(.32,.53),z+.26*sin(a)],[.039,.034,.04],[],9)
    }
  }
}
export function compose(){
  ground('Land',-63,-11,63,67,442,341,(x,z)=>[meadowY(x,z),tone('#436756',.78+.22*fb(x*.37,z*.42))])
  ground('Land',-392,-482,392,-11,212,228,(x,z)=>[meadowY(x,z),'#253b75'])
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
  for(const [x,y,z,w,h] of [[23.9,39,-98,4.01,20.2],[51,19,-73,3.91,8],[44,50,-101,7,11],[29,14,-164,3.7,11],[21,19,-115,1.58,4],[-59,28,-95,3.19,9]]){
    mesa(x,y,z,w,h,w*.85,'#4ca587',Math.floor(h),'#44557c',true)
    for(let i=0;i<8;i++)bush(leaf,[x+r(-.62,.62)*w,y+.26,z+r(-.64,.64)*w],w*r(.11,.32),i)
    if(x===19)ruin(x,z,y-.51,5.6,.53,7)
  }
  for(let j=0;j<78;j++){
    const x=r(-198,183),z=r(-319,-185)
    blade([x,-12,z],[r(3,8),r(12,44),r(3,7)],r(-.26,.26),r(0,tau),j%8,'#a1cddf')
  }
  for(const [x,z,w] of [[10.61,1.6,2.87],[18.11,-2,4.42],[8.59,-5.8,3.16]])cottage(x,meadowY(x,z)-.12,z,w)
  for(const [x,z,h] of [[-8.71,8,3.39],[-11,4,6.11],[10.93,7.7,9.04],[13.1,1,7.15]]){
    tree(x,meadowY(x,z)-.28,z,h,leaf,x>0?-.24:.33,true)
  }
  const tufts=meadow(meadowY,14490,()=>[r(-14,14),r(-10,16),r(.08,.33)],['#133958','#578152'])
  for(let j=0;j<190;j++){
    const x=r(-13,13),z=r(-9,14)
    if(abs(x)<5.1)continue
    bush(j%6?'#155c4c':'#713e8b',[x,meadowY(x,z),z],r(.17,.48),j)
  }
  pilgrim(6.51,meadowY(6.51,-1.23),-1.23,1.46,'#85356f',0,true)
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
  arcade()
  gate()
  mesa(-2,-.94,-39,6.1,8.12,5.28,'#7bb953',78,'#26698a')
  for(let j=0;j<16;j++){
    const x=r(-6.6,1.8),z=r(-41.6,-37.6)
    bush('#32886a',[x,-.66,z],r(.194,.61),j)
  }
  for(let j=0;j<26;j++){
    const a=j*2.39,x=31.51+cos(a)*r(1,5.7),z=-88+sin(a)*r(1,4.1)
    const h=r(4.22,16)
    stoneAt('#357396',[x,.264*h-1,z],[2.1,h,1.94],[.06,a,.126],5,j%7)
    bush('#238d72',[x,1.184*h-1,z],r(.72,2.41),j)
  }
  flock(-18,29,-55,13,7.21,.52,'#effdff')
  return {title:'Thành cổ giữa trời',aspect:1920/943,fov:37.51,views:[{n:0,eye:[0,4.35,22],target:[0,7.01,0]}],grid:{},lots:[],foliage:{tufts},
    near:.13,far:930,water:{near:143,far:571,tint:[.023,.36,.51],level:-2.7},
    sun:v(-.81,.64,.35).normalize().toArray(),energy:10.11,skylight:.49,exposure:.016,
    lights:[[-38,28,-97,32690,.91,.93,1,6.6],[4,5,-1,1210,.92,.87,.69,2.83],[0,5,-36,8380,.53,1,.93,5]],
    mist:[29,327],haze:.73,air:[.68,1.62,2.45],horizon:[.81,2.13,3.88],zenith:[.016,.25,1.28],skyHeight:.34,skySign:1,bloom:.21}
}
