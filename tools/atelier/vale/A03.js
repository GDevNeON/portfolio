import {T,faces,add,mat,ground,v,noise,fb,sin,ease,abs,r,tone,color,stoneAt,clamp} from './form.js'
import {mesa,fall,flock,snag} from './escarpment.js'
import {bush,tree,meadow} from './growth.js'
import {pilgrim} from './figures.js'

// The natural cleft runs from the lookout back through a meadow. A narrow
// stone lip curves over it, leading the eye from the flowers to the lookout.
const tip=z=>1.54-.26*z+.54*sin(z*.84)+.24*fb(z*.9,.5)
const level=(x,z)=>-.094*z+.137*fb(x*.76,z*.84)+.077*noise(3*x,3*z)
const limit=(x,z)=>z+3.51-.22*(x-1)**2+1.14*fb(x*.31,z*.34)
function shelf(x,z){
  const edge=limit(x,z)
  const cut=abs(x-tip(z))-.19-.52*ease((z-2)*.24)
  const crack=1-ease((cut+.05)*2.82)
  const split=ease((z-1.1)*1.21)
  const step=ease((tip(z)-x)*2.5)
  return level(x,z)-split*(crack*3.76+(1-step)*.94)-34*(1-ease((edge+1.27)*.69))
}
function land(){
  ground('Land',-23,-17,23,32,610,497,(x,z)=>{
    const y=shelf(x,z)
    const c=color('#d88822').lerp(color('#ecc344'),clamp(.66+.43*fb(.76*x,.52*z)))
    c.lerp(color('#4c2c4c'),1-ease((y+z*.094+2)*.66))
    return [y,c]
  })
  for(let i=0;i<147;i++){
    const x=r(-11,11),z=-3.66+.22*(x-1)**2+r(-.7,.71)
    const y=shelf(x,z)
    stoneAt('#61374a',[x,y-2.28,z],[r(.29,.71),r(1.45,2.11),r(.48,.91)],[.08,.2,.12],5,i%8)
  }
  // Broken strata wrap the inside of the cleft.
  for(let j=0;j<111;j++){
    const z=1.87+j*.135
    for(const k of [-1,1]){
      const x=tip(z)+k*(.24+.44*ease((z-2)*.24))
      const y=level(x,z)-(k>0?.94:0)
      for(let m=0;m<8;m++){
        const p=x+k*r(-.13,.09)+.093*sin(m*1.2)
        stoneAt(tone('#733d49',r(.54,1.17)),[p,y-.42-m*.39,z],[r(.17,.4),r(.21,.44),r(.21,.46)],[.091,.11,.26*k],3,m)
      }
    }
  }
  // Chasm floor and rear ridges continue behind the camera.
  ground('Rock',-230,-254,230,196,226,220,(x,z)=>[-47+5*fb(.031*x,.033*z),'#36566e'])
  for(const [x,y,z,w,h,d] of [[-28,5,-38,21,59,21],[29,14,-65,22,68,30],[-22,7,-81,23,58,27],
    [-76,23,-126,55,78,64],[57,42,-143,48,98,57],[-57,10,6,33,68,35],[56,3,12,34,64,34],[0,7,79,78,65,53]]){
    mesa(x,y,z,w,h,d,'#d5ac3e',Math.floor(w),'#34395a')
    for(let j=0;j<47;j++)bush('#296067',[x+r(-.7,.7)*w,y+.33,z+r(-.46,.46)*d],r(.71,2.86),j)
  }
  mesa(3,11,-121,16,62,29,'#b6cc88',3,'#407394')
  fall(3,11.1,-96,11.3,53,2.39)
  flock(10,5,-37,33,7.4,.44)
  flock(-6,1,-19,17,2.47,.29)
}
function leaves(){
  const p=[],cs=[],ix=[]
  for(let i=0;i<87;i++){
    const side=i%2?-1:1
    const x=r(1.44,10.6)*side,y=r(1,12),z=r(-9,16)
    const a=r(.038,.1),b=p.length/3
    p.push(x-a,y,z+.04,x,y-a*.23,z-.045,x+a,y+.87*a,z,x,y+a*.61,z+.04)
    const c=color(i%3?'#854697':'#db7958')
    for(const k of [.49,.93,.97,.61])cs.push(c.r*k,c.g*k,c.b*k)
    ix.push(b,b+1,b+2,b,b+2,b+3)
  }
  const g=faces(p,cs,ix)
  g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2))
  add(g,mat('Leaves'))
}
export function compose(){
  land()
  const grass=(x,z)=>{
    const y=shelf(x,z)
    return y<-4||Math.hypot(x,z)<.41?NaN:y
  }
  const tufts=meadow(grass,24900,()=>[r(-10,10),r(-3.1,15.31),r(.09,.31)],['#a3651a','#ffdb56'])
  meadow((x,z)=>abs(x-tip(z))>1.08&&fb(x*1.3,z*1.8)>.01?grass(x,z):NaN,9600,()=>[r(-7,7),r(8,15),r(.24,.56)],['#9250b3','#d792ee'],true)
  for(let j=0;j<98;j++){
    const x=r(-9.41,9.33),z=r(-1.4,14.72),y=grass(x,z)
    if(!Number.isFinite(y)||abs(x)<2.5&&z<9.3)continue
    if(z>10||abs(x)>4.6)bush(j%3?'#ac6aaa':'#563571',[x,y+.17,z],r(.21,.71),j,true)
  }
  for(const [x,z,h] of [[-4.4,3.72,3.11],[5.66,5.48,2.52],[-6.19,7.8,2.1]]){
    tree(x,shelf(x,z),z,h,'#086b6f',-.18,true)
  }
  snag([-4.12,shelf(-4.12,11),11],[-1.57,shelf(-1.57,10.68)+.34,10.68],.227)
  leaves()
  pilgrim(0,shelf(0,0),0,1.86,'#b13821',-1.56,true)
  return {title:'Gió trên vực',aspect:1000/1333,fov:58,views:[{n:0,eye:[0,11,25],target:[0,1.22,0]}],
    sun:v(.18,.42,-.83).normalize().toArray(),near:.12,far:680,grid:{shelves:9},lots:[],foliage:{tufts},
    water:null,mist:[34,188],haze:.77,skySign:1,air:[.53,1.72,2.17],cloud:[3.1,4.4,4.72],
    horizon:[5.26,7.21,8.7],zenith:[.064,.56,.71],skylight:.42,energy:10.87,exposure:-.23,bloom:.25,
    lights:[[.77,4,-6,1370,1,.72,.41,3.4],[1,3,-39,4900,.41,.84,1,6.34],[3,1,-82,22057,.71,.94,1,5.62]]}
}
