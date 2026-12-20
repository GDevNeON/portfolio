import {cast,loft,shape,column,block as slab,tone,sin,cos,PI,tau,fb,wire,noise,rod as strut} from './form.js'
import {stoneAt} from './outcrop.js'
import {bed} from './basin.js'
import {bush} from './growth.js'

// Jointed basalt with a thin weathered cap. Most colour variation comes
// from the strata and cleavage planes, shared between distant and near beds.
function ledge(x,z,h,w,d,j,top='#bd9b80'){
  const key=j%5
  const prism=shape('basalt'+key,()=>loft(9,9,(t,a,pole,i)=>{
    const depth=[0,.86,.9,.93,.89,.99,.91,1,.97,0][i]
    const y=[0,.01,.19,.59,.63,.91,.93,.954,.999,1][i]
    const grain=noise(9*key+3*cos(a),3*sin(a)+t*.67)
    const offset=depth*(1+.22*grain+.055*sin(7*a+t*6))
    return [offset*cos(a)+.19*y,y+depth*.037*grain,offset*sin(a),
      tone(i>6?'#fff5d9':i===6?'#4b3543':'#74667c',.54+.37*y+.39*grain)]
  }))
  cast(prism,'Rock',top,[x,-3,z],[w,h+3,d],[0,j*2.399,0])
}

// Apply cottage-local transforms before batching. Repeated roofs, glass
// and timber remain single instanced geometries across the whole hamlet.
function cottage(x,y,z,j){
  const size=.76+.1*cos(j*2.7),yaw=-.54+.31*sin(j*4.31)
  const place=([u,v,w])=>[
    x+size*((u-x)*cos(yaw)+(w-z)*sin(yaw)),y+size*(v-y),
    z+size*((w-z)*cos(yaw)-(u-x)*sin(yaw))]
  return {
    block:(m,c,p,s,a=[0,0,0])=>slab(m,c,place(p),s.map(n=>n*size),[a[0],a[1]+yaw,a[2]]),
    rod:(m,c,p,q,r,...args)=>strut(m,c,place(p),place(q),size*r,...args)
  }
}
function hamlet(){
  // Switchback of blue-roofed plaster houses between the quay and arcade.
  for(let j=0;j<7;j++){
    const x=37.76+j*.5+.54*cos(4*j),z=1.14+j*1.54,y=14.24+.86*j+.68*sin(j*4)
    ledge(x,z,y,1.72,1.88,j)
    for(let k=0;k<3;k++){
      const u=x-1.4-.61*k,h=y-1.44-k*1.57+.71*sin(11*j+k)
      ledge(u,z+.48*k,h,1.34,1.68,j+k,'#917475')
      bush((k+j)%4?'#829212':'#da7927',[u,h+.16,z+.48*k],1.31+.48*cos(3*j+k),k+j,true,.38)
    }
    const {block,rod}=cottage(x,y,z,j)
    block('Plaster','#ffe6bc',[x,y+.84,z],[1.62,2.12,1.68])
    for(const k of [-1,1]){
      block('Azure','#192a9b',[x+.51*k,y+2.39,z],[1.57,.185,2.19],[0,0,-k*.73])
      block('Timber','#8b4c28',[x+k*.72,y+1.09,z+.86],[.081,2.27,.079])
      block('Glass','#334876',[x+k*.49,y+1.59,z+.862],[.31,.58,.08])
    }
    for(let k=0;k<7;k++)block('Plaster','#f5daad',[x,y+1.91+k*.13,z],[1.83-.266*k,.145,1.66])
    block('Timber','#96562a',[x,y+.61,z+.86],[.56,1.21,.1])
    // A pair of diagonal braces supports each gable overhang.
    for(const k of [-1,1]){
      rod('Timber','#7b452c',[x,y+2.73,z+.89],[x+k*.83,y+2.01,z+.89],.057,.93,6)
      rod('Timber','#76422a',[x+k*.68,y+1.29,z+.91],[x+k*.22,y+2.08,z+.91],.045,1,5)
      block('Limestone','#ffefd1',[x+.49*k,y+1.29,z+.91],[.45,.075,.19])
    }
    block('Glass','#314568',[x,y+2.21,z+.85],[.32,.35,.087])
    for(const k of [-1,1]){
      for(let m=0;m<5;m++)block('Azure',tone('#3155c8',.65+.22*sin(m+j)),[x+(.23+.21*m)*k,y+2.77-.19*m,z],[.314,.065,2.22],[0,0,-k*.73])
      block('Timber','#7e4628',[x+.805*k,y+1.55,z],[.09,.065,1.79])
      for(const s of [-1,1])block('Glass','#19316b',[x+.816*k,y+1.11,z+s*.45],[.073,.56,.28])
    }
    bush(j%3?'#9da51e':'#db9017',[x-1.41,y+.28,z+.41],1.26,j,false,.38)
  }
  // The beacon is supported all the way to the river bed.
  ledge(37.1,-20,8.47,1.67,1.32,0,'#ac893a')
  for(let i=0;i<9;i++){
    const a=i*2.4,h=4.37+2.3*cos(a)
    ledge(37.1+1.41*cos(a),-20+1.13*sin(a),h,1.16,.98,i,'#a18e55')
  }
  column('Limestone','#ffedcf',[37.1,10.01,-20],.32,3.23,.65,8)
  column('Azure','#4470db',[37.1,11.65,-20],.52,.19,1,8)
  column('Glow','#e0eaff',[37.1,12.02,-20],.27,.72,1,8)
  column('Azure','#363ab5',[37.1,12.8,-20],.48,.88,.04,8)
}
function cliffGardens(){
  for(const [x,z,s] of [[18,-19,1.32],[26,-63,1.67],[23,-9,2.2],[5,-8,.93],[-28,-12,1.36]]){
    const h=bed(x,z)
    for(let j=0;j<6;j++){
      const a=j*2.399,r=s*.42
      stoneAt(j%3?'#877778':'#c7a593',[x+s*cos(a),h+.12,z+s*sin(a)],[r*1.61,r*(2+sin(j)),r*1.33],[.17,a,.32],3,j)
    }
    bush('#d59412',[x+s,h+.24,z+s],s*.59,2,false,.38)
  }
  for(let j=0;j<22;j++){
    const x=62+.64*j,z=-82+sin(j*4)*2.41
    ledge(x,z,8.72+.66*cos(j*5),1.46,1.88,j)
  }
  for(let j=0;j<18;j++){
    const x=-16+.47*j
    ledge(x,-18+sin(j*4)*1.02,6.41+.75*cos(j*5),1.42,1.18,j,'#998c88')
  }
  for(let j=0;j<21;j++){
    const x=-39+1.56*j
    ledge(x,-109+sin(j*4)*3.41,11+2*cos(j*5),3.72,2.55,j,'#968888')
    bush(j%3?'#884578':'#6d7828',[x,11+2*cos(j*5),-109+sin(j*4)*3.41],2.48,j,false,.38)
  }
  for(let j=0;j<27;j++){
    const x=-67+j*1.52,z=-188+8*sin(j*.51)
    const h=bed(x,z)
    if(h>7)stoneAt('#c8d940',[x,h-.06,z],[2.1,1.05,3.65],[.04,j,.09],2,j%6)
  }
}

// A low trellis of vines, rosettes and pinnae grows outside the paving.
// Keep leaf silhouettes large enough to read against the bright court.
function garden(){
  const petal=shape('lanceolate',()=>loft(6,4,(t,a,pole)=>{
    const w=pole?0:sin(PI*t)
    return [.19*cos(a)*w,t,.041*sin(a)*w+.15*w-.47*t*t,tone('#fff4bf',.36+.77*t)]
  }))
  for(let side of [-1,1])for(let j=0;j<18;j++){
    const a=j*.069
    const dx=9.46*(1-cos(a))+side*3.78*cos(a)
    const dz=10.67+9.46*sin(a)-side*3.78*sin(a)
    const x=57.15+dx*cos(1.035)-dz*sin(1.035)
    const z=6.7+dx*sin(1.035)+dz*cos(1.035)
    const y=16.67-3.53*a+.32*sin(j)
    const h=side>0?.69+.61*sin(j*.61):.43
    ledge(x,z,y,1.24,1.45,j,'#726775')
    bush(side<0?'#929929':'#385e12',[x,y,z],h+.43,j,true,.38)
    for(let k=0;k<17;k++){
      const d=k*2.399,s=(.63+.3*sin(k*1.75))*(1.1+h*.28)
      const c=side===-1&&j%6===1?'#fb5424':k%2?'#9fba21':'#528521'
      cast(petal,'Leaves',c,[x+.41*cos(d),y+.24,z+.41*sin(d)],[s,s,s],[.88*sin(k*2),d,.14])
    }
  }
  for(let j=0;j<15;j++){
    const p=[55+1.81*sin(j*.73),18+j*.5,15.71+1.14*cos(j*.73)]
    const q=[55+1.81*sin((j+1)*.73),18+(j+1)*.5,15.71+1.14*cos((j+1)*.73)]
    strut('Bark','#4f4827',p,q,.096,.76,6)
    bush(j%2?'#51731e':'#9da21d',q,.62+.39*cos(j*3),j,false,.38)
  }
}

export function shelves(){
  garden()
  hamlet()
  cliffGardens()
  // Thin fractured caps below the bridge and the hanging village.
  for(let i=0;i<96;i++){
    const k=i%16,t=Math.floor(i/16),x=62+.76*k-.64*t+1.43*sin(t*2.31),z=-86+t*2.36+cos(i*4.2)*1.31
    ledge(x,z,9.01-.42*t+.62*sin(k*3.83+t),1.03,1.61,i,'#c59869')
  }
  for(let i=0;i<44;i++){
    const j=i%11,u=Math.floor(i/11),x=36.86+.52*j-.23*u+.77*cos(2*j),z=.35+j*1.07+u*.8
    const h=10.87+.47*j-1.25*u+1.24*cos(j*3.72)
    ledge(x,z,h,1.26,.87,i,'#89636b')
    if((i+1)%4===0)stoneAt('#827744',[x,h+.12,z],[1.37,.31,.91],[.02,i,.04],3,i%4)
  }
  // Spring water accumulates between limestone rims before crossing the lip.
  for(const [x,z,y,w,d] of [[-21,-28,9.74,7,5.24],[-23,-108,6.5,12,7.2],[40.57,-14,7.21,2.84,5.4],[39,-6,5.76,3.26,4.6],[37.31,1,4.32,3.86,4.18]]){
    const surface=shape('pool',()=>loft(8,46,(t,a,pole,i)=>{
      const h=[-.4,-.36,-.19,-.065,-.012,0,0,0,0][i]
      const s=[0,.75,.95,1,1,.91,.71,.44,0][i]*(1+.051*sin(5*a)+.036*sin(7*a))
      const tint=tone(i<4?'#246986':i===4?'#b6fafa':'#36aec1',.91+.22*fb(8*s*cos(a),15*s*sin(a)))
      return [cos(a)*s,h,s*sin(a),tint]
    }))
    const depth=(y+.25)/.4
    if(x>0){
      const lip=Array.from({length:84},(_,i)=>{
        const a=tau*i/84,s=1+.051*sin(5*a)+.036*sin(7*a)
        return [x+w*cos(a)*s,y+.043,z+d*sin(a)*s]
      })
      wire('Foam','#fff0d9',lip,.079,5,true)
    }
    cast(surface,x>0?'Azure':'Glacier',x>0?'#096485':'#194b69',[x,y,z],[w,depth,d])
    for(let j=0;j<28;j++){
      const a=tau*j/28
      if((sin(a)>.64&&z< -10))continue
      const u=cos(a)*w,v=sin(a)*d
      ledge(x+u,z+v,y-.21+.28*sin(j*5),w*.137,d*.136,j,'#ac987c')
    }
    for(let j=0;j<7;j++){
      const path=[]
      for(let i=0;i<=14;i++){
        const a=i*.051+1.88*j,k=.41+.08*j+.019*sin(7*a)
        path.push([x+w*k*cos(a),y+.018,z+d*k*sin(a)])
      }
      wire('Foam','#b6f7ff',path,.034,4)
    }
  }
  // A single scour basin receives both streams. Streaks of foam follow the
  // impact rings downstream rather than drawing a second vertical waterfall.
  const apron=shape('plunge',()=>loft(10,58,(t,a,pole,i)=>{
    const s=[0,.88,.99,1,.99,.86,.68,.55,.32,.17,0][i]*(1+.04*sin(5*a)+.057*cos(7*a))
    const foam=fb(9*s*cos(a),15*s*sin(a))
    return [s*cos(a),[0,.21,.79,.999,1,1,1,1,1,1,1][i]+.009*foam,s*sin(a),
      tone(i<3?'#183955':i<6?'#2697cb':'#43e6eb',.67+.66*foam)]
  }))
  cast(apron,'Glacier','#19627b',[-18.9,-.31,-10.28],[11.2,3.49,13.92])
  for(let j=0;j<22;j++){
    const pts=[]
    for(let k=0;k<=8;k++){
      const a=.67*j+.14*k,r=1.5+.19*j+.12*sin(5*a)
      pts.push([-19+3.81*cos(a)*r*.35,3.22+.022*sin(2*a),-17.81+sin(a)*r+.19*j])
    }
    wire('Foam',j%3?'#b9ebef':'#f6fbff',pts,.008+.006*(j%4),4)
  }
  for(let i=0;i<12;i++){
    const a=.14+i*.103
    ledge(-18.9+11.17*cos(a),-10.28+13.49*sin(a),3.42+.64*cos(i*3.7),1.54,1.04,i,'#8c8183')
  }
  // Outflow crosses the downstream lip in a pair of narrow tongues.
  for(let j=0;j<14;j++){
    const x=42.3-.29*j
    ledge(x,-14+1.15*sin(j*4),4.09+1.17*cos(j*5),1.31,1.47,j)
  }
  for(let i=0;i<17;i++){
    const x=-19+.19*i
    ledge(x,-21+sin(i*3),2.82+1.7*sin(i*5),.76,.81,i)
  }
  // Weathered shoulder above the upper cascade, with flecks of ochre
  // and low scrub interrupting the rock face.
  for(let j=0;j<38;j++){
    const a=j*2.399,x=-26+13.4*cos(a),z=-104.2+6.1*sin(a)
    const h=6.79+1.13*fb(x*.67,z*.21)
    if(sin(a)>.1&&(Math.abs(x+18)<2.4||Math.abs(x+29)<2.8))continue
    ledge(x,z,h,2.32,2.07,j,j%3?'#887178':'#c5ac49')
    bush(j%3?'#778326':'#803967',[x,h+1.58,z],2.59+.81*cos(j*4),j,false,.38)
  }
  for(let j=0;j<18;j++){
    const x=-18+j*.94,z=-26+1.8*sin(3*j)
    stoneAt('#cfdf0e',[x,10.2-.008*(x+9)**2,z],[1.21,.5,1.87],[.05,j,.08],2,j%6)
  }
  // Fans of fractured slate shield the foot of the upper falls.
  // Leave the two spillways clear and stagger the heights across the ledge.
  for(let j=0;j<21;j++){
    const x=-42+j*1.66,z=-98.7+2.49*cos(1.5*j)
    if(Math.abs(x+18)<3.27||Math.abs(x+29)<3.12)continue
    const h=2.82+1.52*cos(j*.8)
    ledge(x,z,h,2.51,2.16,j,'#94858a')
    ledge(x-.78,z+1.62,h*.58,1.65,2.01,j+3,'#817382')
    if(j%3)bush(j%4?'#808224':'#964348',[x,h+.25,z],1.41,j,false,.38)
  }
  // Coarse gravel and broken grass clumps at the downstream waterline.
  for(let j=0;j<29;j++){
    const a=tau*j/29,x=-19+9.24*cos(a),z=-16.3+7.84*sin(a)
    if(Math.abs(sin(a))>.73)continue
    const h=3.42+.72*sin(4.18*j)
    ledge(x,z,h,1.46,1.12,j,'#958b85')
    if(j%4===0)bush('#91a617',[x,h+.14,z],.64,j,false,.38)
  }
  for(let i=0;i<27;i++){
    const x=-34+i*.47,z=-12+3.85*cos(i*.49)
    const h=bed(x,z)
    if(h<5)continue
    stoneAt('#cdca12',[x,h-.16,z],[.74,.33,.69],[.04,i,.07],1,i%7)
    if(i%3)bush('#ef8a17',[x,h+.21,z],.37,i,false,.38)
  }
  // Low folds and the two inlaid grooves on the outer approach.
  for(const side of [-1,1]){
    let points=[]
    for(let i=0;i<=174;i++){
      const z=-116+.67*i,x=-36+side*.26+.052*z+2.72*sin(.19*z)
      const h=bed(x,z)
      if(h<7||i===174){
        if(points.length>4)wire('Limestone','#ab9981',points,.051,4)
        points=[]
      }else points.push([x,h+.038,z])
    }
  }
}
