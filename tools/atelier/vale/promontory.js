import {T,cast,faces,v,tone,fb,sin,cos,loft,shape} from './form.js'
import {stoneAt} from './outcrop.js'
import {bed} from './basin.js'

// Erosion follows a diagonal fault. Model both sides of the tunnel and
// the underside of the cap. A skewed inner lip keeps the back face visible.
export function seaArch(){
  const edge=[[-15.45,-2.7],[-9.02,-2.7],[-7.67,3.55],[-8.23,4.85],[-8.51,5.53],[-8.69,5.81],
    [-8.91,8.26],[-8.68,9.36],[-7.86,9.72],[-7.15,9.95],[-6.76,9.69],[-6.76,9.83],
    [-6.14,8.32],[-5.92,7.88],[-5.31,6.23],[-4.82,5.47],[-4.55,3.01],[-4.65,-2.7],
    [-.45,-2.7],[-.94,9.75],[-2.93,10.55],[-5.1,10.83],[-7.71,10.68],
    [-10.25,10.57],[-12.18,10.83],[-15.82,10.69],[-17.43,10.3],[-17.1,9.86],
    [-15.49,9.45],[-14.52,8.71],[-14.76,6.53],[-15.34,4.81]]
  const outline=new T.Shape(edge.map(([x,y])=>new T.Vector2(x,y)))
  const g=new T.ExtrudeGeometry(outline,{depth:6.1,steps:4,bevelEnabled:true,
    bevelThickness:.103,bevelSize:.082,bevelSegments:1})
  const {position:p,uv}=g.attributes,tint=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const cut=fb(x*.89+z*.31,y*1.48),strata=sin(y*6.28+.72*x+.85*cut)
    const scar=.126*sin(y*2+x*.81+z*.5)+.21*cut
    p.setXYZ(i,x+scar+.064*(z-4),y+.094*cut,z+.23*sin(x*2.1+y*.73)+.46*cut)
    uv.setXY(i,uv.getX(i)*.39,uv.getY(i)*.39)
    const rock=y>10.36?'#d8b796':y>9.55?'#ad8873':'#645663'
    tint.push(...tone(rock,.81+.27*cut+.092*strata))
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.computeVertexNormals()
  cast(g,'Rock','#ffffff',[0,0,-29.85])
  // The two footings break on different bedding planes.
  for(const [x,y,z,w,h,d,j] of [
    [-12.12,8.69,-23.68,2.82,2.19,.77,3],[-11.33,6.37,-23.56,2.21,1.78,.71,1],
    [-13.19,7.02,-23.21,1.25,2.64,.96,2],[-11.21,9.91,-23.54,2.57,.55,.8,4],
    [-3.14,7.46,-23.41,1.75,3.45,.78,4],[-3.12,9.66,-23.42,2.36,1.01,.72,7],
    [-5.75,10.18,-23.64,.91,.52,.42,3],[-8.63,10.27,-23.9,1.33,.53,.68,1]
  ])stoneAt(y>9?'#b49483':'#786771',[x,y,z],[w,h,d],[.13,.05,-.11],3,j)
}


// The grass shelf in front of the chute tapers at the upstream end. Its
// cap overhangs the darker jointed beds. The toe continues below water.
export function westShelf(sculpt){
  const outline=[[-17.38,6.5],[-18.6,7.2],[-19.4,6.93],[-20.97,8.32],[-21.73,8.64],[-23.47,8.16],
    [-23.29,9.02],[-25.83,10.28],[-26.91,9.54],[-28.9,8.9],[-30.39,9.41],[-35.39,8.2],
    [-38.51,7.82],[-40.41,5.8],[-41.39,2.19],[-38.32,-2.12],[-35.84,-3.7],[-33.2,-7.83],
    [-30.69,-10.8],[-28.66,-14.34],[-26.21,-16.43],[-24.61,-16.88],[-24.19,-13.76],
    [-23.89,-11.75],[-23.46,-11.18],[-23.45,-8.42],[-23.58,-6.79],[-24.22,-4.15],
    [-23.86,-2.79],[-22.46,-2.66],[-21.52,-1.95],[-20.31,-.87],[-20.52,.23],[-18.2,1.21],
    [-17.4,3.12],[-18.29,4.09]]
  const n=outline.length,cx=-27,cz=-.2
  function level(x,z){return 10.94-.056*z+.19*fb(.64*x,.59*z)+.23*sin(.78*x+.38*z)}
  function sod(x,z){
    const edge=.62*fb(.61*x,.84*z)+.31*sin(.86*x+z*.57)
    return tone(x< -32?'#566130':x< -26?'#858827':'#b7a927',.83+.36*edge)
  }
  const wall=loft(21,n,(_,a,pole,k,i)=>{
    const [u,w]=outline[i]
    const r=[0,.84,.9,.967,.951,.93,.925,.979,.951,.963,.988,1.004,
      1,.944,.864,.769,.655,.526,.4,.27,.139,0][k]
    const seam=k>11?0:.067*fb(.43*u+k*.15,w*.61)
    const x=cx+r*(u-cx)+seam,z=cz+r*(w-cz)+.73*seam,h=level(x,z)
    const q=.19*fb(x*.49,z*.49)+.23*sin(i*6.54)
    const y=k<12?[-3,-2,-.06,1.25,2.4,4.53,6.94,7.54,8.42,h-.93,h-.55,h-.17][k]+q:h
    const col=k<11?tone(k===10?'#8e806d':k===8?'#433b4c':'#50516a',.77+.32*sin(a*14)+q):
      k===11?tone('#b8a225',.75+.3*cos(i)):sod(x,z)
    return [x,sculpt(x,y,z),z,col]
  })
  cast(wall,'Rock','#ffffff',[0,0,0])
  for(let j=0;j<n;j++){
    const [x,z]=outline[j],h=level(x,z)
    if(x< -32)continue
    const s=.67+.23*sin(j*2)
    stoneAt(j%3?'#49475c':'#5e5b66',[x,5.72+.72*cos(3*j),z],[s,3.13+.53*sin(1.2*j),s*1.26],[.047,j,.071],3,j)
    if(j%2)stoneAt('#c3af24',[x,h-.23,z],[.69,.31,.58],[.13,j,.17],2,j)
  }
  // Chalk flecks, aligned with the edge of the overhang.
  for(let i=0;i<76;i++){
    const z=-14.7+.292*i,x=-28.53+.98*sin(z*.51)+.63*sin(47.22*i)+.21*z
    const s=.045+.047*(1+.65*sin(4.371*i))
    stoneAt(i%5?'#8f875b':'#f2d3a7',[x,level(x,z)+.013,z],[s*1.91,s*.67,s],[.14,.38,.17],1,i%5)
  }
}

// Windward side of the island. Narrow fins are the last bed not cut
// through by the upper stream. Affine shear gives each fin its own dip.
export function fins(){
  const blade=shape('seafin',()=>loft(7,8,(t,a,pole,k)=>{
    const r=[0,.89,1,.91,.65,.35,.16,0][k]*(1+.15*cos(3*a+t)+.1*sin(7*a))
    const h=[0,.04,.25,.53,.68,.82,.96,1][k]
    return [r*cos(a)+.43*h,h+.044*r*cos(a*3),r*sin(a)-.28*h,
      tone(k===6?'#e4c5b5':'#c49aaf',.78+.19*cos(4*a)+.17*h)]
  }))
  for(const [x,z,height,w] of [[-17.2,-111,7.67,2.15],[-19.1,-111.7,5.58,1.36],
    [-21,-111,3.43,1.39],[-23.45,-110,5.57,1.94],[-14.44,-111.2,3.57,1.47],[-26.43,-109.18,4.09,1.53]]){
    cast(blade,'Rock','#9d7686',[x,5.48,z],[w,height,w*1.52],[0,.19,-.092])
  }
}

// A raised chalk path cut across the plateau. Arclength parameterisation
// keeps the wheel grooves continuous through the switchbacks. Track edges
// dip into the actual triangulated ground rather than floating on bed noise.
const path=new T.CatmullRomCurve3([
  [19,-101],[17.9,-94],[16.54,-88],[16.1,-79],[14.98,-71.59],[16.4,-68],
  [19.99,-62.4],[18.23,-57.32],[20.68,-52.37],[20.57,-47.72],[17.1,-42.45],[17.07,-40.44],[17.58,-35.86],[16.78,-32.12],
  [18.4,-29.6],[22.2,-27.8],[22.76,-24.6],[19.02,-21.9],[15.2,-17.2],
  [17,-12.35],[16.2,-11],[13.4,-8],[10.4,-4.4],[8.2,-3.2],[5.6,-4.42],
  [6.7,-7.6],[3.7,-7.96],[1.4,-7.45],[-1,-9]
].map(([x,z])=>v(x,0,z)))
path.arcLengthDivisions=1600
const length=path.getLength()
const sections=Math.ceil(length/.174)
const transects=Array.from({length:sections+1},(_,j)=>{
  const t=j/sections,p=path.getPointAt(t),d=path.getTangentAt(t),u=t*length
  const w=.46+.046*fb(p.x*.91,p.z*.99)+.057*sin(u*.73)+.103*t
  return {x:p.x,z:p.z,u,dx:d.z,dz:-d.x,w}
})
// Keep grass from taking root in the wheel ruts.
export function worn(x,z){
  if(x< -2||x>24||z> -2||z< -102)return false
  for(const p of transects){
    if(Math.abs(p.z-z)>.86)continue
    if((p.x-x)**2+(p.z-z)**2<(p.w+.07)**2)return true
  }
  return false
}
export function footpath(sample){
  wildflowers(sample)
  const section=[[-1.16,-.085,'#67442d'],[-.94,.046,'#b3865b'],[-.72,.074,'#e3b88a'],
    [-.53,.048,'#bd8152'],[-.28,.077,'#eed1a3'],[.07,.087,'#efdaa1'],[.41,.057,'#cf9360'],
    [.69,.071,'#e6c292'],[.97,.039,'#a67046'],[1.15,-.093,'#624132']]
  const n=section.length
  for(let start=0;start<sections;start+=104){
    const points=[],colors=[],uv=[],ix=[]
    for(let j=start;j<=Math.min(sections,start+104);j++){
      const {x,z,u,dx,dz,w}=transects[j]
      for(let k=0;k<n;k++){
        const [side,offset,c]=section[k]
        const a=x+w*side*dx,b=z+w*side*dz
        const h=sample(a,b)
        const grit=fb(u*3.1,k*.64)
        points.push(a,h+offset+.011*grit,b)
        colors.push(...tone(c,.91+.19*grit+.08*sin(1.55*u+k*.35)))
        uv.push(side*.49,u*.54)
        const id=(j-start)*n+k
        if(j>start&&k)ix.push(id-n-1,id-1,id,id-n-1,id,id-n)
      }
      if(j%5===2&&j!==start){
        const span=w*(.87+.22*sin(3*j))*(j%2?1:-1)
        const a=x+span*dx,b=z+span*dz,s=.076+.034*sin(5.42*j)
        stoneAt(j%3?'#ad7c54':'#efcd9c',[a,sample(a,b)+.063,b],[s,.57*s,1.7*s],[0,j,.07],1,j%4)
      }
    }
    const g=faces(points,colors,ix)
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    cast(g,'Limestone','#ffffff',[0,0,0])
  }
}


// Seed heads and flowers follow the downwind side of the exposed ledge.
// Each rosette shares its geometry and carries a folded, five-petal cup.
export function wildflowers(sample){
  const flower=shape('scarlet',()=>{
    const p=[],c=[],ix=[]
    for(let k=0;k<5;k++){
      const a=k*1.256637
      for(const [r,l,y,col] of [[0,0,.78,'#ae5229'],[.32,-.18,1.05,'#ffd978'],
        [.52,0,1.12,'#ffdd97'],[.32,.18,1.07,'#ffc442'],[.24,0,.91,'#ff9d00']]){
        p.push(r*cos(a)-l*sin(a)+.19,y+.05*sin(a),r*sin(a)+l*cos(a))
        c.push(...tone(col))
      }
      for(let i=0;i<4;i++)ix.push(k*5+4,k*5+(i+1)%4,k*5+i)
    }
    return faces(p,c,ix)
  })
  const stem=shape('wildstem',()=>new T.CylinderGeometry(.017,.028,1,3))
  for(let j=1;j<481;j++){
    const i=j%6,t=j*2.399,r=Math.sqrt(j/481)
    const x=[.8,4.7,7.9,11,27.5,18][i]+3.4*r*cos(t),z=[4,3.46,7.37,5.19,-48,-39][i]+1.79*r*sin(t)+.62*cos(1.1*x)
    if(worn(x,z))continue
    const h=sample(x,z),s=.174+.067*sin(4.68*j)+.026*cos(1.05*x)
    if(h<8)continue
    cast(stem,'Grass','#647421',[x+.095*s,h+.33*s,z],[s,s,s],[0,0,-.19])
    cast(flower,'Petal',i<4?j%3?'#ff6719':'#ffad0b':'#ffdc38',[x,h,z],[s,s,s],[.36*cos(t),0,.34*sin(t)])
  }
}

// Bedding planes dip to the east. Loose slabs tumble off the upper rim.
export function schist(){
  for(const [x,z,y,rx,ry,rz,pitch,yaw] of [
    [15.12,-.03,.72,.66,1.091,.88,.33,.31],[14.08,.69,.52,.68,.84,1.11,.56,.43],
    [15.46,1.61,.34,1.04,.68,1.12,.35,.07],[14.81,2.37,.16,1.23,.38,.67,.43,.34],
    [17.71,-5.31,.29,.5,.46,.59,.38,.46],[16.57,-6.54,.09,.24,.19,.32,.24,.31]
  ]){
    const cy=bed(x,z)+y
    stoneAt('#6b5d6a',[x,cy,z],[rx,ry,rz],[.11,yaw,pitch],4,13)
    stoneAt('#bea088',[x-ry*.26,cy+.77*ry,z+.17],[rx*.94,ry*.26,.78*rz],[.15,yaw,pitch],3,7)
  }
  for(let i=0;i<13;i++){
    const x=21.72+.76*i,z=-27.5-1.32*i+.68*sin(1.66*i),h=bed(x,z)
    if(h<8)continue
    const s=.74+.3*cos(2.93*i)
    stoneAt(i%3?'#cfac8a':'#897479',[x,h+.13,z],[1.68*s,.42*s,.63*s],[.08,.67,.62],3,i)
  }
}
