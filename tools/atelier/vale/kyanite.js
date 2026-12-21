import {T,v,tone,cast,fb,sin,cos,loft,color,ease,flush,scene,faces} from './form.js'
import {stoneAt} from './outcrop.js'
import {bed} from './basin.js'

// Cross-sections in metres, Y up. Each vein has its own root, thickness,
// bend and eroded tip. The four lowest strata curl back under the ridge.
const veins=[
  ['#253351',[-48.91,-0.83,-25.95,0],[-46.1,2.41,-28.2,3.26],[-50.75,4.21,-37.35,3.15],[-59.47,6.23,-44.52,3.2],[-67.86,8.4,-46.68,4.06],[-75.49,12.04,-47.95,4.78],[-84.8,16.96,-53.33,5.53],[-92.52,24.21,-58.87,0]],
  ['#4c5471',[-51.44,-3.06,-41.83,0],[-55.29,3.19,-47.3,2.59],[-63.49,9.25,-49.75,3.33],[-68.86,15.36,-51.2,2.79],[-75.41,20.19,-55.57,3.31],[-81.78,27.11,-60.09,0]],
  ['#414e69',[-49.96,-1.61,-39.93,0],[-50.45,4.66,-39.39,2.3],[-58.22,8.56,-40.68,2.45],[-63.39,13.84,-41.07,2.97],[-67.29,17.59,-42.34,1.95],[-73.11,19.7,-46.51,0]],
  ['#455574',[-51.72,-2.81,-42.85,0],[-51.15,4.48,-41.38,1.69],[-56.04,10.74,-37.83,1.51],[-58.68,15.14,-38.15,1.51],[-61.33,18.68,-39.42,1.14],[-64.02,20.62,-40.56,0]],
  ['#3f5870',[-47.83,-1.12,-30.95,0],[-49.89,3.78,-33.31,1.7],[-54.75,6.97,-34.55,1.35],[-61.74,8.94,-34.71,1.89],[-66.18,11.07,-36.91,1.94],[-68.88,13.63,-38.07,1.04],[-71.03,14.32,-39.11,0]],
  ['#3c546c',[-52.19,-3.1,-37.82,0],[-49.57,3.32,-36.28,1.12],[-50.62,7.78,-33.6,1.1],[-53.92,10.63,-32.81,0.84],[-55.61,12.08,-32.92,0]],
  ['#445d74',[-53.22,-4.29,-44.75,0],[-51.33,2.37,-44.24,1.47],[-50.96,7.72,-39.62,0.9],[-53.65,11.42,-39.89,0.9],[-56.49,12.53,-41.97,0]],
  ['#354b64',[-52.32,-2.14,-40.9,0],[-49.33,2.66,-41.25,1.3],[-48.78,6.32,-39.51,0.9],[-50.16,10.19,-38.79,0]],
  ['#637088',[-54.33,-4.3,-46.75,0],[-53.6,0.98,-52.16,1.28],[-53.14,4.74,-53.43,1],[-54.29,8.59,-53.72,1.29],[-56.15,11.58,-52.93,0]],
  ['#2d4c72',[-48.78,-1.35,-38.95,0],[-51.94,2.47,-38.23,2.41],[-59.18,3.74,-42.33,0.92],[-64.13,3.57,-44.32,0.8],[-67.87,2.95,-45.28,0]],
  ['#253c62',[-47.64,-0.36,-30,0],[-51.03,3.05,-32.25,1.21],[-56.7,5.1,-32.4,1.45],[-63.71,4.77,-34.39,1.23],[-67.9,1.84,-33.17,1.58],[-73.53,0.73,-34.09,0]],
  ['#424973',[-49.34,-1.28,-32.05,0],[-52.39,4.37,-30.35,1.07],[-57.4,4.37,-31.35,1.2],[-61.2,3.44,-29.27,1.29],[-67.07,-0.43,-28.99,0]],
  ['#122948',[-44.8,-0.49,-25.98,0],[-49.14,2.13,-26.17,2.17],[-53.83,4.18,-26.32,1.26],[-58.51,3.16,-26.25,1.37],[-62.05,1.27,-25.1,1.59],[-65.9,-0.54,-24.97,0]],
  ['#152749',[-45.32,-2.26,-23.84,0],[-50.95,-0.65,-24.96,3.06],[-55.3,1.79,-24.14,2.89],[-59.9,1.48,-23.93,3.43],[-63.38,-4.5,-23.68,0]],
  ['#142346',[-50.18,-5.1,-18.94,0],[-50.8,-.35,-19.4,3.71],[-54.66,.79,-15.1,3.08],[-58.1,.68,-17.78,2.55],[-62.1,-4.46,-21,0]],
  ['#293f59',[-66.52,-2.75,-108.03,0],[-63.71,8.96,-104.88,2.76],[-66.49,14.36,-106.28,1.98],[-74.16,18.78,-111.62,2.44],[-86.02,24.8,-114.06,0]],
  ['#283552',[-65.51,-4.91,-118.9,0],[-68.72,6.95,-109.75,3.23],[-78.83,13.92,-111.26,2.64],[-86.51,15.97,-116.42,1.88],[-95.39,20.23,-118.74,0]],
  ['#273953',[-65.94,-4.28,-118.95,0],[-74.07,7.51,-118.81,2.96],[-84.83,12.94,-115.2,1.66],[-97.08,16.24,-118.45,2.11],[-106.33,22.15,-122.89,0]],
  ['#273e5e',[-61.57,-3.35,-107.99,0],[-61.93,5.88,-108.66,2.61],[-60.41,11.18,-112.06,1.63],[-64.87,16.2,-113.43,2.05],[-78.91,25.21,-121.11,0]],
  ['#304763',[-58.83,-4.2,-98.9,0],[-57.21,7.58,-98.76,1.71],[-53.44,12.6,-100.13,1.15],[-61.08,17.25,-107.49,1.39],[-67.15,21.72,-109.83,0]],
  ['#22334d',[-53.8,-2.18,-73.23,0],[-47.67,8.74,-75.71,1.66],[-47.41,10.52,-78.92,1.19],[-49.99,12.44,-77.06,1],[-52.17,14.11,-77.18,0]],
  ['#1f334b',[-54.31,-0.94,-84.1,0],[-51.25,6.39,-83.64,1.75],[-51.68,8.66,-83.8,1.05],[-54.13,10.92,-83.97,0]],
  ['#344560',[-60.9,-2.21,-105.06,0],[-55.69,6.99,-109.84,2.22],[-59.81,10.32,-115.25,2.51],[-64.92,16.15,-117.47,1.45],[-71.47,21.52,-118.91,0]],
  ['#2f4159',[-58.53,-2.3,-98.04,0],[-56.33,6.8,-101.71,1.94],[-56.27,10.58,-100.99,1.73],[-58.08,13.18,-100.18,1.92],[-64.13,15.96,-101.38,0]]
]

export function kyanite(){
  strata()
  for(const [i,[base,...stations]] of veins.entries()){
    const spine=new T.CatmullRomCurve3(stations.map(([x,y,z])=>v(x,y,z)))
    const rows=(stations.length-1)*(i<15?5:4)
    const g=loft(rows,17,(t,a,pole)=>{
      const u=t*(stations.length-1),k=Math.min(Math.floor(u),stations.length-2),f=u-k
      const p=spine.getPoint(t),d=spine.getTangent(t)
      const n=v().crossVectors(v(-.45,-.18,-1),d).normalize()
      const b=n.clone().cross(d)
      const r=stations[k][3],s=stations[k+1][3]
      const radius=r+(s-r)*(k===0?f**.79:!s?1-(1-f)**.71:f)
      const turn=a+.29*t+.135*sin(i+4*t)
      const fold=.041*cos(5*turn+i)+.052*sin(3*turn+.21*i)+.033*cos(8*turn-.67*i)
      const grain=fb(8.6*cos(a)+i+.65*t,7.3*sin(a)+1.7*t)
      const w=radius*(1+fold+.043*grain)*(i===2||i===3?.84:1)
      p.addScaledVector(n,w*cos(a)).addScaledVector(b,.65*w*sin(a))
      const cap=ease((t-.63)/.39),up=Math.max(0,n.y*cos(a)+b.y*sin(a))
      const vein=cos(6*turn-1.17*i)**12
      const col=color(base).lerp(color('#3ab7d1'),.58*ease((.41-t)/.22)*(i<12?1:.14))
      col.lerp(color(i===8?'#fffaf8':'#c6d5ec'),cap*(.035+.16*vein+.32*up**3))
      return [...p,tone(col,.84+.126*grain+.83*fold+.26*vein)]
    })
    // A continuous longitudinal coordinate, folded at the neutral axis.
    // Its two sides meet without a jump, including the UV wrap and poles.
    const uv=g.attributes.uv
    for(let j=0;j<uv.count;j++){
      const a=2*Math.PI*uv.getX(j),t=uv.getY(j)
      uv.setXY(j,64+t,.5+.49*cos(a)*sin(Math.PI*t)**.57)
    }
    cast(g,'Rock',i<15?'#c6ccd8':'#96a7ba',[0,0,0])
  }
}

// Give the crest its real plan shape and cut the overlapping river plain
// back under it. These coordinates bound only the western headland.
const bank=[[-29,-33.2],[-26.5,-36.31],[-19.2,-36.8],[-14.2,-37.18],[-11.2,-36.67],
  [-9.44,-37.64],[-4.27,-38.14],[-1.35,-38.91],[1.1,-37.29],[6.8,-37.83],
  [10.36,-37.44],[12.4,-35.62],[15.3,-35.11],[19.43,-34.71],[26.7,-34.88]]
const at=z=>{
  let j=0
  while(j<bank.length-2&&z>bank[j+1][0])j++
  const [a,x]=bank[j],[b,y]=bank[j+1]
  return x+(y-x)*(z-a)/(b-a)
}
const cover=(x,z)=>ease((-x-26)/4)*ease((x+54)/6)*ease((z+34)/5)*ease((37-z)/11)
const high=(x,z)=>10.36+.19*sin(.32*x+.68*z)+.2*fb(.51*x,.69*z)+.125*cos(.8*x-.27*z)
export function erode(x,y,z){
  return y+cover(x,z)*(Math.min(y,8.21-12*ease((at(z)+3-x)/3.32))-y)
}

// Move the embedded scree down with the bed. The keyed shelf cap is a
// separate outcrop, so add its stones only once the old plain is recessed.
export function retreat(){
  flush()
  const m=new T.Matrix4()
  for(const o of scene.children){
    if(!o.isInstancedMesh||!['Grass','Rock','Leaves','Bark'].includes(o.material.name))continue
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m)
      const x=m.elements[12],z=m.elements[14]
      if(x>=-26||x<=-54||z<=-34||z>=37)continue
      const y=bed(x,z)
      const floor=erode(x,y,z)
      // A few pieces of shingle were seeded beside the parent crag. The
      // crag moved but its chips sampled a different original bed. Ground
      // their centres independently if the cut now reaches open water.
      const exposed=x<at(z)-1.1&&floor<0
      m.elements[13]=Math.min(m.elements[13]+floor-y,exposed?floor:Infinity)
      o.setMatrixAt(i,m)
    }
  }
  const side=30
  const turf=loft(69,side,(t,a,pole,k,i)=>{
    const z=-29+56*t
    const left=at(z)+.14*fb(z*.7,4)
    const right=-24.82+3.53*ease((z-7)/9)-3.56*ease((-z-13)/11)
    const wall=[[.51,-2],[.96,-1.7],[.918,2.68],[.975,7.14],[.94,8.35],[1,9.94]]
    const edge=i<6||i>24
    const [u,y]=pole?[.53,-2]:edge?(i<6?wall[i]:[1-wall[side-i][0],wall[side-i][1]]):[1-(i-5)/20,0]
    const x=right+(left-right)*u+(edge?.34*fb(.6*i,.56*z):0)
    const h=pole?-2:edge?y+.24*fb(.4*x,z):high(x,z)
    const patch=fb(x*.39,z*.46),grain=.69*fb(.83*x,.27*z)+.31*fb(.92*x,.57*z)
    const c=(!pole&&i>=5&&i<=25)?color('#404530').lerp(color('#9a993d'),.44+.47*patch+.3*grain)
      .lerp(color('#d6b52f'),ease((x+32)/5)*.61):color('#494455').multiplyScalar(.61+.34*cos(3.69*z+i))
    return [x,h,z,tone(c,.79+.36*grain)]
  })
  const shelf=cutLane(turf),uv=shelf.attributes.uv
  const pigment=shelf.attributes.color
  for(let j=0;j<uv.count;j++){
    uv.setX(j,uv.getX(j)+72)
    const x=shelf.attributes.position.getX(j),z=shelf.attributes.position.getZ(j)
    const shade=ease((x+32+.47*fb(x,z))/5)
    const c=color('#69786e').lerp(color('#e9d641'),shade)
    pigment.setXYZ(j,c.r*pigment.getX(j),c.g*pigment.getY(j),c.b*pigment.getZ(j))
  }
  cast(shelf,'Rock','#ffffff',[0,0,0])
  scree()
}

// A folded valley floor continues behind the last tall blade. The tilted
// seam is exposed between the grassy beds, then runs out under the stream.
function strata(){
  const hillside=loft(46,35,(t,a,pole,k,j)=>{
    const x=-105+54*t
    const fold=.87*sin(.29*x)+.54*sin(.62*x)+1.56*fb(.11*x,2)
    const far=-117+.31*(x+76)-fold
    const near=-67+.28*(x+76)-fold*.34
    const u=Math.max(0,Math.min(1,(j-3)/28)),z=pole?(near+far)*.5:j===0?(near+far)*.5:near+(far-near)*u
    const rock=fb(.22*x,.68*z),patch=fb(.13*x,.11*z)
    const top=-.82+u*16.8+.094*(x+77)+1.31*patch+.39*rock+fold*.32
    const recess=Math.abs(z+102+.35*(x+75)+3.8*sin(.38*x)+rock)
    const seam=Math.max(ease(1.8-recess),ease(1.41-Math.abs(recess-11.6)))
    const rim=ease((x+75+.051*(z+91)+3.4*patch+rock)/23)
    const h=(top-.61*seam+.41*fb(.03*x,.73*z))*(1-.97*rim)-1.26*rim
    const y=pole||j===0?-5.8:j===1?-5.1:j===2?-3.5:j===32?h-.86:j===33?Math.min(h-1.12,1.78):j===34?-4.6:h
    const turf=color('#303753').lerp(color('#7d8727'),.67+.51*patch+.12*rock)
    turf.lerp(color('#8a8188'),.69*seam+.24*ease((-rock+.34)))
    return [x,y,z,tone(turf,.68+.19*patch+.3*rock)]
  })
  const uv=hillside.attributes.uv
  for(let j=0;j<uv.count;j++)uv.setX(j,uv.getX(j)+72)
  cast(hillside,'Rock','#636e5a',[0,0,0])
}

// A strip laid on top would float at switchbacks when one LOD changes.
// Cut the worn groove into the sod, sharing the very same vertices. Only
// bisect long edges near the centre line. Each neighbour shares the split.
const tracks=[
  [[-33,24,.86],[-32.5,19,.72],[-31.97,16.8,.55],[-31.11,14.32,.41],
   [-30.32,10.51,.29],[-29.06,9.23,.25],[-27.31,9.12,.17],[-27.89,6.94,.18],
   [-29.16,4.95,.19],[-31.38,2.68,.17],[-33.66,.95,.21],[-35.21,-.32,.14],
   [-35.47,-2.14,.14],[-34.03,-2.9,.11],[-32.25,-2.42,.21],[-29.7,-.41,.2],[-26.72,-2.21,.05]],
  [[-29.06,9.23,.17],[-28.18,11.47,.18],[-26.93,13.43,.24],[-25.44,15.47,.29],
   [-23.66,17.52,.48],[-22.75,20,.39],[-22.94,23.15,.13]]
]
function cutLane(mesh){
  const guides=tracks.map(path=>new T.CatmullRomCurve3(path.map(p=>v(...p))).getSpacedPoints(path.length*13))
  function gap(x,z){
    let d=10
    for(const path of guides)for(const q of path){
      if(Math.abs(z-q.y)>d+1)continue
      d=Math.min(d,Math.hypot(q.x-x,q.y-z)-q.z)
    }
    return d
  }
  const p=Array.from(mesh.attributes.position.array),colors=Array.from(mesh.attributes.color.array)
  const uv=Array.from(mesh.attributes.uv.array)
  const seams=new Map(),tri=[]
  function split(i,j){
    if(p[3*i+1]<9.54||p[3*j+1]<9.54)return -1
    const id=Math.min(i,j)*100000+Math.max(i,j)
    if(seams.has(id))return seams.get(id)
    const x=(p[3*i]+p[3*j])/2,z=(p[3*i+2]+p[3*j+2])/2
    const span=Math.hypot(x-p[3*i],z-p[3*i+2])
    if(span<.104||z<-5||gap(x,z)>span+.1){seams.set(id,-1);return -1}
    const k=p.length/3
    p.push(x,high(x,z),z)
    for(let a=0;a<3;a++)colors.push((colors[3*i+a]+colors[3*j+a])*.5)
    uv.push((uv[2*i]+uv[2*j])*.5,(uv[2*i+1]+uv[2*j+1])*.5)
    seams.set(id,k)
    return k
  }
  function refine(i,j,k){
    const a=split(i,j),b=split(j,k),c=split(k,i)
    if(a>=0&&b>=0&&c>=0){
      refine(i,a,c);refine(a,j,b);refine(b,k,c);refine(a,b,c)
    }else if(a>=0&&b>=0){
      refine(a,j,b);refine(i,a,b);refine(i,b,k)
    }else if(b>=0&&c>=0){
      refine(b,k,c);refine(j,b,c);refine(j,c,i)
    }else if(c>=0&&a>=0){
      refine(c,i,a);refine(k,c,a);refine(k,a,j)
    }else if(a>=0){
      refine(i,a,k);refine(a,j,k)
    }else if(b>=0){
      refine(j,b,i);refine(b,k,i)
    }else if(c>=0){
      refine(k,c,j);refine(c,i,j)
    }else tri.push(i,j,k)
  }
  const src=mesh.index.array
  for(let i=0;i<src.length;i+=3)refine(src[i],src[i+1],src[i+2])
  for(let k=0;k<p.length;k+=3){
    if(p[k+1]<9.54||p[k+2]<-5)continue
    const x=p[k],z=p[k+2],grain=fb(x*4,z*6)
    const w=ease((.083+.075*grain-gap(x,z))/.184)
    if(!w)continue
    p[k+1]-=w*(.052+.018*grain)
    const ink=color('#9a9ca4').lerp(color('#fae0aa'),ease((x+30)/6))
    ink.multiplyScalar(.92+.24*grain+.11*sin(18*z+x))
    const rgb=ink.toArray()
    for(let a=0;a<3;a++)colors[k+a]+=(rgb[a]-colors[k+a])*w
  }
  const g=faces(p,colors,tri)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return g
}

// Weathering breaks the low seams into overlapping flakes and two heaps.
function scree(){
  for(const [x,z,w,h,d,seed] of [[-33.38,3.46,1.03,.69,1.25,7],[-32.49,3.17,.74,.5,.89,1],
    [-31.34,8.69,.86,.56,.94,3],[-34.32,.36,.84,.42,.54,2],[-35.98,-9.52,.65,.43,.59,4]]){
    for(let k=0;k<12;k++){
      const angle=2.399*k+seed,scale=k===0?1:.62/(1+.24*k)
      const a=x+w*cos(angle)*Math.sqrt(k)*.49,b=z+d*sin(angle)*Math.sqrt(k)*.46
      const y=high(a,b)+scale*h*.32
      stoneAt('#53525a',[a,y,b],[w*scale,.71*h*scale,d*scale],[.11,angle,.21],2,(k+seed)%8)
      if(k<4)stoneAt('#a49a8b',[a,y+h*.44*scale,b],[w*scale*.87,h*scale*.31,d*scale*.93],[-.17,angle,.19],1,(k+seed)%5)
    }
  }
}
