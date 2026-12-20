// The fluted tower, neighbouring dome and carved archivolt in the east court.
// Local Y is vertical. Courses remain level as the centre of the shaft moves.
import {faces,cast,loft,tone,rod,block,column,wire,torus,oval,sin,cos,PI,tau} from './form.js'
const chalk='#f2eee6',pearl='#d8dafe',blue='#2036a3',ink='#1c275a'
const axis=h=>[47.74+.155*(h-17.68),h,8.35-.129*(h-17.68)]
const polar=(origin,d,a)=>[origin[0]+d*sin(a),origin[1],origin[2]+d*cos(a)]
const pt=(h,d,a)=>polar(axis(h),d,a)
function turned(kind,col,origin,section,n=64){
  const g=loft(section.length-1,n,(t,a,pole,j)=>{
    const [h,d,b=1]=section[j]
    return [...polar(origin(h),pole?0:d,PI*.5-a),tone('#ffffff',b)]
  })
  cast(g,kind,col,[0,0,0])
}

// Staggered slate courses. Each shingle has an exposed lower lip, bed and two
// cut edges. A single wedge per latitude is shared all around the building.
function roof(origin,profile,tint,count){
  const last=profile.length-1
  turned('Azure',ink,origin,[[profile[0][0],0],...profile,[profile[last][0],0]],80)
  for(let j=0;j<last;j++){
    const [y0,r0]=profile[j],[y1,r1]=profile[j+1],p=origin(y0),q=origin(y1)
    const n=Math.max(12,Math.round(count*r0/profile[0][1]))
    const a=.984*PI/n
    const coordinates=[],indices=[],colours=[]
    const at=(s,r,h,d)=>[s*r*sin(a),h,r*cos(a)+d]
    const bottom=.046,top=.019
    // Course normals are flat at the cut lip. A bevel catches the sunset.
    const section=[[r0-.047,-.014,.48],[r0+bottom-.012,-.012,.76],
      [r0+bottom,.016,1.09],[r1+top,y1-y0+.028,1],[r1-.052,y1-y0+.019,.82]]
    for(let i=0;i<section.length;i++){
      const [r,h,b]=section[i]
      for(const s of [-1,1]){
        coordinates.push(...at(s,r,h,0))
        colours.push(b,b,b)
      }
      const lo=i*2,hi=(lo+2)%10
      indices.push(lo,lo+1,hi+1,lo,hi+1,hi)
    }
    for(let i=1;i<4;i++)indices.push(0,2*i,2*i+2,1,2*i+3,2*i+1)
    const g=faces(coordinates,colours,indices).toNonIndexed()
    g.computeVertexNormals()
    for(let k=0;k<n;k++){
      const az=tau*(k+.5*(j%2))/n
      // Shift the crown between two courses without shearing instance matrices.
      // The continuous bed fills the small offset below the overlap.
      const pos=[p[0]+.31*(q[0]-p[0]),p[1],p[2]+.31*(q[2]-p[2])]
      const b=.86+.136*cos(17*k+9*j)+.117*sin(k*3.71+j*3)+.137*cos(4*az+j*.19)
      cast(g,'Azure',tone(tint,b),pos,[1,1,1],[0,az,0])
    }
  }
}
function lancets(bottom,top,radius,count,dip){
  // The darker lining is behind the stonework. At the eaves each flute
  // forks into two ribs, leaving a continuous rhythm of recessed lozenges.
  turned('Plaster',chalk,axis,[[bottom,0],[bottom,radius],[top-dip-.045,radius],
    [top-dip,radius-.094],[top,radius-.094],[top,0]],count*2)
  const width=radius*PI/count
  turned('Glass','#54608f',axis,[[top-dip-.04,0],[top-dip-.04,radius-.067],
    [top,radius-.056],[top,0]],count*2)
  for(let i=0;i<count;i++){
    const a=i*tau/count
    const wall=(h,d,t)=>pt(h,radius+d,a+PI*t/count)
    rod('Limestone',i%3?chalk:pearl,wall(bottom,.001,0),wall(top-dip,.013,0),width*.28,.86,7)
    for(const s of [-1,1]){
      const p=wall(top-dip,.014,0),q=wall(top-dip*.44,.039,s*.74)
      rod('Limestone',chalk,p,q,width*.256,.84,5)
      rod('Limestone',pearl,q,wall(top,.045,s),width*.216,.64,5)
      rod('Limestone',chalk,q,wall(top,.048,0),width*.18,.45,5)
    }
  }
}
export function lantern(){
  turned('Plaster','#e2deed',axis,[[13,0],[13,3.08],[28.48,3.02],[28.58,2.98],[28.64,0]])
  // Broad, shallow pointed niches below the glazed band.
  for(let i=0;i<14;i++){
    const a=i*tau/14
    for(const k of [-1,1]){
      const b=a+k*PI/14
      rod('Limestone',pearl,pt(17.58,3.055,b),pt(27.56,3.024,b),.079,.96,8)
      const curve=[0,.33,.66,.83,1].map(t=>pt(27.5+.93*Math.sqrt(t),3.04,a+(b-a)*(1-t)))
      wire('Limestone',chalk,curve,.062,5)
      const pts=[0,.15,.42,.69,1].map(t=>pt(21.35+2.18*Math.sqrt(t),3.075,a+(b-a)*.88*(1-t)))
      wire('Limestone',pearl,pts,.066,6)
    }
  }
  turned('Limestone',pearl,axis,[[28.38,0],[28.38,3.08],[28.52,3.25],[28.62,3.25],[28.66,0]])
  roof(axis,[[28.57,3.27],[28.79,3.21],[29,3.15],[29.23,3.08],[29.46,3.01]],'#334391',72)
  lancets(29.39,34.13,2.99,44,1.19)
  turned('Azure',ink,axis,[[34.035,0],[34.035,3.175],[34.115,3.32],[34.17,0]])
  const dome=[[34.11,3.26],[34.27,3.11],[34.48,3.054],[34.73,2.99],[34.98,2.918],
    [35.21,2.82],[35.45,2.72],[35.68,2.608],[35.895,2.488],[36.115,2.349],
    [36.325,2.208],[36.549,2.045],[36.75,1.872],[36.954,1.685],[37.15,1.48],
    [37.33,1.268],[37.53,1.03],[37.665,.85]]
  roof(axis,dome,'#162e99',68)
  lancets(37.5,39.8,.885,24,.56)
  turned('Limestone',pearl,axis,[[39.74,0],[39.74,.953],[39.81,1],[39.84,0]],32)
  turned('Azure',blue,axis,[[39.82,0],[39.82,.968],[43.88,.019],[43.9,0]],10)
  for(let i=0;i<10;i++){
    const a=PI*.5-i*tau/10
    rod('Azure',i%2?'#6579d1':'#414996',pt(39.79,.97,a),pt(43.9,0,a),.026,.22,5)
  }
}

export function basilica(){
  const origin=y=>[54.84,y,-3.48]
  // Long low crown behind the two towers. A full drum closes its underside.
  turned('Plaster','#dad3ee',origin,[[4.6,0],[4.6,5.68],[28.35,5.68],[28.49,5.83],[28.51,0]])
  turned('Limestone',chalk,origin,[[27.91,0],[27.91,5.7],[28.04,5.94],[28.22,5.94],[28.26,0]])
  const dome=Array.from({length:19},(_,j)=>{
    const a=j*.078
    return [28.26+3.89*sin(a),6.04*cos(a)]
  })
  roof(origin,dome,'#262e89',102)
  column('Limestone','#e2d7ff',origin(32.1),1.04,.52,1,24)
  for(let i=0;i<12;i++){
    const a=i*PI/6
    block('Limestone',pearl,polar(origin(32.46),.93,a),[.44,.37,.31],[0,a,0])
    if(i%2===0)column('Limestone',chalk,polar(origin(32.96),.61,a),.087,.98,.9,8)
  }
  column('Azure','#515da6',origin(33.53),.97,.48,.13,12)
  for(let i=0;i<24;i++){
    const a=(i+.5)*tau/24
    column('Limestone',pearl,polar(origin(23.2),5.7,a),.148,9.58,.91,10)
    for(let j=0;j<7;j++){
      const u=j*PI/6
      block('Limestone',chalk,polar(origin(26.27+.96*sin(u)),5.705,a+.131*cos(u)),[.18,.5,.17],[0,a,.98*u])
    }
  }
}

export function gate(){
  // Pier surrounds and stepped intrados share the door axis. The lower
  // arch is a separate narrow band with a small hand-laid vine inlay.
  const point=(u,r,z)=>[53+r*cos(u),20.27+r*sin(u),z]
  for(let k=0;k<47;k++){
    const a=PI*(k+.5)/47
    for(const [r,d,z,col] of [[2.21,.16,9.45,chalk],[2.41,.24,9.42,'#334889'],
      [2.69,.39,9.51,'#3145bd'],[2.97,.14,9.43,pearl],[3.24,.42,9.29,'#9fa9ce']]){
      block(col===chalk?'Limestone':'Azure',tone(col,.93+.065*cos(5*k)),point(a,r,z),
        [d+.006,PI*(r+d/2)/47,.32],[0,0,a])
    }
    if(k>10&&k<36){
      for(const d of [2.48,2.91])block('Limestone',chalk,point(a,d,9.708),[.032,.207,.055],[0,0,a])
    }
  }
  for(const k of [-1,1]){
    const vine=Array.from({length:47},(_,i)=>{
      const t=i/46
      return point(.758+1.62*t,2.698+k*.153*sin(6*PI*t),9.72)
    })
    wire('Limestone',chalk,vine,.017,4)
  }
  for(let i=0;i<10;i++){
    const a=.836+i*.163
    oval('Limestone',chalk,point(a,2.698+.095*cos(i*PI),9.719),[.076,.034,.031],[0,0,a+.48*cos(i*PI)],8)
  }
}

export function archivolt(){
  // Concentric barrel staves and deep stone petals. The open intrados is
  // above the pedestrian spans. The crest is relieved on both faces.
  const cx=54.02,y=22.87,z=8.92
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const x=cx+s*(3.28+.32*j)
      column('Limestone',chalk,[x,20.49,z],.187,5.15,.93,14)
      for(const h of [18.27,22.81,23.04])block('Limestone',pearl,[x,h,z],[.437,.17,.61])
    }
  }
  const at=(a,d,f=0)=>[cx+cos(a)*d,y+sin(a)*d,z+f]
  for(const [d,w,col,dep] of [[2.82,.3,blue,1.1],[3.08,.22,pearl,1.2],[3.48,.66,'#5d5991',1.06],
    [3.88,.22,'#6085ca',1.24],[4.08,.21,pearl,1.28],[4.54,.77,'#beadc1',1.22],[5.03,.26,blue,1.54],
    [5.23,.19,'#484483',1.42]]){
    for(let i=0;i<50;i++){
      const a=(i+.5)*PI/50
      block(col===pearl?'Limestone':'Azure',tone(col,.94+.08*sin(i*7)),at(a,d),[w+.011,(d+w*.36)*PI/50,dep],[0,0,a])
    }
  }
  for(let j=0;j<31;j++){
    const a=PI*(j+.5)/31
    oval('Limestone',j%2?chalk:pearl,at(a,4.53,.618),[.45,.209,.128],[0,0,a+.21*cos(j*PI)],10)
    block('Limestone',chalk,at(a,3.4,.578),[.157,.15,.137],[0,0,a+PI/4])
    oval('Copper','#e9b472',at(a,3.77,.69),[.053,.051,.054],[],6)
  }
  const centre=[cx,y+3.09,z+.79]
  for(const d of [.72,.86]){
    torus(d>.8?'Limestone':'Azure',d>.8?pearl:blue,centre,d,.075,[0,0,0],40)
  }
  for(let j=0;j<12;j++){
    const angle=tau*j/12
    const mark=(u,d)=>[cx+d*cos(angle+u),centre[1]+d*sin(angle+u),z+.923]
    const len=j===3?1.69:j%3===0?1.1:.69
    block('Azure','#2b4897',mark(.11,len*.59),[len,.188,.18],[0,0,angle+.11])
    for(const s of [-1,1])rod('Limestone',pearl,mark(s*.32,.47),mark(.11,len+.1),.058,.27,5)
  }
  oval('Glass','#537fe7',[cx,centre[1],z+1.07],[.29,.29,.164])
}
