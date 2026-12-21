import {T,cast,faces,tone,fb,sin,cos,loft} from './form.js'

// Travertine plan estimated from the study. Heights over sea level, then
// sections [z, left x, right x] through the mineral walls. The middle tier
// splits into two races. Ponds are carved into closed stacks of bedrock.
export const basins=[
  [6.79,[-21.26,44.34,44.69],[-20.78,43.81,45.07],[-20.53,43.83,45.77],
    [-20.05,44.24,45.89],[-19.42,43.82,45.92],[-18.99,42.64,46.34],
    [-18.43,42.05,46.08],[-17.48,41.92,45.76],[-16.92,42.33,45.31]],
  [6.54,[-17,41.47,43.35],[-16.38,40.45,42.92],[-15.54,40.11,42.58],
    [-14.76,39.97,42.16],[-13.92,39.87,41.82],[-12.96,39.99,41.36]],
  [6.39,[-17,43.29,45.01],[-16.77,43.08,45.04],[-16.48,42.91,44.48],[-14.92,42.2,43.28],
    [-14.07,41.84,42.97],[-13.32,41.36,42.83],[-12.57,40.86,42.57],
    [-11.51,40.11,42.17],[-10.45,39.82,41.53],[-9.7,39.53,41.13],
    [-8.73,39.12,40.91],[-7.55,39.21,41.36],[-6.49,40.18,41.34]],
  [6.24,[-16.54,44.55,45.82],[-15.03,43.36,45.16],[-14.12,43.01,44.83],
    [-12.43,42.58,44.05],[-10.82,41.78,43.82],[-9.28,41.11,43.42],
    [-8,41.32,43.09],[-6.48,41.37,42.8]],
  [5.77,[-9.31,38.07,39.67],[-8.57,37.33,39.84],[-7.78,37.39,40.09],
    [-6.91,37.79,40.11],[-6.42,38.53,42.7],[-5.76,37.44,42.86],
    [-4.81,37.08,42.21],[-4,37.36,41.36],[-3.11,38.02,40.92]],
  [4.91,[-8.07,36.16,37.61],[-7.32,35.16,37.72],[-6.21,34.45,38.81],
    [-5.24,34.17,38.63],[-4.23,34.18,38.12],[-3.39,34.2,38.71],
    [-1.76,34.73,39.02],[-.63,35.36,38.72]],
  [4.51,[-5.61,38.61,40.46],[-3.78,37.51,40.96],[-2.46,36.88,41.4],
    [-1.25,36.93,41.2],[.07,37.47,40.51],[.72,37.82,39.25]]
]

function outline(rows){
  // Walk left bank upstream and right bank downstream. This gives
  // counterclockwise winding in x,z and a negative Y cap normal.
  const trace=rows.map(([z,x])=>[x,z]).reverse().concat(rows.map(([z,,x])=>[x,z]))
  const path=new T.CatmullRomCurve3(trace.map(([x,z])=>new T.Vector3(x,0,z)),true,'catmullrom',.33)
  const ring=path.getSpacedPoints(Math.ceil(path.getLength()/.153))
  ring.pop()
  return ring.map(({x,z})=>[x,z])
}

// Each weir discharges into a lower pool or the sea. Intersect the
// section through the actual lip to find the release point. Units m, s.
export const weirs=[
  [0,1,42.69,-16.9,-.18,1,.52,1.36],
  [0,2,44.01,-16.9,-.32,1,.4,1.56],
  [1,2,42.29,-15.13,1,.5,.31,1.55],
  [2,3,42.23,-11.96,1,.44,.42,1.29],
  [2,4,40.64,-6.48,.1,1,.62,1.69],
  [3,4,41.96,-6.47,-.21,1,.36,1.81],
  [4,5,37.77,-7.1,-1,.04,.34,1.54],
  [5,6,38.8,-2.64,1,.04,.39,1.61],
  [6,-1,37.59,.01,-.85,.71,.49,1.51]
]
export function discharge(){
  const rings=basins.map(([, ...rows])=>outline(rows))
  const jets=weirs.map(([from,to,x,z,u,w,width,speed])=>{
    const norm=Math.hypot(u,w),dx=u/norm,dz=w/norm
    const h=basins[from][0],level=to<0?0:basins[to][0]
    const start=(a,b)=>{
      const path=rings[from]
      let distance=Infinity
      for(let i=0;i<path.length;i++){
        const [p,q]=path[i],[r,s]=path[(i+1)%path.length]
        const det=dx*(s-q)-dz*(r-p)
        if(Math.abs(det)<1e-8)continue
        const t=((p-a)*(s-q)-(q-b)*(r-p))/det
        const k=(dz*(p-a)-dx*(q-b))/det
        if(k>=0&&k<=1&&Math.abs(t)<Math.abs(distance))distance=t
      }
      if(!Number.isFinite(distance))throw Error('Water missed the outlet')
      return [a+distance*dx,b+distance*dz]
    }
    const [px,pz]=start(x,z)
    const g=9.81,flight=Math.sqrt(2*(h+.028-level)/g)
    const path=(l,time)=>{
      const [cx,cz]=start(px+l*dz,pz-l*dx)
      const d=speed*time
      return [cx+d*dx,h+.028-.5*g*time*time,cz+d*dz]
    }
    return {from,to,px,pz,dx,dz,width,h,level,speed,flight,path}
  })
  return {rings,jets}
}

function cascade({path,dx,dz,width,speed,flight}){
  const n=Math.ceil(width/.079)
  for(let j=0;j<n;j++){
    const side=width*((j+.5)/n-.5)
    const [x0,y0,z0]=path(side,0)
    // Sink the upstream tip into the source. Even a long free fall
    // now has two rings in the headwater before the ballistic arc.
    const last=Math.max(0,flight+.043/speed)
    const thread=loft(12,6,(t,a,pole,index)=>{
      const time=index<=10?last*(10-index)/10:(10-index)*.091/speed
      const dist=speed*time
      const dip=index===12 ? .107 : index===11 ? .049:0
      const h=y0-4.905*Math.max(0,time)**2-dip
      const v=speed/Math.hypot(speed,9.81*Math.max(0,time))
      const u=pole?0:.64*width/n*cos(a)
      const thick=pole?0:(.044+.011*cos(j*3.7+t*9))*sin(a)
      const along=dist+thick*v*Math.sqrt(1-v*v)
      const tint=tone(j%3?'#77bfcf':'#ddffff',.79+.22*cos(7*t+2*j)+.15*sin(a*2+4*t))
      return [x0+u*dz+along*dx,h+thick*v*v,z0-u*dx+along*dz,tint]
    })
    const uv=thread.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setX(i,88+uv.getX(i))
    cast(thread,'Glacier','#aac5cc',[0,0,0])
  }
}

// Pressure ridge and disconnected foam crescents around the actual
// intersection of the free-falling thread bundle with the next basin.
// The rolled sides dip into the surface. Trim arcs at the inner rim.
function eddies({width,dx,dz,to,flight,path},rings){
  if(to<0)return
  const ring=rings[to]
  const inside=(x,z)=>{
    let interior=false
    for(let i=0;i<ring.length;i++){
      const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length]
      if((z>b)!==(z>d)&&x<a+(c-a)*(z-b)/(d-b))interior=!interior
    }
    return interior
  }
  const [cx,h,cz]=path(0,flight),p=[],cs=[],ix=[]
  for(let row=0;row<3;row++){
    const travel=.065+row*.092,spread=width*.49+row*.056
    let prior=-1
    for(let k=0;k<=24;k++){
      const a=1.76*(k/12-1)+.2*sin(row*9)
      const run=travel*cos(a)+.006*cos(k*4.1+row)
      const side=spread*sin(a)
      const x=cx+run*dx+side*dz,z=cz+run*dz-side*dx
      const wide=.021/(row+1)+.005*cos(4.6*k)
      if(!inside(x+dx*.091,z+dz*.091)||!inside(x-dx*.091,z-dz*.091)||
        !inside(x+dz*.091,z-dx*.091)||!inside(x-dz*.091,z+dx*.091)||
        (row&&sin(a*5+row*3.9)>.76)){prior=-1;continue}
      const base=p.length/3
      for(const u of [-1,0,1]){
        const d=u*wide
        p.push(x+d*(cos(a)*dx+sin(a)*dz),h+(u?-.024:.012+.024/(1+row)+.007*cos(4.1*k)),
          z+d*(cos(a)*dz-sin(a)*dx))
        cs.push(...tone(u?'#83b9c0':'#deffff',.84+.11*cos(k*7.4)))
      }
      if(prior>=0)for(let j=0;j<2;j++){
        const a=prior+j,b=base+j
        ix.push(a,a+1,b,a+1,b+1,b)
      }
      prior=base
    }
  }
  if(ix.length)cast(faces(p,cs,ix),'Foam','#edffff',[0,0,0])
}

// Mesh-local atlas strips. Retain continuous world scale along the faces
// of the wet wall and across the water, even when the LOD changes.
function unwrap(g,band){
  const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  for(let i=0;i<p.count;i++){
    uv.setXY(i,band+(p.getX(i)-28)/32,band===80?p.getZ(i)/32:p.getY(i)/24)
  }
  g.setAttribute('uv',uv)
  return g
}

function rim(h,ring,id,jets){
  const cut=(x,z)=>{
    let notch=0
    for(const {from,to,px,pz,width} of jets){
      if(id!==from&&id!==to)continue
      const gap=Math.hypot(x-px,z-pz)
      notch=Math.max(notch,Math.max(0,Math.min(1,(width*.59+.27-gap)/.162)))
    }
    return notch
  }

  const n=ring.length,pts=[],colors=[],tri=[]
  const layer=(k,fn)=>{
    const cap=[]
    for(let j=0;j<n;j++){
      const [x,z]=ring[j],[u,v]=ring[(j+n-1)%n],[a,b]=ring[(j+1)%n]
      const len=Math.hypot(a-u,b-v)
      const f=fb(3.9*x,4.3*z),streak=.38*sin(j*1.7)+.21*cos(j*.73)+.62*f
      const [r,y,col]=fn(x,z,streak,f)
      const px=x+r*(b-v)/len,pz=z-r*(a-u)/len
      const inset=k>=4&&k<=8?cut(x,z)*[.102,.164,.19,.183,.143][k-4]:0
      pts.push(px,y-inset,pz)
      cap.push(new T.Vector2(px,pz))
      colors.push(...tone(col,1+.23*streak+.061*sin(k*.75+f*5)))
      if(k>0){
        const i=k*n+j,m=k*n+(j+1)%n
        tri.push(i-n,i,m,m,m-n,i-n)
      }
    }
    return cap
  }
  const fill=(k,cap,up)=>{
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(cap,[])){
      tri.push(k*n+a,k*n+(up?c:b),k*n+(up?b:c))
    }
  }
  // The thin bright lip rolls back into a darker submerged inner wall.
  const base=layer(0,()=>[0,-2.15,'#343c58'])
  fill(0,base,false)
  layer(1,(x,z,g)=>[.016*g,-.37,'#3f4159'])
  layer(2,(x,z,g,f)=>[.031*g,h*.52+.21*f,'#724854'])
  layer(3,(x,z,g,f)=>[.037*g,h-.49+.08*f,'#b27960'])
  layer(4,(x,z,g,f)=>[.028+.031*g,h-.129+.046*f,'#d69571'])
  layer(5,(x,z,g,f)=>[.052+.012*g,h+.009+.032*f,'#f5c7a3'])
  layer(6,(x,z,g,f)=>[.019+.012*g,h+.102+.054*f,'#ffe4c3'])
  layer(7,(x,z,g,f)=>[-.051+.012*g,h+.086+.055*f,'#ffe9d3'])
  layer(8,(x,z,g,f)=>[-.071+.009*g,h-.052+.028*f,'#d39372'])
  const bottom=layer(9,()=>[-.062,h-.31,'#665163'])
  fill(9,bottom,true)
  cast(unwrap(faces(pts,colors,tri),84),'Rock','#e7ccd0',[0,0,0])

  // A separate sealed lens meets the inner wall below its rim.
  pts.length=colors.length=tri.length=0
  const deep=layer(0,()=>[-.047,h-.37,'#215d71'])
  fill(0,deep,false)
  const water=layer(1,(x,z,g,f)=>[-.042,h+.008*f+.005*g,
    tone(id>3?'#5f97ac':'#47a8ba',.94+.21*f+.11*g)])
  fill(1,water,true)
  const g=faces(pts,colors,tri)
  // Cap faces on the same water plane share a continuous vertical normal.
  for(let j=n;j<2*n;j++)g.attributes.normal.setXYZ(j,0,1,0)
  cast(unwrap(g,80),'Glacier',id>3?'#7896aa':'#5399ae',[0,0,0])
}

// Fractured waterfront and level house pads. The narrow undercut gives
// a dark cleavage plane below the pale paving. No radial scatter of rocks.
export function dais(x,z,height,rx,rz,seed,compact=false){
  const g=loft(12,compact?16:26,(t,a,pole,i)=>{
    const ca=cos(a),sa=sin(a)
    const pow=x=>Math.sign(x)*Math.abs(x)**.71
    const f=fb(4.14*ca+seed,4.7*sa+.58*t)
    const r=[0,.91,.88,.896,.97,.91,.962,.887,1,.998,.963,.78,0][i]
    const fracture=.72*sin(8*a+1.31*seed)+.46*cos(11*a+.47*seed)+.25*cos(15*a-2*t)
    const split=cos(6*a+seed*.58+.27*t)**14
    const v=r*(1+(.067*fracture+.096*f-.137*split)*(compact ? .48 : 1))
    // The eastern pad crosses two ledges of unequal height.
    const base=compact?Math.min(14.42,height-4.35):-2.17
    const y=[base,base+.26,base+(height-base)*.31,base+(height-base)*.57,
      height-1.57,height-1.29,height-.89,height-.58,height-.49,height-.167,height-.061,height-.043,height][i]
    const shade=i>=9?'#f2cd97':i===8?'#a6694a':i===7?'#332338':'#68484d'
    const ledge=i<8 ? .32 : i<10 ? .105 : .036
    const shift=r*((compact ? .028 : .095)*sin(seed+t*2)+.041*cos(3*a))
    const undercut=!compact&&z<1?Math.min(1,Math.max(0,(12.7-y)/4.85)):0
    const overhang=undercut*(z< -3 ? .96 : .54)
    return [x+overhang+rx*(v*pow(ca)+shift),y+r*ledge*(f+.36*fracture),z+rz*(v*pow(sa)+.047*sin(a+3*t)),
      tone(shade,(.67+.28*t+.162*fracture+.197*f-.28*split)*(i===10?1.13:1))]
  })
  cast(unwrap(g,84),'Rock','#cabfc9',[0,0,0])
}

// The fractured pier steps down into the inlet. Varying bedding heights
// and a sloping toe let the sea enter beneath the two outer ledges.
export function headrace(){
  const steps=[
    // x, z, crown, half width, half depth, horizontal toe offset
    [65.9,-96.9,8.25,2.11,2.63,.61],
    [67.74,-94.67,8.57,2.25,3.34,-.25],
    [64.61,-92.74,8.81,2.44,3.32,.42],
    [65.26,-88.25,8.56,2.2,3.51,.86],
    [69.19,-87.81,8.71,3.45,4.77,.27],
    [72.33,-92.67,8.43,3.12,4.06,.41],
    [76.25,-91.03,8.68,2.82,4.98,-.14],
    [73.34,-85.66,8.41,3.27,3.77,-.5],
    [70.13,-81.56,8.46,3.74,3.64,-.68],
    [65.49,-82.48,8.26,2.49,2.97,1.06],
    [64.43,-78.77,7.14,1.53,2.08,.94],
    [63.85,-76.56,6.62,1.24,2.11,.85],
    [66.58,-76.78,7.84,2.49,3.31,.63],
    [69.07,-76.46,8.02,2.08,3.66,-.38],
    [66.87,-73.81,8.36,1.97,1.75,.27],
    [66.91,-73.38,5.87,1.74,1.61,.14]
  ]
  for(const [j,[x,z,h,w,d,dx]] of steps.entries()){
    // The wave-cut notch is deepest under the back cantilever.
    const cut=[5.59,4.13,5.89,3.71,.97,0,0,0,0,1.59,1.49,1.19,0,0,0,0][j]
    const block=loft(14,18,(t,a,pole,i)=>{
      // Shear parallel to the valley faults. Sharp, off-centre steps
      // catch raking sunlight without subdividing the long open faces.
      const r=[0,.66,.71,.69,.77,.85,.79,.87,.954,.89,.96,1,.984,.772,0][i]
      const y=[-2.49,-2.24,-.39,.34,.79,h*.33,h*.49,h*.63,
        h-1.38,h-.86,h-.65,h-.34,h-.104,h-.057,h][i]
      const f=fb(4.1*cos(a)+j,3.2*sin(a)+t*.63)
      const plane=sin(a*5+j*1.44+.18*t)+.49*sin(9*a+.71*t)
      const k=r*(1+.114*f+.058*plane)
      const power=v=>Math.sign(v)*Math.abs(v)**.57
      const shade=i>11?'#efca94':i>=10?'#c28f6d':i===9?'#4f404e':'#675061'
      const notch=cut*Math.min(1,Math.max(0,(h-y-.22)/4.09))
      return [x+w*power(cos(a))*k+dx*(1-t)+notch,y+r*(i>=10 ? .09 : .34)*(f+.36*plane),
        z+d*power(sin(a))*k-1.31*(1-t),tone(shade,.64+.29*t+.22*plane+.118*f)]
    })
    cast(unwrap(block,84),'Rock','#d4c5cd',[0,0,0])
  }
}

function coast(){
  const steps=[
    [52.54,-28.64,9.68,3.23,2.68],[50.19,-24.91,8.15,2.59,2.41],
    [50.49,-20.94,8.39,3.29,3.13],[48.86,-15.64,11.17,3.16,3.74],
    [46.96,-10.21,12.36,3.24,4.01],[45.38,-6.43,13.27,3.49,3.58],
    [43.21,-3.19,14.46,3.01,3.56],[41.15,-1.21,15.74,2.47,2.67],
    [41.02,1.34,15.01,2.86,2.42],[40.24,4.38,15.42,2.54,2.11],
    [39.59,7.14,15.99,2.77,2.52],[39.16,9.91,16.27,2.65,2.25],
    [39.54,12.65,15.21,2.1,2.27],[48.41,-28.76,9.36,1.55,1.94],
    [47.61,-24.11,7.57,1.28,1.92],[48.36,-21.65,7.49,1.84,1.45]
  ]
  steps.forEach((row,j)=>dais(...row,j))
}

export function travertine(){
  coast()
  // Moss shelf on the windward side, fractured down to the waterline.
  const headland=loft(12,28,(t,a,pole,i)=>{
    const d=[0,.78,.87,.85,.89,.86,.92,1,.97,.92,.82,.51,0][i]
    const h=[-1.97,-1.88,.17,.74,1.72,3.8,4.17,4.41,4.75,5.11,5.32,5.34,5.39][i]
    const f=fb(3*cos(a)+.17*t,4*sin(a)+.27*t)
    const cleft=sin(7*a+.21*t)+.5*cos(11*a-.28*t)+.4*cos(17*a)
    const width=d*(1+.062*cleft+.096*f)
    const col=i>8?(f>-.17?'#ada647':'#68733d'):i===8?'#856943':'#574453'
    return [39.33+2.94*width*cos(a)-1.44*width*sin(a),h+d*(f*.37+.117*cos(2*a+1)),
      -15.39+4.53*width*sin(a),tone(col,.81+.18*cleft+.27*f)]
  })
  cast(headland,'Rock','#f8d9bf',[0,0,0])
  // Yellow saxifrage grows from the joints of the low shelf.
  const whorl=loft(5,4,(t,a,pole)=>{
    const width=pole?0:sin(Math.PI*t)
    return [.074*width*cos(a),.27*t,.023*width*sin(a)+.26*t*t,
      tone(t>.7?'#ffe224':'#acaf0e',.64+.56*t)]
  })
  for(let j=0;j<17;j++){
    const a=j*2.399,x=39.3+1.41*cos(a),z=-15.54+1.54*sin(a)
    for(let k=0;k<9;k++){
      const s=.63+.97*cos(11*k+j)**2
      cast(whorl,'Leaves','#ffea5e',[x,5.17,z],[s,s,s],[.29*sin(j+k),a+2.4*k,.21])
    }
  }

  const {rings,jets}=discharge()
  for(const [id,[h]] of basins.entries())rim(h,rings[id],id,jets)
  jets.forEach(cascade)
  for(const jet of jets)eddies(jet,rings)
}
