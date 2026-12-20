import * as T from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {batch,transform,faces,surface,v,color,PI,r,noise,fb,river,height,ease,sin,cos,abs,min,max} from '../realism/site.js'
const double={side:T.DoubleSide,vertexColors:true,roughness:.76}
const branch=new T.MeshStandardMaterial({name:'Bark',...double})
const green=new T.MeshStandardMaterial({name:'Leaves',...double})
const rock=new T.MeshStandardMaterial({name:'Rock',roughness:.81,...surface})
const turn=2*PI

// Build connected limbs from bent centre lines. Leaves have a central fold and a tapered tip.
function alder(){
  const limb=[],tint=[],index=[],leaves=[],dye=[],idx=[]
  function twig(p,q,radius,end,n=6){
    const base=limb.length/3,dir=q.clone().sub(p).normalize()
    const a=v(1,0,0).cross(dir).normalize(),b=dir.clone().cross(a)
    for(let j=0;j<2;j++)for(let i=0;i<n;i++){
      const t=turn*i/n,l=(j?end:radius)*(.96+.1*sin(t*3.))
      const point=(j?q:p).clone().addScaledVector(a,cos(t)*l).addScaledVector(b,sin(t)*l)
      limb.push(...point)
      const h=.84+.23*cos(t*3.5)
      tint.push(.105*h,.066*h,.039*h)
      if(j){
        const w=base+i,k=base+(i+1)%n
        index.push(w,k,k+n,w,k+n,w+n)
      }
    }
    for(let j=2;j<n;j++)index.push(base,base+j,base+j-1,base+n,base+j-1+n,base+j+n)
  }
  function leaf(start,dir,size){
    const base=leaves.length/3
    const len=dir.clone().multiplyScalar(size)
    const width=dir.clone().cross(v(.1,1,.15)).normalize().multiplyScalar(size*r(.23,.43))
    const mid=start.clone().addScaledVector(len,.45)
    mid.y+=size*.12
    const side=start.clone().addScaledVector(len,.46)
    leaves.push(...start,...side.clone().sub(width),...mid,...side.clone().add(width),...start.clone().add(len))
    const t=color('#778534').lerp(color('#d4bb43'),r(.05,.87)).multiplyScalar(r(.62,1.2))
    for(const light of [.57,.88,.99,1.08,1.24])dye.push(t.r*light,t.g*light,t.b*light)
    idx.push(base,base+1,base+2,base+2,base+1,base+4,base+2,base+4,base+3,base+3,base,base+2)
  }
  let root=v(0,-.32,0)
  for(let j=0;j<10;j++){
    const tip=root.clone().add(v(r(-.16,.16),r(.41,.56),r(-.18,.18)))
    twig(root,tip,.108-j*.009,.099-j*.009,10)
    if(j>=2)for(let b=0;b<3;b++){
      const a=j*2.39+turn*b/3+r(-.29,.29),len=(.71+sin(PI*(j-1)/9))*r(.69,1.08)
      const mid=tip.clone().add(v(cos(a)*len*.45,.42,sin(a)*len*.45))
      const end=mid.clone().add(v(cos(a)*len*.55,r(.2,.76),sin(a)*len*.55))
      twig(tip,mid,.039,.025);twig(mid,end,.027,.009)
      for(let k=0;k<9;k++){
        const t=k/9,stem=mid.clone().lerp(end,t),az=a+(k%2?1:-1)*r(.66,1.62)
        const last=stem.clone().add(v(cos(az)*r(.19,.62),r(-.09,.43),sin(az)*r(.27,.61)))
        twig(stem,last,.009,.003,4)
        for(let i=0;i<14;i++){
          const dir=az+(i%2?1:-1)*r(.38,1.81)
          leaf(stem.clone().lerp(last,i/14),v(cos(dir),r(-.68,.86),sin(dir)).normalize(),r(.11,.23))
        }
      }
    }
    root=tip
  }
  return [faces(limb,tint,index),faces(leaves,dye,idx)]
}
function ledge(seed){
  const raw=new T.IcosahedronGeometry(1,9)
  const xyz=raw.attributes.position
  for(let i=0;i<xyz.count;i++){
    const p=v().fromBufferAttribute(xyz,i)
    const facet=t=>Math.sign(t)*Math.pow(abs(t),.61)
    const level=p.y+.08*fb(p.x*2,p.z*2)
    const cut=.94+.161*fb(seed+p.x*2+p.z,level*4)+.027*cos(11*level+.42*sin(p.z*8))+.047*noise(p.x*27,p.z*13)
    xyz.setXYZ(i,facet(p.x)*cut+level*.25,facet(level)+.15*p.z,facet(p.z)*cut)
  }
  const g=mergeVertices(raw)
  g.computeVertexNormals()
  return g
}
function shrub(){
  const p=[],c=[],idx=[]
  for(let j=0;j<132;j++){
    const a=r(0,turn),l=r(.1,.51),size=r(.18,.41),rad=l*.79
    const stem=v(cos(a)*rad,-.09,sin(a)*rad)
    for(let q=0;q<3;q++){
      const dir=a+r(-.76,.76),leaf=size*r(.61,1.22),hue=color('#5a6824').lerp(color('#cea137'),r(.06,.9))
      const origin=stem.clone(),i=p.length/3
      for(let k=0;k<4;k++){
        const t=k/3,now=origin.clone().addScaledVector(v(cos(dir),0,sin(dir)),leaf*.66*t)
        now.y+=leaf*(1.98*t-.96*t*t)
        for(const s of [-1,1]){
          const w=s*(.012+.034*sin(.03+3.1*t))*(1-.56*t)
          p.push(now.x-w*sin(dir),now.y,now.z+w*cos(dir))
          const shade=(.13+.96*t)*r(.82,1.2)
          c.push(hue.r*shade,hue.g*shade,hue.b*shade)
        }
        if(k){const b=i+2*k;idx.push(b-2,b-1,b,b,b-1,b+1)}
      }
    }
  }
  return faces(p,c,idx)
}
export function riverLife(pads){
  const free=(x,z,k)=>!(abs(z)<2.42+k&&abs(x)<21+k)&&!pads.some(t=>abs(t.x-x)<t.w/2+k&&abs(t.z-z)<t.d/2+k)
  const alderbank=[alder(),alder(),alder()]
  const field=Array.from({length:3},shrub)
  const slab=Array.from({length:7},(_,i)=>ledge(i*3.12))
  let trees=0,shrubs=0,rocks=0
  const plant=(x,z,s)=>{
    const a=alderbank[trees++%3]
    const matrix=transform(x,height(x,z)-.05,z,s,s*r(.91,1.29),s,0,r(0,turn))
    batch(a[0],branch,matrix,color('#deccb6'))
    batch(a[1],green,matrix,color('#f3e7a7').lerp(color('#b9d495'),r()))
  }
  for(const [x,z,s] of [[-9.6,6.4,.93],[12.8,-6.6,1.33],[-11.3,13.7,1.24],[14.3,7.6,.84],[-12.1,-20.7,.74],[-15.3,-24,1.09],[8.5,-14.1,1.21],[9.7,-23.8,1.51]])plant(x,z,s)
  for(let i=0;i<42;i++){
    const x=r(-54,59),z=r(-80,61)
    if(!free(x,z,3.4)||height(x,z)<1.92||abs(x)<8)continue
    plant(x,z,r(.87,1.44))
  }
  for(let i=0;i<620;i++){
    const z=r(-34,27),x=river(z)+(i%2?1:-1)*r(5.81,11.42),y=height(x,z)
    if(y<.09||!free(x,z,.6)||fb(x*.41,z*.51)<-.23)continue
    const s=r(.41,1.29)
    batch(field[i%3],green,transform(x,y-.07,z,s,s,s,0,r(-PI,PI)),color('#eaeea3'))
    shrubs++
  }
  for(let j=0;j<246;j++){
    const z=r(-79,61),side=j%2?-1:1,x=river(z)+side*r(6.1,15.3),y=height(x,z)
    if(!free(x,z,1.22)||y<-.32||abs(z)<4.8||fb(.15*x,.16*z)<-.22)continue
    const s=r(.47,1.63)
    if([[-9.6,6.4],[12.8,-6.6],[-11.3,13.7],[14.3,7.6],[-12.1,-20.7],[-15.3,-24],[8.5,-14.1],[9.7,-23.8]].some(([a,b])=>Math.hypot(a-x,b-z)<1.24*s))continue
    batch(slab[j%7],rock,transform(x,y-.42*s,z,s,.86*s,s*1.23,r(-.34,.3),r(0,turn),side*r(.13,.49)),
      color('#a39887').lerp(color('#3e4c50'),r()))
    rocks++
  }
  // Steep, converging ridges with broken summits. A different family from river stones.
  const ridges=Array.from({length:6},(_,seed)=>{
    const g=new T.IcosahedronGeometry(1,20)
    const p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const {x,y,z}=v().fromBufferAttribute(p,i)
      const stratum=fb(2.4*x+seed*14-1.17*y,2.8*z-.71*y)
      const crags=1-Math.abs(fb(6.4*x+seed*3-1.23*y,4.62*z-.52*y))
      const taper=.77-.48*y
      const d=taper*(.89+.19*stratum+.21*crags)
      const crest=.11*stratum+.09*crags+.036*noise(18*x,18*z)
      p.setXYZ(i,x*d+.18*y,y+crest,z*d-.26*y)
    }
    const geom=mergeVertices(g)
    geom.computeVertexNormals()
    return geom
  })
  const mountain=new T.MeshStandardMaterial({name:'Ridge',roughness:.91})
  for(let j=0;j<80;j++){
    const a=turn*j/80,d=r(98,177),x=d*cos(a),z=d*sin(a)
    const size=r(15,30),h=r(21,62)*(.19+.81*ease((abs(x)-5)/42))
    const y=height(x,z)
    batch(ridges[j%6],mountain,transform(x,y-.45*h,z,size,h,r(17,32),.09,a*1.78,.11*sin(a)),
      color('#435571').lerp(color('#777e95'),r(.08,.92)))
    rocks++
  }
  return {trees,shrubs,rocks,ivyLeaves:ivy()}
}

// Climbing stems follow cylindrical masonry. Smaller stems start on the parent,
// then drift around the wall. Petioles end exactly at the fold of each leaf.
function ivy(){
  const points=[],colors=[],index=[],twig=new T.CylinderGeometry(1,1,1,5)
  let leaves=0
  function stick(p,q,w){
    const delta=q.clone().sub(p),mid=p.clone().lerp(q,.5)
    const rot=new T.Quaternion().setFromUnitVectors(v(0,1,0),delta.clone().normalize())
    const matrix=new T.Matrix4().compose(mid,rot,v(w,delta.length()+.004,w))
    batch(twig,branch,matrix,color('#544329'))
  }
  function frond(p,a,side,scale){
    const normal=v(sin(a),0,cos(a)),tangent=v(cos(a),0,-sin(a))
    const base=p.clone().addScaledVector(tangent,side*scale*.38).addScaledVector(normal,r(.025,.09))
    stick(p,base,.0025)
    const down=v(0,-1,0).addScaledVector(tangent,side*r(.24,1.56)).addScaledVector(normal,r(.03,.67)).normalize()
    const across=normal.clone().cross(down).normalize()
    const hue=color('#2f471c').lerp(color('#9e9c37'),r()**2).multiplyScalar(r(.61,1.23))
    const start=points.length/3
    for(const [u,t,k,f] of [[0,.39,.15,1.19],[0,0,0,.72],[-.58,-.13,.04,.89],[-.39,.23,.08,.94],
      [-.56,.57,0,1.11],[-.24,.48,.06,.98],[0,1,0,1.22],[.24,.48,.05,1.03],[.56,.57,0,1.12],
      [.39,.23,.08,.93],[.58,-.13,.04,.85]]){
      const q=base.clone().addScaledVector(down,t*scale).addScaledVector(across,u*scale).addScaledVector(normal,k*scale)
      points.push(...q);colors.push(...hue.clone().multiplyScalar(f))
    }
    for(let j=1;j<=10;j++)index.push(start,start+j,start+1+j%10)
    leaves++
  }
  for(const [x,z,rad,yaw,limit] of [[-10.6,-13,1.66,.48,5.55],[-10.6,-13,1.66,2.36,4.67],[-20,-24,2.63,1.29,13.9]]){
    const wall=(a,y,d)=>v(x+(rad+d)*sin(a),y,z+(rad+d)*cos(a))
    function grow(a,y,h,slope,offshoot){
      const n=Math.ceil(h/.083),phase=r(0,turn)
      let p=wall(a,y,.087)
      for(let i=1;i<=n;i++){
        const t=i/n,u=a+(h*t*slope+.104*(sin(phase+t*h*3)-sin(phase)))/rad
        const q=wall(u,y+t*h,.087)
        stick(p,q,(offshoot?.006:.016)*(1.1-.59*t))
        for(const side of [-1,1])if(r()<.88)frond(q,u,side,r(.08,.173)*(1.13-.4*t))
        if(!offshoot&&i%6===0&&t<.88)grow(u,q.y,r(.39,.98)*min(1,h*(1-t)),(i%12?1:-1)*r(.29,1.07),true)
        p=q
      }
    }
    for(let j=0;j<5;j++){
      const a=yaw+r(-.16,.16),p=wall(a,0,.08)
      const y=max(.02,height(p.x,p.z))-.09
      if(limit-y>.2)grow(a,y,(limit-y)*r(.61,1),r(-.21,.21),false)
    }
  }
  if(leaves)batch(faces(points,colors,index),green,new T.Matrix4(),color('#ffffff'))
  return leaves
}
