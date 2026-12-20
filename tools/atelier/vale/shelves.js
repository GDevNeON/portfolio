import {cast,loft,shape,column,block,tone,sin,cos,PI,tau,fb,wire,noise,rod} from './form.js'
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
    return [offset*cos(a)+.09*y,y+depth*.024*grain,offset*sin(a),
      tone(i>6?'#fff5d9':i===6?'#4b3543':'#74667c',.61+.38*y+.25*grain)]
  }))
  cast(prism,'Rock',top,[x,-3,z],[w,h+3,d],[0,j*2.399,0])
}

function hamlet(){
  // Switchback of blue-roofed plaster houses between the quay and arcade.
  for(let j=0;j<7;j++){
    const x=39.24+j*.48+.63*cos(4*j),z=.7+j*1.72,y=14.11+.76*j+.92*sin(j*4)
    ledge(x,z,y,1.72,1.88,j)
    for(let k=0;k<3;k++){
      const u=x-1.4-.61*k,h=y-1.44-k*1.57+.71*sin(11*j+k)
      ledge(u,z+.48*k,h,1.34,1.68,j+k,'#917475')
      bush((k+j)%4?'#829212':'#da7927',[u,h+.16,z+.48*k],.96+.42*cos(3*j+k),k+j,true,.38)
    }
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
    bush(j%3?'#9da51e':'#db9017',[x-1.41,y+.28,z+.41],1.26,j,false,.38)
  }
  // The beacon is supported all the way to the river bed.
  ledge(39.4,-20,8.7,1.43,1.12,0)
  for(let i=0;i<9;i++){
    const a=i*2.4,h=4.37+2.3*cos(a)
    ledge(39.4+1.41*cos(a),-20+1.13*sin(a),h,1.16,.98,i,'#a18e55')
  }
  column('Limestone','#ffedcf',[39.4,10.01,-20],.32,3.23,.65,8)
  column('Azure','#4470db',[39.4,11.65,-20],.52,.19,1,8)
  column('Glow','#e0eaff',[39.4,12.02,-20],.27,.72,1,8)
  column('Azure','#363ab5',[39.4,12.8,-20],.48,.88,.04,8)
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
    const x=68+.5*j,z=-82+sin(j*4)*1.41
    ledge(x,z,8.8+1.41*cos(j*5),2.19,2.39,j)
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
    rod('Bark','#4f4827',p,q,.096,.76,6)
    bush(j%2?'#51731e':'#9da21d',q,.62+.39*cos(j*3),j,false,.38)
  }
}

export function shelves(){
  garden()
  hamlet()
  cliffGardens()
  // Spring water accumulates between limestone rims before crossing the lip.
  for(const [x,z,y,w,d] of [[-21,-28,9.74,7,5.24],[-22,-108,11.27,12,7.2],[-20,-16.3,4.72,5.8,6.94],[39,-14,8.9,3.46,5.4],[37.7,-6,7.48,3.9,4.6],[36.2,1,6.11,4.46,4.18]]){
    const surface=shape('pool',()=>loft(8,46,(t,a,pole,i)=>{
      const h=[-.4,-.36,-.19,-.065,-.012,0,0,0,0][i]
      const s=[0,.75,.95,1,1,.91,.71,.44,0][i]*(1+.051*sin(5*a)+.036*sin(7*a))
      const tint=tone(i<4?'#246986':i===4?'#b6fafa':'#36aec1',.91+.22*fb(8*s*cos(a),15*s*sin(a)))
      return [cos(a)*s,h,s*sin(a),tint]
    }))
    const depth=(y+.25)/.4
    cast(surface,'Glacier',z===-16.3?'#358b9b':'#5bbecb',[x,y,z],[w,depth,d])
    for(let j=0;j<28;j++){
      const a=tau*j/28
      if((sin(a)>.64&&z< -10)||(z===-16.3&&(sin(a)<-.51||sin(a)>.06)))continue
      const u=cos(a)*w,v=sin(a)*d
      ledge(x+u,z+v,y+.22+.68*sin(j*5),w*.164,d*.171,j,'#ac987c')
    }
    for(let j=0;j<(z===-16.3?2:7);j++){
      const path=[]
      for(let i=0;i<=14;i++){
        const a=i*.051+1.88*j,k=.41+.08*j+.019*sin(7*a)
        path.push([x+w*k*cos(a),y+.018,z+d*k*sin(a)])
      }
      wire('Foam','#b6f7ff',path,.034,4)
    }
  }
  // Outflow crosses the downstream lip in a pair of narrow tongues.
  for(let j=0;j<14;j++){
    const x=38.8-.33*j
    ledge(x,-14+1.15*sin(j*4),5.22+1.65*cos(j*5),1.31,1.47,j)
  }
  for(let i=0;i<17;i++){
    const x=-19+.19*i
    ledge(x,-21+sin(i*3),2.82+1.7*sin(i*5),.76,.81,i)
  }
  // Weathered shoulder above the upper cascade, with flecks of ochre
  // and low scrub interrupting the rock face.
  for(let j=0;j<38;j++){
    const a=j*2.399,x=-26+13.4*cos(a),z=-104.2+6.1*sin(a)
    const h=11.18+1.47*fb(x*.67,z*.21)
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
    const h=4.18+2.41*cos(j*.8)
    ledge(x,z,h,2.51,2.16,j,'#94858a')
    ledge(x-.78,z+1.62,h*.58,1.65,2.01,j+3,'#817382')
    if(j%3)bush(j%4?'#808224':'#964348',[x,h+.25,z],1.41,j,false,.38)
  }
  // Coarse gravel and broken grass clumps at the downstream waterline.
  for(let j=0;j<29;j++){
    const a=tau*j/29,x=-20+5.76*cos(a),z=-16.3+6.84*sin(a)
    if(Math.abs(sin(a))>.73)continue
    const h=4.75+.67*sin(4.18*j)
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
