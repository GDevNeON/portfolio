import {T,faces,add,mat,ground,v,noise,fb,sin,ease,abs,r,tone,color,stoneAt,clamp} from './form.js'
import {mesa,fall,flock,snag} from './escarpment.js'
import {bush,tree,meadow} from './growth.js'
import {pilgrim} from './figures.js'

// The natural cleft runs from the lookout back through a meadow. A narrow
// stone lip curves over it, leading the eye from the flowers to the lookout.
const tip=z=>1.43-.091*z+.61*sin(z*.88)+.24*fb(z*.9,.5)
const level=(x,z)=>-.094*z+.137*fb(x*.76,z*.84)+.077*noise(3*x,3*z)
const rim=x=>-3.51+.132*(x-1)**2+.47*fb(x*.31,1.71)+.053*noise(x*4,3)
const limit=(x,z)=>z-rim(x)
function shelf(x,z){
  if(limit(x,z)<0)return -49
  const cut=abs(x-tip(z))-.27-.68*ease((z-2)*.24)
  const crack=1-ease((cut+.07)*1.68)
  const split=ease((z-1.1)*1.21)
  const step=ease((tip(z)-x)*2.5)
  return level(x,z)-split*(crack*3.76+(1-step)*.94)
}
function land(){
  // The plateau ends at the actual rim. Shared perimeter vertices run
  // down the sides in vertical courses instead of elongating a row of turf.
  const positions=[],tints=[],uv=[],indices=[],nx=328,nz=364
  const id=(i,j)=>j*(nx+1)+i
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=-14+30*i/nx,boundary=rim(x)
    const z=boundary+(44-boundary)*j/nz
    const y=shelf(x,z)
    const c=color('#d88822').lerp(color('#ecc344'),clamp(.66+.43*fb(.76*x,.52*z)))
    c.lerp(color('#4c2c4c'),1-ease((y+z*.094+2)*.66))
    positions.push(x,y,z)
    tints.push(...c)
    uv.push(x/3,z/3)
    if(i&&j){
      const a=id(i-1,j-1),b=id(i-1,j)
      indices.push(a,b,b+1,a,b+1,a+1)
    }
  }
  const perimeter=[]
  for(let i=0;i<nx;i++)perimeter.push(id(i,0))
  for(let j=0;j<nz;j++)perimeter.push(id(nx,j))
  for(let i=nx;i>0;i--)perimeter.push(id(i,nz))
  for(let j=nz;j>0;j--)perimeter.push(id(0,j))
  const n=perimeter.length
  const original=perimeter.map(i=>v(...positions.slice(3*i,3*i+3)))
  let previous=perimeter
  const lengths=[]
  let arc=0
  for(let i=0;i<n;i++){
    if(i)arc+=original[i].distanceTo(original[i-1])
    lengths.push(arc)
  }
  for(let j=1;j<=246;j++){
    const t=j/246,layer=[]
    for(let i=0;i<n;i++){
      const p=original[i],x=p.x,z=p.z,y=p.y*(1-t)-56*t
      const f=lengths[i],grain=fb(.89*f,.24*y),strata=noise(.09*f,.77*y)
      const out=ease(t*11)*(.33*grain+.35*strata+.047*noise(f*3,y*2)+.81*t)
      const dir=v(x-1,0,z-14).normalize()
      const c=color('#392f49').lerp(color('#896578'),clamp(.61+.23*grain+.14*strata-.37*t))
      layer.push(positions.length/3)
      positions.push(x+dir.x*out,y,z+dir.z*out)
      tints.push(...c)
      uv.push((x+.73*(p.y-y))/3,(z-.64*(p.y-y))/3)
    }
    for(let i=0;i<n;i++){
      const next=(i+1)%n
      indices.push(previous[i],previous[next],layer[next],previous[i],layer[next],layer[i])
    }
    previous=layer
  }
  const g=faces(positions,tints,indices)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  add(g,mat('Land'))
  for(let i=0;i<147;i++){
    const x=r(-11,11),z=rim(x)+r(-.41,.17)
    const y=shelf(x,rim(x))
    stoneAt('#61374a',[x,y-2.28,z],[r(.29,.71),r(1.45,2.11),r(.48,.91)],[.08,.2,.12],5,i%8)
  }
  // Broken strata wrap the inside of the cleft.
  for(let j=0;j<111;j++){
    const z=1.87+j*.135
    for(const k of [-1,1]){
      const x=tip(z)+k*(.337+.61*ease((z-2)*.24))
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
  for(let i=0;i<380;i++){
    const x=r(-6.2,6.8),z=r(-2,12.7),y=shelf(x,z)
    if(y<-3.2||Math.hypot(x,z)<.62)continue
    const s=r(.055,.214)
    stoneAt(tone('#af6657',r(.52,1.24)),[x,y-.07,z],[s,s*.73,s*1.21],[.23,r(-.85,.85),.27],3,i%5)
  }
  snag([-5.74,shelf(-5.74,10),10],[-2.46,shelf(-2.46,10.51)+.53,10.51],.314)
  snag([-3.04,shelf(-3.04,10.37)+.31,10.37],[-2.92,shelf(-3.04,10.37)+1.19,10.41],.136)
  leaves()
  pilgrim(0,shelf(0,0),0,1.86,'#b13821',-1.56,true)
  flock(5.7,2.76,-22,22,4.13,.57,'#ffffff')
  flock(-5.3,1.73,-31,13,2.14,.59,'#b9f6ff')
  return {title:'Gió trên vực',aspect:1000/1333,fov:58,views:[{n:0,eye:[0,11,25],target:[0,1.22,0]}],
    sun:v(.18,.42,-.83).normalize().toArray(),near:.12,far:680,grid:{shelves:9},lots:[],foliage:{tufts},
    water:null,mist:[33,164],haze:.83,skySign:1,air:[.63,1.92,2.61],cloud:[3.1,4.4,4.72],
    horizon:[8.26,11.21,13.7],zenith:[.064,.56,.71],skylight:.42,energy:12.63,exposure:-.08,bloom:.36,
    lights:[[-1.71,3.84,-1.91,4920,1,.81,.64,1.31],[1,3,-39,13958,.41,.84,1,6.34],[3,1,-82,22057,.71,.94,1,5.62]]}
}
