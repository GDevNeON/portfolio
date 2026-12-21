import {T,v,faces,cast,shape,tone,rod,wire,oval,loft,sin,cos,PI,tau,r} from './form.js'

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
  if(decorated==='head'){
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){
        const t=.015*j
        line([[.5,.056+t],[.5+s*.13,.028+t],[.5+s*.29,.053+t],[.5+s*.466,.022+t]],.014)
      }
      line([[.5,.163],[.5+s*.117,.187],[.5+s*.38,.211],[.5+s*.391,.229],[.5,.209],[.5-s*.265,.183]],.014)
      line([[.5,.185],[.5+s*.39,.271],[.5+s*.34,.28],[.5,.218],[.5-s*.25,.26]],.02)
    }
    return
  }
  if(!decorated)return
  for(const k of [-1,1]){
    const atSide=path=>path.map(([u,t])=>[.5+k*u,t])
    line(atSide([[.459,.49],[.28,.503],[.128,.542],[0,.602],[.033,.533],[.205,.463],[.447,.411]]),.023)
    line(atSide([[.4,.449],[.22,.466],[.096,.459],[0,.383],[.044,.47],[.256,.553],[.452,.574]]),.021)
    line(atSide([[0,.423],[.13,.496],[0,.536],[.073,.489],[0,.423]]),.018)
    for(const u of [.431,.46])line(atSide([[u,.003],[u,.995]]),.013)
  }
}
function pennant(origin,length,width,phase,drift,c){
  // Bend increases towards the unrestrained ends. A shorter ripple travels
  // down the edge, while the twist rotates the cross section about the flow.
  const at=(u,t)=>{
    const a=phase+t*8.1
    const w=width*(u-.5)*(.34+.95*sin(t*PI))*(1-.96*t**8)
    return [origin[0]+t*length,origin[1]+t*drift+.33*sin(t*PI)*sin(a)+.19*t*sin(t*13+phase)+w*cos(a*.62),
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
  const hook=[[-.13,1.64,.07],[-.01,1.84,.04],[.21,1.88,.04],[.39,1.79,.06]]
  wire('Azure','#322147',hook.map(q=>point(...q)),.047*scale,6)
  for(const k of [-1,1]){
    const brim=[[.21*k,.48,.19],[.06*k,.31,.21],[.51*k,-.12,.26],[1.03*k,-.41,.19],[1.37*k,-.39,.14]]
    wire('Azure','#21233c',brim.map(q=>point(...q)),.048*scale,6)
    for(let i=0;i<3;i++){
      const d=.26-.052*i
      const lo=[0,-d,.37],hi=[0,d,.37]
      spar(lo,[k*d*.81,0,.37],.028,1,i===1?'Copper':'Azure',i===1?gilt:indigo)
      spar(hi,[k*d*.81,0,.37],.028,1,i===1?'Copper':'Azure',i===1?gilt:indigo)
    }
  }
  spar([-2.49,.53,.16],[2.31,-.57,-.19],.085,1)
  spar([-1.39,-.37,.19],[.91,.29,.08],.062,.17,'Copper',gilt)
  for(const k of [-1,1]){
    const trace=[[0,-.46,.16],[k*.44,-.11,.17],[k*.25,.26,.19],[0,.59,.19],[-k*.16,.28,.19],[0,.11,.19]]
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
    const w=second?.28+.56*t+1.47*sin(t*PI):1.22+2.36*t+.31*sin(t*PI)
    const belly=sin(PI*u)*sin(PI*t)
    return point(-.03+t*heel[0]+(u-(second?.19:.33))*w+.28*belly+(second?-.22*sin(PI*t):.22*sin(PI*t)*(1-u)**2),-.08+t*heel[1]+u*(second?3.37:1.89)*t-.37*u-.45*sin(PI*u),
      heel[2]*t+.25+.53*belly-.39*u+.027*sin(36*u+3*t)*sin(t*PI)+dz)
  }
  cloth(sail,second?'#ef9f27':'#99551c',second||'head')
  // Stepped mast and shrouds connect to the frames under the deck.
  const frame=second?[-18.3,17.65,49.1]:[-18.64,17.6,49.4]
  rod('Timber',oak,frame,point(...heel),.24)
  for(const k of [-1,1])rod('Timber',rope,[frame[0]+2*k,17.6,49.6],point(0,0,0),.022)
  if(second)return
  for(let i=0;i<5;i++)pennant(point(.1,-.08,.16),[6.1,5.1,8.12,5.37,6.39][i],[.079,.135,.281,.211,.152][i],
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
  // Under pressure the clew draws away from the mast. A deep leeward fold
  // opens below the yard. Its lower point is pulled back by a sheet.
  const inner=(u,t,dz=0)=>{
    const belly=sin(PI*t)*sin(PI*u)
    return point(1.16+.62*t-1.61*t*t+u*(1.27+2.21*t)+.17*belly,
      -4.72-6.68*t+.63*u*t-.15*sin(PI*u),
      .955+.45*t+.39*belly-.43*u+.036*sin(u*PI*6)*sin(t*PI)+dz)
  }
  cloth(inner,'#9d541d',false)
  rod('Timber',rope,inner(0,1),[-23.42,17.68,50.22],.017)
  rod('Timber',rope,inner(.57,0),[-21.61,17.68,50.22],.014)
  // Bias-cut outer panel. The exposed leech scallops between reef points.
  const outer=(u,t,dz=0)=>{
    const belly=sin(t*PI)*sin(PI*u)
    const width=1.69+.72*t+1.15*sin(PI*t)+.51*sin(1.87*PI*t)
    const edge=(.148*cos(13*PI*(t-.31))-.025)*sin(PI*t)**.45
    return point(1.83+3.51*t+u*(width-1.95*t+.59*t**5)+.32*belly+u**4*edge,
      -4.675-8.13*t-.15*u-.047*sin(9*PI*t)*u**5-.15*sin(PI*u),
      1.17+.24*t-.38*u+.51*belly+.08*sin(5*PI*u+t)*sin(PI*t)+dz)
  }
  cloth(outer,'#bd7429',true)
  for(const u of [.33,.66,1])rod('Timber',rope,outer(u,1),[-15.7,19.44,51.42],.012)
  for(let i=0;i<8;i++){
    const a=.5+i*.051
    wire('Copper',gilt,[[a,-4.234,.605],[a+.04,-4.468,.506],[a+.04,-4.68,.565]].map(p=>point(...p)),.014,4)
  }
  // Unequal braces and bowed tie between the lower spars.
  for(let i=0;i<2;i++){
    const bow=Array.from({length:13},(_,j)=>{
      const u=j/12
      return point(.96-u*(i?3.04:1.74),-4.62-u*.96-.24*cos(u*PI)+.24*sin(u*PI),.53+.1*sin(u*PI))
    })
    wire('Azure','#343248',bow,i?.033:.044,6)
  }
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
// Wind-bent leaf stems and ends at different depths in front of the
// western rock fan. The underside rolls towards the light at the tip.
const gust=[
  [[-8.53,29.36,64.54],[-7.48,28.72,64.59]],
  [[-6.87,28.69,65.93],[-6.33,28.46,65.95]],
  [[-6.29,28.42,65.65],[-6,28.47,65.65]],
  [[-6,27.81,65.39],[-5.58,27.87,65.39]],
  [[-5.62,27.98,64.56],[-5.27,27.42,64.6]],
  [[-7.21,28.38,64.95],[-7.01,28.33,64.96]],
  [[-6.92,28.16,65.07],[-6.76,28.14,65.07]]
]
function toss(leaf,i){
  const [base,end]=gust[i]
  const delta=v(...end).sub(v(...base)),height=delta.length()/Math.hypot(1,.25)
  const d=delta.normalize(),w=d.clone().cross(v(.41,.16,1)).normalize()
  const normal=w.clone().cross(d)
  const turn=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(w,d,normal))
  turn.multiply(new T.Quaternion().setFromAxisAngle(v(1,0,0),-Math.atan(.25)))
  turn.multiply(new T.Quaternion().setFromAxisAngle(v(0,1,.25).normalize(),.34*cos(i*2.4)))
  cast(leaf,'Leaves',i%3?'#ffb334':'#ee9933',base,[height*.94,height,height],turn)
}
// The foremost samara folds around the midrib. Sweep the upper and
// lower skins together, rolling the margins back along the curved spine.
function copperLeaf(){
  const vein=[[-8.5182,29.3386,64.5404,0],
    [-8.339,29.3369,64.5094,0.036],
    [-8.1341,29.2763,64.5341,0.084],
    [-8.0007,29.171,64.5724,0.1373],
    [-7.8854,29.0372,64.6428,0.1783],
    [-7.7683,28.9324,64.7206,0.1596],
    [-7.6548,28.8279,64.6782,0.094],
    [-7.4822,28.7154,64.5861,0]]
  const origin=v(...vein[0]),spine=new T.CatmullRomCurve3(vein.map(p=>v(...p).sub(origin)))
  const g=loft(28,14,(t,a,pole)=>{
    const u=t*(vein.length-1),i=Math.min(Math.floor(u),vein.length-2)
    const w=vein[i][3]+(vein[i+1][3]-vein[i][3])*(u-i)
    const p=spine.getPoint(t),d=spine.getTangent(t)
    const n=v().crossVectors(v(.47,.13,1),d).normalize(),b=n.clone().cross(d)
    const side=cos(a),r=w*(1+.042*sin(27*t+2*a))
    const ridge=.064*Math.exp(-side*side*14)
    p.addScaledVector(n,r*side).addScaledVector(b,w*(.086*sin(a)-.42*side*side+ridge+.17*side*sin(8*t)))
    const c=tone('#ffc356',.96+.25*side+.24*ridge-.13*t)
    return [...p,c]
  })
  cast(g,'Leaves','#ffffff',origin.toArray())
}
function foliage(){
  const geometry=shape('maple-samara',()=>loft(14,10,(t,a,pole)=>{
    const w=pole?0:sin(t*PI)**.82
    return [.214*w*cos(a),t,.024*w*sin(a)+.25*t*t+.14*w*Math.abs(cos(a)),tone('#fff8cd',.75+.25*t)]
  }))
  for(let i=0;i<29;i++){
    const u=i/28
    const h=r(.13,.49)*(1.49-1.19*u)
    const pos=[-7.7+u*8.47,29.22-3.09*u+.38*cos(8*u)+r(-.44,.44),65+r(-.7,.7)]
    // The nearest leaf crosses the gap before the water instead of
    // blotting out the impact of the west spillway.
    if(i===16){pos[0]-=.496;pos[1]-=.211}
    const rotation=[.32,r(0,tau),r(.65,2.34)]
    if(i===0)copperLeaf()
    else if(i<gust.length)toss(geometry,i)
    else cast(geometry,'Leaves',i%3?'#ffae39':'#ffb319',pos,[h,h,h],rotation)
  }
}
export function windsong(){
  vessel()
  foliage()
}
