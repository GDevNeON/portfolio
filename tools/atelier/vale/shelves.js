import {travertine,dais,headrace} from './travertine.js'
import {faces,cast,oval,loft,shape,column,block as slab,tone,sin,cos,PI,tau,fb,wire,noise,rod as strut} from './form.js'
import {foamingPool} from './faults.js'
import {stoneAt} from './outcrop.js'
import {bed} from './basin.js'
import {bush} from './growth.js'

// Jointed basalt with a thin weathered cap. Most colour variation comes
// from the strata and cleavage planes, shared between distant and near beds.
function ledge(x,z,h,w,d,j,top='#bd9b80'){
  const key=j%7
  const prism=shape('basalt'+key,()=>loft(12,12,(t,a,pole,i)=>{
    const depth=[0,.82,.87,.94,.87,.78,.95,.91,.83,1.02,.98,.83,0][i]
    const y=[0,.01,.17,.37,.47,.51,.71,.86,.89,.925,.973,.993,1][i]
    const joint=noise(9*key+3*cos(a),3*sin(a)+t*.67)
    const grain=fb(5.1*cos(a)+key*1.27+1.7*t,4.6*sin(a)+t*3.4)
    const offset=depth*(1+.18*joint+.092*grain+.054*sin(4*a+t*6))
    const h=y+depth*((.029*joint+.019*grain)*(i>9?.67:1)+.024*sin(2*a+key+3*t))
    const streak=.85+.19*cos(7*a+key+.65*t)+.23*joint+.13*grain
    const col=i>9?'#ffefd6':i===9?'#e2baa0':i===8?'#614e68':'#847791'
    return [offset*cos(a)+.24*y+.11*sin(9*t+key),h,offset*sin(a)+.21*cos(4*t+key),
      tone(col,streak*(.63+.34*y))]
  }))
  cast(prism,'Rock',top,[x,-3,z],[w,h+3,d],[0,j*2.399,0])
}

// Metres. Plan, elevation, size, heading, half-length and pitch. The
// two crosswise cottages follow the old lane. Set all braces in the
// local frame of the long wall, so posts and sill stones share a plane.
const villas=[
  [39.92,16.098,-2.05,0.577,-2.022,0.938,1.125,0],
  [40.38,16.753,-0.24,0.383,-0.49,0.868,1.02,-0.015],
  [39.535,16.57,1.51,0.381,-2.092,0.872,0.766,-0.049],
  [39.51,16.987,3.49,0.468,-0.546,1.259,0.939,-0.36],
  [37.81,16.617,7.64,0.537,-0.14,1.22,1.12,0],
  [37.853,18.163,9.68,0.791,-0.462,1.271,0.986,-0.366],
  [38.901,19.884,11.83,0.694,-0.094,1.198,1.009,-0.267]
]
// Extrude the gable along the ridge. Keep foundations horizontal and
// stagger the slate courses across the roof's two downhill gradients.
function cottage([x,y,z,size,yaw,len,pitch,fall]){
  const place=([u,h,w])=>[
    x+size*(u*cos(yaw)+w*sin(yaw)),y+size*h,
    z+size*(w*cos(yaw)-u*sin(yaw))]
  const block=(m,c,p,s)=>slab(m,c,place(p),s.map(n=>n*size),[0,yaw,0])
  const rod=(m,c,p,q,r)=>strut(m,c,place(p),place(q),size*r,1,5)
  const eave=len-.17,cap=2+pitch*1.08
  const edge=(u,w)=>cap-pitch*Math.abs(u)+w*fall
  // Each section runs counterclockwise in the local XY plane. Duplicate
  // face normals after triangulation to keep corners crisp at close range.
  function bundle(kind,build){
    const p=[],cs=[],t=[]
    function profile(verts,back,front,c){
      const n=verts.length,base=p.length/3
      for(const w of [back,front])for(const [u,h,slope=fall] of verts){
        p.push(u,h+slope*w,w)
        cs.push(c.r,c.g,c.b)
      }
      for(let i=1;i<n-1;i++){
        t.push(base,base+i+1,base+i,base+n,base+n+i,base+n+i+1)
      }
      for(let i=0;i<n;i++){
        const a=base+i,b=base+(i+1)%n
        t.push(a,b,b+n,a,b+n,a+n)
      }
    }
    build(profile)
    const g=faces(p,cs,t,false).toNonIndexed()
    g.computeVertexNormals()
    cast(g,kind,'#ffffff',[x,y,z],[size,size,size],[0,yaw,0])
  }
  bundle('Plaster',part=>{
    const cornice=edge(.81,0)
    part([[-.81,-.37,0],[.81,-.37,0],[.81,cornice],[0,cap],[-.81,cornice]],-eave,eave,tone('#ffe3bd'))
  })
  block('Rock','#938375',[0,-.21,0],[1.87,.59,2*eave+.19])
  bundle('Azure',part=>{
    const courses=7,across=Math.round(len*4.1)
    for(const k of [-1,1]){
      const strip=(u,v,w0,w1,lo,hi,thick,c)=>{
        const h=edge(u,0)+lo,g=edge(v,0)+hi
        const poly=[[k*u,h-thick],[k*v,g-thick],[k*v,g],[k*u,h]]
        part(k>0?poly:poly.reverse(),w0,w1,c)
      }
      strip(0,1.098,-len,len,.052,.052,.079,tone('#192965'))
      for(let j=0;j<courses;j++){
        const u=j*1.095/courses,shift=(j%2)*.5
        for(let i=0;i<across+shift;i++){
          const w0=len*(2*Math.max(0,i-shift)/across-1)
          const w1=len*(2*Math.min(1,(i+1-shift)/across)-1)
          const wear=sin(27*i+19*j+4*k+13*len)
          strip(u,u+.176+.006*wear,w0+.004,w1-.004,.066,.118+.006*wear,.053,
            tone('#244dbb',.79+.14*wear+.109*cos(i-2*j)))
        }
      }
    }
  })
  for(const k of [-1,1]){
    const post=.793*k
    rod('Timber','#92531c',[1.08*k,edge(1.08,len),len],[1.08*k,edge(1.08,-len),-len],.047)
    rod('Timber','#89441a',[post,edge(post,len)-.14,len],[post,edge(post,-len)-.14,-len],.054)
    for(const a of [-1,1]){
      const w=eave*a,h=edge(.81,w),uw=a*eave*.48
      rod('Timber','#924619',[0,edge(0,w)-.023,w],[1.098*k,edge(1.098,w)-.027,w],.071)
      rod('Timber','#774125',[post,.03,w],[post,h,w],.065)
      rod('Timber','#793612',[post,h*.5,w],[.19*k,h-.12,w],.046)
      const lintel=h*.63
      block('Glass','#375997',[k*.505,lintel,w],[.328,.51,.065])
      block('Timber','#854328',[k*.505,lintel,w+.033*a],[.024,.519,.033])
      block('Limestone','#fff1da',[k*.505,lintel-.259,w],[.423,.054,.14])
      block('Glass','#213974',[.813*k,1.05,uw],[.05,.59,.33])
      block('Timber','#8e481b',[.83*k,1.05,uw],[.038,.603,.032])
    }
    const w=eave*k,h=edge(.81,w)
    block('Timber','#875325',[0,h-.062,w],[1.74,.094,.108])
    block('Timber','#794819',[0,h+.095,w],[.068,.67,.099])
    block('Timber','#724326',[.805*k,1.47,0],[.095,.071,2*eave])
    block('Glass','#274280',[0,h+.193,w],[.259,.288,.082])
  }
  block('Timber','#875325',[0,.65,eave],[.54,1.18,.126])
  const peak=edge(0,len)
  rod('Copper','#db9241',[0,edge(0,-len)+.085,-len],[0,peak+.085,len],.067)
  rod('Copper','#b47826',[0,peak,len],[0,peak+.305,len],.039)
}
// Pairs of swept oval leaves with a vein folded toward the light.
// Local seed keeps the rest of the garden independent of these sprays.
function sprays(x,y,z,size,j){
  const g=shape('hamletSpray'+j%3,()=>{
    const p=[],cs=[],ix=[]
    for(let i=0;i<11;i++){
      const a=2.4*i+j%3,d=.23+.1*cos(21*i)
      const stem=p.length/3
      for(const [r,h] of [[0,0],[d,.075*sin(7*i)],[d+.287,.185+.075*sin(7*i)]]){
        for(const w of [-.014,.014]){
          p.push(r*cos(a)+w*sin(a),h,r*sin(a)-w*cos(a))
          cs.push(.128,.161,.016)
        }
      }
      for(const k of [stem,stem+2])ix.push(k,k+2,k+1,k+1,k+2,k+3)
      for(let row=0;row<4;row++)for(const side of [-1,1]){
        const angle=a+side*(.84+.086*row)
        const tip=.197*(.83+.25*sin(5*i+row))
        const start=d+.093*row,h=.075*sin(7*i)+.059*row
        const base=p.length/3
        for(const [u,w,l,k] of [[0,0,0,.56],[.32,-.37,.29,.95],[.78,-.28,.32,1.11],
          [1,0,.22,.99],[.77,.3,.34,1.03],[.34,.36,.26,.79],[.5,0,.14,.71]]){
          p.push(start*cos(a)+tip*(u*cos(angle)+w*sin(angle)),h+tip*l,
            start*sin(a)+tip*(u*sin(angle)-w*cos(angle)))
          const c=tone(row===3?'#c8d839':row>0?'#7ea61a':'#50721a',k*(.86+.24*cos(14*i+row)))
          cs.push(c.r,c.g,c.b)
        }
        for(let k=0;k<6;k++)ix.push(base+6,base+k,base+(k+1)%6)
      }
    }
    return faces(p,cs,ix)
  })
  cast(g,'Leaves','#fff6da',[x,y,z],[size,size,size],[.16*cos(j),j*3.1,.31*sin(j)])
}

function hamlet(){
  for(const [j,house] of villas.entries()){
    const [x,y,z,size]=house
    dais(x,z,y,1.31*size,1.44*size,31+j,true)
    for(let k=0;k<3;k++){
      const u=x-.73-.34*k,h=y-.92-.34*k+.25*sin(11*j+k)
      const w=z+.54*k
      strut('Bark','#534326',[x,y-.63,z],[u,h,w],.087,.35,5)
      if(k===2)sprays(u,h,w,.89+.24*sin(j-k),j+k)
      bush((k+j)%4?'#86a220':'#a48225',[u,h,w],.979+.239*cos(3*j+k),k+j,true,.38)
    }
    cottage(house)
    // The seaward side faces into the garden. Tie its outside gallery
    // back into the pillar, below the flower boxes and front door.
    const yaw=house[4],edge=house[5]*size
    const p=(u,v,w)=>[x+u*cos(yaw)+w*sin(yaw),y+v,z+w*cos(yaw)-u*sin(yaw)]
    for(let i=0;i<4;i++)slab('Timber',tone('#935736',.74+.24*sin(i+j)),
      p(0,.016,edge+size*(i*.109-.147)),[1.82*size,.062,.108*size],[0,yaw,0])
    for(const k of [-1,1]){
      strut('Timber','#5e3023',p(.7*k*size,-.44,.73*edge),p(.7*k*size,0,edge+.16*size),.047,1,5)
    }
    strut('Bark','#534326',[x,y-.37,z],[x-.81,y-.24,z+.41],.066,.38,5)
    sprays(x-.81,y-.24,z+.41,.98,j)
    bush(j%3?'#9da51e':'#db9017',[x-.81,y-.24,z+.41],.84,j,false,.38)
  }
}

// Detached sea stack and lighthouse. Its eastern buttresses extend
// below low water.
function lighthouse(){
  const bx=50.37,bz=-45
  const stack=loft(12,26,(t,a,pole,k)=>{
    const y=[-2.41,-2.23,-.44,.14,.56,.91,1.54,2.53,2.87,3.43,3.67,3.79,3.83][k]
    const r=[0,1.48,1.63,1.682,1.606,1.464,1.317,.88,.84,.757,.722,.707,0][k]
    const f=fb(2*cos(a)+.46*t,sin(a)*3+.46*t)
    const stratum=sin(5*a+.52*t)+.84*cos(9*a-.31*t)+.58*cos(8*a+t)
    const width=r*(1+.102*stratum+.125*f)
    const col=k>9?'#debd2c':k>5&&f>-.32?'#aa8a16':k>4?'#915938':'#634342'
    const slope=pole?0:r*(f*.17+.123*cos(2*a+1))
    return [width*cos(a)+.243*(t-1),y+slope,width*.79*sin(a),tone(col,.9+.183*stratum+.28*f)]
  })
  cast(stack,'Rock','#ffe4d7',[bx,0,bz])
  for(let i=0;i<11;i++){
    const a=i*2.399,h=1.45+1.17*cos(5*a)+.38*sin(2*a),d=1.653-.346*h
    const x=bx+d*cos(a)-.06,z=bz+.79*d*sin(a)
    ledge(x,z,h,.54+.172*cos(i),.565,i,'#875838')
    stoneAt('#b6961d',[x,h-.07,z],[.431,.246,.412],[.24,a,.14],3,i%5)
  }
  for(let j=0;j<4;j++){
    const a=j*.5*PI+.2
    const jamb=(side,h,r)=>[bx+r*sin(a)+side*cos(a),h,bz+r*cos(a)-side*sin(a)]
    slab('Glass','#1b2d59',jamb(0,5.901,.309),[.11,.483,.034],[0,a,0])
    for(const side of [-1,1]){
      strut('Limestone','#f7e6ca',jamb(.066*side,5.629,.315),jamb(.066*side,6.163,.299),.016,.99,5)
      slab('Limestone','#dec5a6',jamb(0,5.896+.269*side,.314),[.171,.03,.096],[0,a,0])
    }
  }
  for(let j=0;j<4;j++)column('Limestone','#cbb796',[bx,3.85+.1075*j,bz],.725-.08*j,.127,.9,10)
  column('Limestone','#fff6ee',[bx,5.6125,bz],.351,2.95,.71,12)
  for(const [h,r,c] of [[6.362,.357,'#4464c5'],[6.975,.469,'#fff8de'],[7.162,.63,'#37559f'],[7.888,.588,'#e7e1d7']])
    column('Azure',c,[bx,h,bz],r,.171,1,10)
  column('Glow','#fff0ce',[bx,7.513,bz],.295,.7375,1,8)
  for(let j=0;j<6;j++){
    const a=tau*j/6
    column('Timber','#415896',[bx+.344*cos(a),7.55,bz+.344*sin(a)],.039,.8,1,5)
  }
  column('Azure','#3256ba',[bx,8.425,bz],.575,1.063,.025,10)
  column('Copper','#c29947',[bx,9.163,bz],.046,.675,.3,6)
  for(let j=0;j<10;j++){
    const a=tau*j/10
    const radial=(r,h)=>[bx+r*sin(a),h,bz+r*cos(a)]
    strut('Azure','#6884d4',radial(.58,7.913),radial(.025,8.95),.019,.44,4)
    strut('Timber','#51436a',radial(.57,7.25),radial(.561,7.51),.015,.96,5)
    strut('Limestone','#ffd9a7',radial(.561,7.51),[bx+.561*sin(a+tau/10),7.51,bz+.561*cos(a+tau/10)],.0175,.98,5)
  }
}
function cliffGardens(){
  for(const [x,z,s] of [[15.02,.92,.72],[26,-63,1.67],[23,-9,2.2],[17.8,-5.5,.45],[-28,-12,1.36]]){
    const h=bed(x,z)
    for(let j=0;j<6;j++){
      const a=j*2.399,r=s*.42
      stoneAt(j%3?'#877778':'#c7a593',[x+s*cos(a),h+.12,z+s*sin(a)],[r*1.61,r*(2+sin(j)),r*1.33],[.17,a,.32],3,j)
    }
    bush('#d59412',[x+s,h+.24,z+s],s*.59,2,false,.38)
  }
  for(let j=0;j<18;j++){
    const x=-15.54+.386*j
    ledge(x,-18+sin(j*4)*1.02,6.41+.75*cos(j*5),1.42,1.18,j,'#998c88')
  }
  for(let j=0;j<21;j++){
    const x=-35.94+1.097*j,z=-109+sin(j*4)*3.41
    const h=6.68+.34*cos(j*5)+.085*(x+32)+1.08*Math.exp(-((x+30)**2)/11)
    ledge(x,z,h,2.47,2.16,j,'#92877f')
    bush(j%3?'#7f436b':'#849229',[x,h+.34,z],1.67+.29*sin(j),j,false,.38)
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

// Two broken tongues spill over different ledges. Discharge converges as
// gravity accelerates each filament. A real slot exposes the dry bed between.
export function spillway(){
  foamingPool()
  const crest=9.34,level=4.04,g=9.81
  const T=Math.sqrt(2*(crest-level+.18)/g)
  for(let j=0;j<18;j++){
    const side=j<7?-1:1,u=side<0?j/6:(j-7)/10
    const speed=2.08+.168*cos(2.41*j)+.13*sin(7*u),x=side<0?-19.99+.86*u:-18.89+1.83*u
    const z=-23.78+.168*sin(u*4.3+j*.14),vx=.18-.53*u+.092*cos(j*.9)
    const path=t=>[x+vx*t+.096*sin(8*t+j)*t,crest+.044*sin(9*j)-.5*g*t*t,z+speed*t+.068*sin(15*t+j)]
    const thread=loft(19,6,(q,a,pole)=>{
      const time=(1-q)*T
      const [px,py,pz]=path(time)
      const d=pole?0:Math.pow(speed/Math.hypot(speed,g*time),.378)
      const w=(.215+.032*cos(13*q+j)+.046*sin(j*4.24)**2)*d
      const shade=.8+.18*cos(2*a+q*13+j)+.16*sin(q*26+3*j)
      return [px+w*cos(a),py+.044*d*sin(a),pz+w*sin(a)*1.52,tone('#cdffff',shade)]
    })
    cast(thread,'Glacier',j%4?'#6acee7':'#cefcff',[0,0,0])
    const [a,b,c]=path(T)
    if(j%3===1){
      const trace=Array.from({length:11},(_,k)=>{
        const [p,h,r]=path(T*(.043+k*.086))
        return [p,h+.03,r+.096]
      })
      wire('Foam','#f3ffff',trace,.029,4)
    }
    for(let k=0;k<7;k++){
      const f=2.399*j+k*3.69,r=.14+.088*k
      const d=.035+.048*cos(j*k+11)**2
      oval('Foam',k%3?'#c6faff':'#ffffff',[a+cos(f)*r,level+.12+.14*sin(j*f),c+sin(f)*r],[d,.61*d,d*1.93],[],6)
      const [px,py,pz]=path(T*(.53+.067*k))
      const w=.019+.02*cos(j+k)**2
      oval('Foam','#beeff8',[px+.19*sin(k),py,pz+.25*cos(f)],[w,w*1.8,w],[],5)
    }
  }
}

export function shelves(){
  garden()
  hamlet()
  lighthouse()
  cliffGardens()
  headrace()
  travertine()
  // The two older catchments feed the western cascades.
  for(const [x,z,y,w,d] of [[-18.85,-27.84,9.38,2.61,4.26],[-24.64,-108,6.5,9.16,7.2]]){
    const surface=shape('pool',()=>loft(8,46,(t,a,pole,i)=>{
      const h=[-.4,-.36,-.19,-.065,-.012,0,0,0,0][i]
      const s=[0,.75,.95,1,1,.91,.71,.44,0][i]*(1+.051*sin(5*a)+.036*sin(7*a))
      const tint=tone(i<4?'#246986':i===4?'#b6fafa':'#36aec1',.91+.22*fb(8*s*cos(a),15*s*sin(a)))
      return [cos(a)*s,h,s*sin(a),tint]
    }))
    const depth=(y+.25)/.4
    cast(surface,'Glacier','#194b69',[x,y,z],[w,depth,d])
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
  // A shallow scour basin catches the jets. Streaks of foam follow the
  // impact rings downstream rather than drawing a second vertical waterfall.
  const apron=shape('plunge',()=>loft(33,78,(t,a,pole,i)=>{
    const r=i<4?[0,.88,.99,1][i]:(33-i)/30
    const s=r*(1+.04*sin(5*a)+.057*cos(7*a))
    const x=s*cos(a),z=s*sin(a),foam=fb(9*x,15*z)
    const wave=Math.hypot(x*11.2,z*13.92+10.9)
    const crest=Math.exp(-.28*wave)*sin(9.13*wave+foam)
    const swirl=fb(7*x,24*z+.94*sin(8*x)+.61*foam)
    const y=i<4?[0,.21,.79,.962][i]:1+.013*swirl+.008*crest+.004*sin(22*z+7*x)
    const c=i<3?'#183955':i<9?'#12a5dd':'#2addde'
    return [x,y,z,tone(c,.72+.43*swirl+.22*foam+.28*crest)]
  }))
  cast(apron,'Glacier','#097d91',[-18.9,-.31,-10.28],[11.2,4.35,13.92])
  for(let j=0;j<22;j++){
    const pts=[]
    for(let k=0;k<=8;k++){
      const a=.67*j+.14*k,r=1.02+.087*j+.17*sin(5*a)
      pts.push([-18.8+4.2*cos(a)*r*.35,4.10+.022*sin(2*a),-21.19+sin(a)*r*.56+.081*j])
    }
    wire('Foam',j%3?'#b9ebef':'#f6fbff',pts,.008+.006*(j%4),4)
  }
  for(let i=0;i<12;i++){
    const a=.14+i*.103
    ledge(-18.9+11.17*cos(a),-10.28+13.49*sin(a),4.21+.64*cos(i*3.7),1.54,1.04,i,'#8c8183')
  }
  // Blocks catch spray beside the upper chute.
  for(let i=0;i<17;i++){
    const x=-19+.19*i
    ledge(x,-21+sin(i*3),2.82+1.7*sin(i*5),.76,.81,i)
  }
  // Weathered shoulder above the upper cascade, with flecks of ochre
  // and low scrub interrupting the rock face.
  for(let j=0;j<38;j++){
    const a=j*2.399,bank=-26+13.4*cos(a)
    if(sin(a)>.1&&(Math.abs(bank+18)<2.4||Math.abs(bank+29)<2.8))continue
    const x=-24.95+(10.23-1.55*Math.max(0,sin(a)))*cos(a),z=-104.2+6.1*sin(a)
    const h=6.39+.67*fb(x*.67,z*.21)
    if(cos(a)<-.72||cos(a)>.78){
      const size=cos(a)<0?5.21:3.76
      stoneAt('#89787c',[x,h-.24,z],[size,.79,2.33],[.12,.03,.02],3,j%6)
    }
    ledge(x,z,h,1.88,1.76,j,j%3?'#887178':'#c5ac49')
    bush(j%3?'#778326':'#803967',[x,h+.56,z],1.74+.36*cos(j*4),j,false,.38)
  }
  for(let j=0;j<18;j++){
    const x=-18+j*.94,z=-26+1.8*sin(3*j)
    stoneAt('#cfdf0e',[x,10.96-.015*(x+9)**2,z],[1.22,.32,1.87],[.05,j,.08],2,j%6)
  }
  // Fans of fractured slate shield the foot of the upper falls.
  // Leave the two spillways clear and stagger the heights across the ledge.
  for(let j=0;j<21;j++){
    const x=-42+j*1.66,z=-98.7+2.49*cos(1.5*j)
    if(j<3||Math.abs(x+18)<3.27||Math.abs(x+29)<3.12)continue
    const h=2.82+1.52*cos(j*.8)
    const toe=Math.min(-15.8,Math.max(-33,x))
    ledge(toe,z,h,2.21,2.16,j,'#94858a')
    ledge(toe-.78,z+1.62,h*.58,1.65,2.01,j+3,'#817382')
    if(j%3)bush(j%4?'#808224':'#964348',[toe,h+.25,z],1.41,j,false,.38)
  }
  // Coarse gravel and broken grass clumps at the downstream waterline.
  for(let j=0;j<29;j++){
    const a=tau*j/29,x=-19+9.24*cos(a),z=-16.3+7.84*sin(a)
    if(Math.abs(sin(a))>.73)continue
    const h=4.21+.72*sin(4.18*j)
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
      if(h<7||z>=-32||i===174){
        if(points.length>4)wire('Limestone','#ab9981',points,.051,4)
        points=[]
      }else points.push([x,h+.038,z])
    }
  }
}
