import * as T from 'three'
export const {sin,cos,abs,exp,sqrt,PI,min,max,pow}=Math
export const clamp=x=>max(0,min(1,x))
export const ease=x=>(x=clamp(x),x*x*(3-2*x))
export const v=(...p)=>new T.Vector3(...p)
export const color=c=>new T.Color(c)
let seed=3217864
export const r=(lo=0,hi=1)=>lo+(hi-lo)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const lattice=Float32Array.from({length:256*256},()=>r(-1,1))
function at(i,j){return lattice[(i&255)+((j&255)<<8)]}
export function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),a=ease(x-i),b=ease(z-j)
  return (1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1))
}
export const fb=(x,z)=>noise(x,z)+.48*noise(z*2.33+13,x*2.33-7)+.23*noise(4.9*x,4.9*z)+.12*noise(9.8*z,9.8*x)
export const river=z=>1.9*sin(.103*z)+2.6*sin(.05*z)
export const edge=(x,z)=>abs(x-river(z))-6.35-.65*fb(.31*x,.18*z)
export function height(x,z){
  const d=edge(x,z),dist=sqrt(x*x+z*z)
  const g=fb(.126*x,.126*z),hill=fb(.041*x,.041*z)
  let y=-1.68+2.23*ease((d+3.25)/5.3)+.14*d+.16*g+.23*noise(x*.94,z*.94)+.052*noise(3*x,3*z)
  const road=ease((abs(x)-8)/10)*ease((6.2-abs(z))/4)
  y+=ease((d-1)/11)*(1.8+1.14*hill+.86*g)
  y+=ease((dist-32)/51)*ease((d-1)/14)*(10+5*hill+2*g)
  y+=ease((dist-71)/115)*(25+9*hill+14*abs(fb(.013*x,.013*z))+3*g)
  return y*(1-road)+road*(5.92+.05*g)
}
// Tileable fields: albedo variation, surface derivative and roughness have distinct channels.
export function stone(scale=1,water=false){
  const n=256,pixels=new Uint8Array(n*n*4),rgb=new Uint8Array(n*n*4),h=new Float32Array(n*n)
  for(let i=0;i<n*n;i++){
    const x=i%n,z=i>>8
    let f=0
    for(let a=4;a<=128;a*=2){
      const u=x*a/n,w=z*a/n,j=Math.floor(u),k=Math.floor(w),b=ease(u-j),c=ease(w-k)
      const g=(x,z)=>at((x%a)+a,z%a)
      f+=((1-b)*((1-c)*g(j,k)+c*g(j,k+1))+b*((1-c)*g(j+1,k)+c*g(j+1,k+1)))*pow(4/a,water?.47:.68)
    }
    h[i]=f+r(-.06,.06)
    const b=Math.floor(255*clamp(.88+.14*f+r(-.085,.085)))
    rgb.set([b,b,b,255],i*4)
  }
  const get=(x,z)=>h[(x&255)+((z&255)<<8)]
  for(let i=0;i<n*n;i++){
    const x=i%n,z=i>>8
    const normal=v(get(x-1,z)-get(x+1,z),get(x,z-1)-get(x,z+1),1).normalize()
    pixels.set([128+127*normal.x,128+127*normal.y,128+127*normal.z,255],i*4)
  }
  function tex(data){
    const t=new T.DataTexture(data,n,n)
    t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
    t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true
    return t
  }
  return {map:tex(rgb),normalMap:tex(pixels),normalScale:new T.Vector2(scale,scale)}
}
export const surface=stone(.86)
const store=new Map()
export const scene=new T.Scene()
export function batch(shape,mat,matrix,tint,cast=true){
  let rows=store.get(shape)
  if(!rows){rows={mat,entries:[],cast};store.set(shape,rows)}
  rows.entries.push([matrix,tint])
}
export function flush(){
  for(const [geometry,{mat,entries,cast}] of store){
    const groups=new Map()
    for(const pair of entries){
      const {elements:e}=pair[0]
      const size=40
      const key=entries.length<250||geometry.attributes.position.count<400?'all':
        Math.floor((e[12]+20)/size)+':'+Math.floor((e[14]+20)/size)
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(pair)
    }
    for(const group of groups.values()){
      const mesh=new T.InstancedMesh(geometry,mat,group.length)
      group.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)})
      mesh.castShadow=cast;mesh.receiveShadow=true
      scene.add(mesh)
    }
  }
  store.clear()
}
export function transform(x,y,z,w,h,d,ax=0,ay=0,az=0){
  return new T.Matrix4().compose(v(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(ax,ay,az,'YXZ')),v(w,h,d))
}
export function add(g,m,cast=true){
  const o=new T.Mesh(g,m)
  o.castShadow=cast;o.receiveShadow=true
  scene.add(o)
  return o
}
export function faces(points,colors,index,smooth=true){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  if(index)g.setIndex(index)
  if(smooth)g.computeVertexNormals()
  return g
}
export function terrain(){
  const coords=[0]
  for(let a=0;a<300;){
    a+=a<28?.21:a<55?.46:a<110?1.15:2.25
    coords.push(a)
  }
  coords.unshift(...coords.slice(1).reverse().map(x=>-x))
  const n=coords.length,points=[],colors=[],uv=[],indices=[]
  const peat=color('#62574a'),sand=color('#b5a389'),grass=color('#89923b'),pine=color('#455632'),cliff=color('#82796d')
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const x=coords[i],z=coords[j],y=height(x,z)
    points.push(x,y,z);uv.push(x/1.75,z/1.75)
    const slope=Math.hypot(height(x+.16,z)-y,height(x,z+.16)-y)/.16
    const patch=fb(.24*x,.24*z)
    const tint=grass.clone().lerp(pine,clamp(.4+.47*patch+.3*noise(.8*x,.8*z)))
      .lerp(sand,1-ease((y+.17+patch*.32)/1.2))
      .lerp(cliff,ease((slope-.5)*1.6)).lerp(peat,1-ease((y+.27)/.47))
    const snow=ease((y+patch*4-53)/19)*ease((2.8-slope)*.8)
    tint.lerp(color('#e1ecee'),snow).multiplyScalar(.68+.19*noise(x*1.6,z*1.6)+.15*patch)
    colors.push(tint.r,tint.g,tint.b)
    if(i&&j){
      const a=j*n+i
      indices.push(a-n-1,a-1,a,a-n-1,a,a-n)
    }
  }
  // Tile indices only. Every tile uses the same boundary positions and normals.
  const geo=faces(points,colors,indices)
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.89,...surface,shadowSide:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 land; varying vec3 direction;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nland=position;direction=normal;')
    shader.fragmentShader='varying vec3 land; varying vec3 direction;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
      vec3 weight=pow(abs(normalize(direction)),vec3(4.0));
      weight/=max(dot(weight,vec3(1.)),0.001);
      vec3 layer=texture2D(map,land.zy*.32).rgb*weight.x+
                 texture2D(map,land.xz*.32).rgb*weight.y+
                 texture2D(map,land.xy*.32).rgb*weight.z;
      float strata=sin(land.y*1.73+sin(land.x*.18)+land.z*.24+layer.r*4.);
      float rock=smoothstep(.19,.77,1.-weight.y);
      vec3 detail=texture2D(map,land.xz*2.08).rgb;
      diffuseColor.rgb*=max(vec3(.18),layer*detail*1.24+vec3(rock*.17*strata));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.69,.74,.83),rock);
      `)
  }
  const uv2=geo.attributes.uv,norm=geo.attributes.normal
  for(let j=0;j<n-1;j+=164)for(let i=0;i<n-1;i+=164){
    const w=min(n-i,165),h=min(n-j,165),p=[],c=[],u=[],ns=[],idx=[]
    for(let z=0;z<h;z++)for(let x=0;x<w;x++){
      const b=(j+z)*n+i+x,k=z*w+x
      p.push(points[3*b],points[3*b+1],points[3*b+2])
      c.push(colors[3*b],colors[3*b+1],colors[3*b+2])
      u.push(uv2.getX(b),uv2.getY(b));ns.push(norm.getX(b),norm.getY(b),norm.getZ(b))
      if(z&&x)idx.push(k-w-1,k-1,k,k-w-1,k,k-w)
    }
    const g=faces(p,c,idx,false)
    g.setAttribute('uv',new T.Float32BufferAttribute(u,2))
    g.setAttribute('normal',new T.Float32BufferAttribute(ns,3))
    add(g,material)
  }
  geo.dispose()
  return {axisSamples:n,triangles:indices.length/3,maxLocalStep:.21}
}
