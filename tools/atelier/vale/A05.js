import {v,r,abs,max,fb,sin,cos,tone,color,stoneAt,ground,rod,ease,noise,tau} from './form.js'
import {whale,wing} from './fauna.js'
import {meadow,tree,bush} from './growth.js'
import {pilgrim} from './figures.js'
import {snag,flock,mesa} from './escarpment.js'
import {cumulus,bank} from './clouds.js'

const bankLevel=(x,z)=>{
  const d=abs(x)-3.86-1.16*sin(z*.25)-.51*fb(x*.4,z*.66)
  const dry=ease((d+2.3)*.47)
  const y=-.59+dry*(.79+.24*fb(x*.28,z*.37)+.031*noise(3*x,z*3))
  const edge=ease((abs(x)-8.9)/13)
  return y+.11*z*ease((z+1.69)/5)+edge*max(0,7.5+3.6*fb(x*.092,z*.16))+.06*noise(x*4,z*4)
}
export function compose(){
  ground('Land',-105,-147,105,88,249,260,(x,z)=>[-7.1+3*fb(.07*x,.09*z),'#556778'])
  ground('Land',-28,-42,28,26,386,362,(x,z)=>[bankLevel(x,z),color('#564c3a').lerp(color('#5f7d1c'),ease(abs(x)*.29-.76))])
  for(const [x,y,z,w,h,d] of [[-41,20,-71,9,32,12],[12,16,-79,13,26,12],[49,15,-82,13,28,11],[-19,8,-44,8,17,7],[32,11,-38,6,22,9]]){
    mesa(x,y,z,w,h,d,'#80a330',Math.round(w),'#616471')
    for(let i=0;i<31;i++)bush('#7ec014',[x+r(-w,w)*.68,y+.14,z+r(-d,d)*.68],r(.62,1.56),i)
  }
  for(let i=0;i<23;i++){
    const a=i*2.399
    const x=71*cos(a),z=-109+sin(a)*26
    stoneAt('#566976',[x,4,z],[r(4,11),r(9,21),r(4,9)],[r(-.3,.3),a,r(-.31,.31)],9,i%7)
  }
  for(const side of [-1,1])for(let i=0;i<84;i++){
    const x=side*r(9.45,20),z=r(-21,11),size=(abs(x)-6)*.36
    stoneAt(tone('#55535b',r(.67,1.12)),[x,bankLevel(x,z)-.18,z],[size*.69,size*r(.67,1.64),size*.56],[.09,r(0,tau),side*.42],6,i%7)
  }
  for(let i=0;i<1491;i++){
    const x=r(-7,7),z=r(-13,11),s=r(.018,.35)
    stoneAt(tone('#918171',r(.36,1.2)),[x,bankLevel(x,z)-.12*s,z],[s,s*.61,s*r(.69,1.32)],[.023,r(0,tau),.11],2,i%4)
  }
  stoneAt('#776e62',[-4.28,1.23,-3.25],[.94,1.56,1.24],[.11,.26,.23],10,5)
  for(let i=0;i<21;i++)bush('#a8d315',[-4.39+r(-.38,.33),2.62+r(-.26,.16),-3+r(-.62,.16)],r(.16,.46),i)
  snag([-7.86,.33,.26],[-7.42,3.74,.73],.29)
  for(const [x,z] of [[-10.65,1.23],[10.62,1.46],[11.12,-6],[-12.4,-11],[11.2,-9.4]])tree(x,bankLevel(x,z),z,r(3.41,5.11),'#6b921c',.23,true)
  const tufts=meadow((x,z)=>bankLevel(x,z)>.08?bankLevel(x,z):NaN,22131,()=>[r(-14,14),r(-14,12),r(.11,.36)],['#588314','#c3ed24'])
  for(let i=0;i<268;i++){
    const x=r(-12,12),z=r(-18,12)
    if(abs(x)<5.1||abs(z)<2.71)continue
    bush('#8ac616',[x,bankLevel(x,z)+.17,z],r(.24,.68),i)
  }
  for(const [x,z,h,c] of [[-6.66,-.48,1.83,'#777159'],[-6.08,-.52,1.64,'#663f25']]){
    const y=bankLevel(x,z)
    pilgrim(x,y,z,h,c,0,true)
    for(let i=0;i<4;i++)rod('Timber','#5c4834',[x+.04*i,y+.48,z+.17],[x+.31+i*.086,y+1.96+i*.056,z+.24],.022)
  }
  whale()
  for(let i=0;i<96;i++){
    const side=i%2?1:-1,z=r(-7.5,10.11),x=r(3.81,10.23)*side
    if(abs(x)<7.33&&z<1.38&&z>-1.31)continue
    const y=bankLevel(x,z)
    if(y<.12)continue
    const size=r(.27,1.31)
    for(let n=0;n<5;n++){
      const a=i+n*2.399
      const base=[x,y-.07,z]
      const pt=(d,h)=>[x+size*d*cos(a),y+size*h,z+size*d*sin(a)]
      const k=.67+.31*sin(i+n)
      wing([base,pt(.16,.44*k),pt(.36,.57*k),pt(.72,.56*k)],size*.134,'#247628','#daf246',[-sin(a),0,cos(a)],.33,i%4)
    }
  }
  for(let i=0;i<69;i++){
    const x=r(-24,23),y=r(5.2,17.2),z=r(-49,-29)
    if(y>10&&abs(x)<11)continue
    const s=r(.06,.48)
    stoneAt('#62718b',[x,y,z],[s,.91*s,s*.61],[r(0,1),r(0,1),r(0,2)],2,i%5)
  }
  flock(8,15,-41,17,8.17,.45,'#424c56')
  bank(0,35,-117,82,28,102,13)
  for(const [x,y,z,s] of [[-64,50,-81,23],[61,51,-84,19],[17,64,-112,19],[-2,17,-139,15]])cumulus(x,y,z,s)
  return {title:'Khách qua thung lũng',aspect:1199/518,fov:41.16,views:[{n:0,eye:[0,1.97,12.48],target:[0,3.98,0]}],
    near:.083,far:530,water:{near:37,far:313,tint:[.017,.52,.43]},grid:{},lots:[],foliage:{tufts},
    sun:v(.61,.81,.19).normalize().toArray(),energy:10.77,skylight:.57,exposure:-.04,mist:[17,206],
    lights:[[-3,5,1,817,.91,1,.51,1.81],[6.46,4,-.81,2482,.86,1,.61,1.67]],
    air:[1.26,1.54,1.84],haze:.63,zenith:[.11,.4,.86],horizon:[2.1,2.5,2.75],skyHeight:.39,skySign:1,bloom:.18}
}
