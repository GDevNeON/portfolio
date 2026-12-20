import {faces,cast,shape,tone,rod,wire,oval,loft,sin,cos,PI,tau,r} from './form.js'

// The hull is 11 m long. The forward spar is stepped below the gunwale.
// All cloth and embroidery use the same billowed surface, including the hems.
const oak='#523032',indigo='#222045',gilt='#dbb372',rope='#382539'
function panel(at,tint,rows,cols){
  const points=[],colors=[],indices=[]
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,t=j/rows
    points.push(...at(u,t))
    const c=tone(tint,.82+.16*sin(PI*u)+.047*cos(u*41)+.031*sin(u*81+t))
    colors.push(...c)
    const n=j*(cols+1)+i
    if(i&&j)indices.push(n-cols-2,n-1,n,n-cols-2,n,n-cols-1)
  }
  cast(faces(points,colors,indices),'Cloth','#ffffff',[0,0,0])
}
function cloth(at,c,decorated){
  panel(at,c,42,36)
  const line=(path,radius,kind='Cloth',ink=gilt)=>{
    const coords=[]
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1],[s,t]=path[i]
      for(let j=0;j<8;j++)coords.push(at(x+(s-x)*j/8,y+(t-y)*j/8,.014))
    }
    coords.push(at(...path.at(-1),.014))
    wire(kind,ink,coords,radius,5)
  }
  for(const u of [.01,.045,.949,.99])line([[u,0],[u,1]],.015)
  for(let i=1;i<6;i++)line([[i/6,0],[i/6,1]],.006,'Cloth','#9d5221')
  if(!decorated)return
  for(const k of [-1,1]){
    const atSide=path=>path.map(([u,t])=>[.5+k*u,t])
    line(atSide([[.46,.98],[.415,.75],[0,.48],[.28,.29],[0,.18],[.23,.3],[0,.43],[.45,.65]]),.032)
    line(atSide([[0,.42],[.21,.53],[0,.62],[.13,.53],[0,.46]]),.029)
    line(atSide([[.44,.064],[.27,.041],[0,.085]]),.025)
  }
}
function pennant(origin,length,width,phase,drift,c){
  // Bend increases towards the unrestrained ends. A shorter ripple travels
  // down the edge, while the twist rotates the cross section about the flow.
  const at=(u,t)=>{
    const a=phase+t*8.1
    const w=width*(u-.5)*(.34+.95*sin(t*PI))*(1-.96*t**8)
    return [origin[0]+t*length,origin[1]+t*drift+.31*t*sin(a)+.2*t*sin(t*14+phase)+w*cos(a*.62),
      origin[2]+.49*sin(t*8)*t+.36*t+w*sin(a*.62)]
  }
  panel(at,c,54,6)
}
function mast(p,heel,scale,second){
  const point=(x,y,z)=>[p[0]+scale*x,p[1]+scale*y,p[2]+scale*z]
  const spar=(a,b,d,end=1,mat='Timber',c=oak)=>rod(mat,c,point(...a),point(...b),scale*d,end,10)
  spar(heel,[0,0,0],.181,.59)
  spar([0,0,0],[-.13,1.99,.07],.147,.57,'Azure',indigo)
  spar([-.13,1.99,.07],[.27,1.79,.11],.12,.08,'Azure',indigo)
  spar([-2.49,.53,.16],[2.31,-.57,-.19],.085,1)
  spar([-1.39,-.37,.19],[.91,.29,.08],.062,.17,'Copper',gilt)
  for(const k of [-1,1]){
    const trace=[[0,-.55,.16],[k*.44,-.11,.17],[k*.25,.26,.19],[0,.59,.19],[-k*.16,.28,.19],[0,.11,.19]]
    for(let i=1;i<trace.length;i++)spar(trace[i-1],trace[i],.045,1,'Copper',gilt)
    const horn=[[0,.29,.38],[k*.39,-.12,.4],[k*.84,-.42,.39],[k*1.28,-.45,.36]]
    for(let j=1;j<horn.length;j++)spar(horn[j-1],horn[j],.097-.014*j,j===3?.09:.88,'Azure',indigo)
    const rim=horn.map(([x,y,z])=>point(x,y+.047,z+.059))
    wire('Copper',gilt,rim,.017*scale,5)
    for(let j=1;j<=4;j++){
      const u=k*(.71+.37*j)
      spar([u,-.231*u,.19],[u,-.231*u+.017,.191],.107,1,'Copper',gilt)
    }
    spar([k*.31,-.04,.1],[k*.3,.63,.15],.059,.21,'Azure',indigo)
  }
  for(const k of [-1,1]){
    const flourish=[[0,.04,.47],[.17,.33,.47],[.14,.49,.46],[.04,.61,.44],[.29,.57,.4],[.43,.31,.4],[.67,.18,.41]]
    wire('Azure','#34326a',flourish.map(([x,y,z])=>point(k*x,y,z)),.043*scale,5)
    wire('Copper',gilt,flourish.map(([x,y,z])=>point(k*x,y+.027,z+.035)),.013*scale,4)
  }
  oval('Glass','#596cf1',point(0,0,.48),[.096,.165,.085])
  for(const [a,b] of [[[-2.48,.53,.16],[0,0,0]],[[0,0,0],[-.13,1.99,.07]],[[0,0,0],[1.1,-4.7,.15]]])
    spar(a,b,.017,1,'Copper',gilt)
  const sail=(u,t,dz=0)=>{
    const w=second?.31+.98*t+1.48*sin(t*PI):1.29+2.56*t+.34*sin(t*PI)
    const belly=sin(PI*u)*sin(PI*t)
    return point(-.03+t*heel[0]+(u-(second?.17:.33))*w+.28*belly,-.08+t*heel[1]+u*(second?3.37:1.89)*t-.37*u-.45*sin(PI*u),
      heel[2]*t+.25+.53*belly-.39*u+.027*sin(36*u+3*t)*sin(t*PI)+dz)
  }
  cloth(sail,second?'#ffbd36':'#98622b',second)
  // Stepped mast and shrouds connect to the frames under the deck.
  const frame=second?[-18.3,17.65,49.1]:[-18.64,17.6,49.4]
  rod('Timber',oak,frame,point(...heel),.24)
  for(const k of [-1,1])rod('Timber',rope,[frame[0]+2*k,17.6,49.6],point(0,0,0),.022)
  if(second)return
  for(let i=0;i<5;i++)pennant(point(.1,-.08,.16),[6.2,5.1,8.43,5.65,5.93][i],[.105,.158,.34,.26,.16][i],
    i*2.7,[.8,-.04,-1.92,-1.36,-.89][i],i===0?'#f79122':'#ff6e20')
  const boom=point(.99,-4.62,.42)
  // Braced saddle, collars and metal pin heads on the lower yard.
  for(const z of [.19,.54]){
    spar([.14,-4.72,z],[1.73,-4.72,z],.093,.95)
    spar([.71,-4.19,z],[1.32,-4.19,z],.066,.91)
    for(const x of [.69,1.31]){
      spar([x,-4.19,z],[x-.29,-4.73,z],.071,.82)
      spar([x,-4.19,z],[x+.23,-4.73,z],.071,.82)
      spar([x,-4.19,.13],[x,-4.19,.62],.053,1,'Copper',gilt)
      for(const k of [-1,1])oval('Copper',gilt,point(x+.25*k,-4.72,z+.083),[.043,.043,.018],[],6)
    }
  }
  for(const q of [[-3.68,-4.11,.03],[-5.73,-6.13,.01],[-1.46,-7.21,.81],[6.17,-5.32,-.35]])
    rod('Timber',oak,boom,point(...q),.093,.18)
  for(const q of [[-3.68,-4.11,.03],[-5.73,-6.13,.01],[-1.46,-7.21,.81],[6.17,-5.32,-.35]])
    rod('Copper',gilt,point(...q),point(1.04,-4.27,.15),.012)
  for(const cleat of [[-23.42,17.68,50.22],[-19.44,17.69,50.48],[-15.7,22,52]])
    rod('Timber',rope,boom,cleat,.022)
  for(let j=0;j<3;j++)spar([.71+j*.18,-4.72,.22],[.81+j*.18,-4.19,.16],.041,.93,'Copper',gilt)
  // The leeward corner bellies out below the lower yard.
  cloth((u,t,dz=0)=>{
    const bow=sin(PI*t)*sin(PI*u)
    return point(1.17+u*.19+t*(.62+u*1.98)-.76*t*t+.22*bow,
      -4.72-6.69*t+.47*u*t,.13+.22*bow+t*.19+dz)
  },'#95581e',false)
  cloth((u,t,dz=0)=>{
    const bow=sin(PI*t)*sin(PI*u)
    return point(1.41+1.15*t+u*(1.35+.84*t+1.63*sin(PI*t))+.53*bow,
      -4.72-t*8.1-u*(.21+.34*t)-1.36*u*sin(t*PI)-.36*sin(u*PI),
      1.02+.55*bow+.54*t-u*.46+dz+.016*sin(26*u+t)*sin(t*PI))
  },'#cf8b2d',true)
}
function vessel(){
  const p=[-21.68,32.62,54]
  const hull=loft(56,32,(t,a,pole)=>{
    const w=pole?0:sin(t*PI)**.66
    return [3.15*w*cos(a),11*t,2.53*w*sin(a)+4.2*(t-.5)**2+.14*sin(8*a)*w,tone('#8165ab',.81+.17*cos(a*26))]
  })
  const keel=[-26.1,16.7,48.7]
  cast(hull,'Azure','#453979',keel,[1,1,1],[.02,.1,-1.56])
  for(let j=0;j<8;j++){
    const pts=[]
    for(let i=0;i<=24;i++){
      const t=i/24
      pts.push([-26+11*t,17.82+j*.193-.79*sin(PI*t)+1.4*t**6,48+2.43*sin(t*PI)+.19*sin(j*.56)])
    }
    wire(j%3?'Timber':'Copper',j%3?indigo:gilt,pts,.066)
  }
  const prow=[[-18,20,51],[-15.7,22,52],[-15.18,24.7,54.7],[-15.09,26.8,55.7],[-14.28,29.3,55.7]]
  for(let i=1;i<prow.length;i++)rod('Azure',indigo,prow[i-1],prow[i],.7/i,.42,12)
  rod('Timber',oak,[-18,20,51],[-19.3,18,49],.44)
  // Laminated gunwale with a rolled sheer below the carved beak.
  const sweep=shape('sweptHull',()=>loft(24,18,(t,a,pole)=>{
    const w=pole?0:sin(t*PI)**.66
    return [-18+3.03*t+.41*sin(t*PI)+.54*w*cos(a),
      19.55+6.24*t,51+4.55*t+.71*w*sin(a),tone('#504388',.67+.25*sin(a*9))]
  }))
  cast(sweep,'Azure','#484079',[0,0,0])
  for(let j=0;j<9;j++){
    const a=1.44+j*.225
    const trim=Array.from({length:23},(_,i)=>{
      const t=i/22,w=sin(t*PI)**.66
      return [-18+3.03*t+.41*sin(t*PI)+.56*w*cos(a),
        19.55+6.24*t,51+4.55*t+.739*w*sin(a)]
    })
    wire(j%4?'Azure':'Copper',j%4?'#24235e':'#8b91d3',trim,.018,4)
  }
  for(let k=0;k<4;k++){
    const edge=[]
    for(let i=0;i<4;i++)for(let j=0;j<8;j++){
      const t=j/8,a=k*PI*.5+(i+t)*3.44,w=.61/(1+i+t)
      const [x,y,z]=prow[i].map((q,n)=>q+(prow[i+1][n]-q)*t)
      edge.push([x+w*cos(a),y,z+w*sin(a)])
    }
    edge.push(prow[4])
    wire('Limestone','#d3dcff',edge,.043,5)
  }
  mast(p,[3.04,-14.42,-.7],1,false)
  mast([-22.19,31.26,49.25],[2.75,-13.6,-1.02],.84,true)
  for(const head of [p,[-22.19,31.26,49.25]])rod('Timber',rope,head,prow[1],.019)
}
function foliage(){
  const geometry=shape('maple-samara',()=>loft(14,10,(t,a,pole)=>{
    const w=pole?0:sin(t*PI)**.82
    return [.214*w*cos(a),t,.024*w*sin(a)+.25*t*t+.14*w*Math.abs(cos(a)),tone('#fff8cd',.75+.25*t)]
  }))
  for(let i=0;i<29;i++){
    const u=i/28
    const h=r(.14,.56)*(1.62-1.13*u)
    const pos=[-7.7+u*8.47,29.22-3.09*u+.19*cos(7*u)+r(-.31,.31),65+r(-.7,.7)]
    cast(geometry,'Leaves',i===5?'#fffff7':i%3?'#ffae39':'#ffb319',pos,[h,h,h],[.32,r(0,tau),r(.65,2.34)])
  }
}
export function windsong(){
  vessel()
  foliage()
}
