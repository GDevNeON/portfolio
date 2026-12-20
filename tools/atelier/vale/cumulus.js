import * as T from 'three'
import {FullScreenQuad,Pass} from 'three/addons/postprocessing/Pass.js'

// Use each GLB lobe's position, rotation and radii to populate one continuous
// participating medium. No depth inferred from pixels. Clay retains source meshes.
export function cloudGrid(lobes,sun,pitch=.52){
  const centres=[],bounds=new T.Box3(),m=new T.Matrix4(),anchor=new T.Vector3()
  for(const mesh of lobes){
    mesh.updateWorldMatrix(true,false)
    if(!mesh.isInstancedMesh)throw Error('Cloud transforms required')
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      m.premultiply(mesh.matrixWorld)
      const shape=new T.Box3(new T.Vector3(-1.24,-1.1,-1.2),new T.Vector3(1.24,1.14,1.2)).applyMatrix4(m)
      bounds.union(shape)
      centres.push({shape,inv:m.clone().invert().elements})
    }
  }
  if(!centres.length)throw Error('Missing cloud instances')
  bounds.expandByScalar(2*pitch)
  const origin=bounds.min
  const dims=bounds.getSize(anchor).divideScalar(pitch).ceil()
  const [w,h,d]=dims.toArray()
  const cells=w*h*d
  if(Math.max(w,h,d)>512||cells>18e6)throw Error('Cloud bounds out of range')
  const fog=new Uint8Array(cells*2)
  for(const {shape,inv:e} of centres){
    const [x0,y0,z0]=shape.min.sub(origin).divideScalar(pitch).floor().toArray()
    const [x1,y1,z1]=shape.max.sub(origin).divideScalar(pitch).ceil().toArray()
    for(let z=z0;z<z1;z++)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const a=origin.x+(x+.5)*pitch,b=origin.y+(y+.5)*pitch,c=origin.z+(z+.5)*pitch
      const u=e[0]*a+e[4]*b+e[8]*c+e[12]
      const v=e[1]*a+e[5]*b+e[9]*c+e[13]
      const t=e[2]*a+e[6]*b+e[10]*c+e[14]
      const q=u-.24*v
      const r2=q*q+v*v*(v<-.37?1.52:1)+t*t
      if(r2>=1.41)continue
      const k=2*(x+w*(y+h*z))
      const alpha=Math.min(1,(1.41-r2)*1.25)
      fog[k]=Math.round(fog[k]+(255-fog[k])*alpha*alpha)
    }
  }

  // Coherent density variation in world space. A second channel stores
  // sunlight transmittance through the neighbouring voxels.
  const lattice=new Float32Array(64**3)
  let seed=8219
  for(let i=0;i<lattice.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    lattice[i]=seed/4294967296-.5
  }
  const sample=(x,y,z)=>lattice[(x&63)+((y&63)<<6)+((z&63)<<12)]
  const mix=(a,b,t)=>a+(b-a)*t
  function field(x,y,z){
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
    const a=x-i,b=y-j,c=z-k
    const p=a*a*(3-2*a),q=b*b*(3-2*b),r=c*c*(3-2*c)
    const layer=v=>mix(mix(sample(i,j,v),sample(i+1,j,v),p),mix(sample(i,j+1,v),sample(i+1,j+1,v),p),q)
    return mix(layer(k),layer(k+1),r)
  }
  const occupied=[]
  for(let z=0;z<d;z++)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=x+w*(y+h*z)
    if(!fog[i*2])continue
    // Erode the shell more strongly than the core. Use the same density for
    // extinction and the sunlight integral to avoid detached highlights.
    const base=fog[i*2]/255
    const curl=field(.051*y,.051*x,.051*z)
    const moisture=base-.51+1.23*field(.143*x+curl,.143*y,.143*z)
      +.77*field(.293*z,.293*x,.293*y)+.41*field(.69*x,.69*y,.69*z)
    fog[i*2]=Math.round(255*Math.min(1,3.2*base)*Math.max(.003,Math.min(1,moisture*1.75)))
    if(fog[i*2])occupied.push(i)
  }
  for(const i of occupied){
    const x=i%w,y=Math.floor(i/w)%h,z=Math.floor(i/(w*h))
    let tau=0
    for(let s=1;s<54;s+=2){
      const a=Math.round(x+sun.x*s),b=Math.round(y+sun.y*s),c=Math.round(z+sun.z*s)
      if(a<0||a>=w||b<0||b>=h||c<0||c>=d)break
      tau+=fog[2*(a+w*(b+h*c))]*(2*pitch/255)
    }
    fog[i*2+1]=Math.round(255*Math.exp(-.235*tau*.52/pitch))
  }
  const map=new T.Data3DTexture(fog,w,h,d)
  map.format=T.RGFormat
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  const extent=dims.clone().multiplyScalar(pitch)
  return {stats:{lobes:centres.length,dims:dims.toArray(),occupied:occupied.length,pitch},
    uniforms:{cloudScale:{value:.52/pitch},cloudVolume:{value:map},cloudBase:{value:origin},cloudExtent:{value:extent}}}
}

// Integrate radiance along a finite world-space ray. The mirror camera uses
// the very same density and lighting field, but a coarser step.
export const cloudTrace=`
  uniform float cloudScale;
  uniform highp sampler3D cloudVolume;
  uniform vec3 cloudBase,cloudExtent;
  vec4 scatterCloud(vec3 eye,vec3 dir,float limit,float pitch){
    vec3 safe=mix(dir,vec3(1.e-6),lessThan(abs(dir),vec3(1.e-6)));
    vec3 a=(cloudBase-eye)/safe,b=(cloudBase+cloudExtent-eye)/safe;
    vec3 lo=min(a,b),hi=max(a,b);
    float start=max(0.,max(lo.x,max(lo.y,lo.z)));
    float end=min(limit,min(hi.x,min(hi.y,hi.z)));
    if(end<=start)return vec4(0.);
    float stepSize=max(pitch,(end-start)/187.);
    float remaining=1.;
    vec3 result=vec3(0.);
    for(int i=0;i<188;i++){
      float t=start+(float(i)+.5)*stepSize;
      if(t>end||remaining<.008)break;
      vec3 pos=eye+t*dir;
      vec3 uv=(pos-cloudBase)/cloudExtent;
      vec2 gas=textureLod(cloudVolume,uv,0.).rg;
      if(gas.x<.001)continue;
      float height=smoothstep(-5.,65.,pos.y);
      vec3 skyLight=mix(vec3(.12,.235,.401),vec3(.35,.51,.81),height);
      vec3 light=skyLight+vec3(1.68,1.57,1.42)*gas.y;
      if(cloudScale<.5)light=vec3(1.12,.89,1.63)+gas.y*vec3(8.3,5.8,6.1);
      float alpha=1.-exp(-gas.x*.51*stepSize*cloudScale);
      result+=remaining*alpha*light;
      remaining*=1.-alpha;
    }
    return vec4(result,1.-remaining);
  }
`

export class CloudPass extends Pass{
  constructor(grid,camera,info={}){
    super()
    const halo=info.halo??[]
    const beams=halo.map(([index,radius])=>new T.Vector4(...info.lights[index].slice(0,3),radius))
    const tint=halo.map(row=>new T.Vector3(...row.slice(2)))
    this.needsSwap=false
    this.camera=camera
    this.material=new T.ShaderMaterial({
      defines:{HALO_COUNT:halo.length},
      transparent:true,premultipliedAlpha:true,depthWrite:false,depthTest:false,
      uniforms:{...grid.uniforms,beams:{value:beams},tint:{value:tint},opaqueDepth:{value:null},eyeWorld:{value:camera.matrixWorld},
        invLens:{value:camera.projectionMatrixInverse}},
      vertexShader:`varying vec2 st;
        void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:cloudTrace+`
        varying vec2 st;
        uniform sampler2D opaqueDepth;
        uniform mat4 eyeWorld,invLens;
        #if HALO_COUNT > 0
          uniform vec4 beams[HALO_COUNT];
          uniform vec3 tint[HALO_COUNT];
        #endif
        void main(){
          float z=texture2D(opaqueDepth,st).x;
          vec4 p=invLens*vec4(st*2.-1.,z*2.-1.,1.);
          vec3 ray=mat3(eyeWorld)*(p.xyz/p.w);
          vec3 eye=eyeWorld[3].xyz,dir=normalize(ray);
          float limit=length(ray);
          gl_FragColor=scatterCloud(eye,dir,limit,.56);
          #if HALO_COUNT > 0
            for(int i=0;i<HALO_COUNT;i++){
              vec3 delta=beams[i].xyz-eye;
              float radius=beams[i].w,t=dot(delta,dir);
              vec3 d=cross(delta,dir)/radius;
              vec2 fraction=clamp(.5+.5*vec2(t,limit-t)/radius,0.,1.);
              gl_FragColor.rgb+=tint[i]*exp(-2.*dot(d,d))*fraction.x*fraction.y;
            }
          #endif
        }`
    })
    this.quad=new FullScreenQuad(this.material)
  }
  render(renderer,write,read){
    const src=this.material.uniforms.opaqueDepth.value
    if(!src||src===read.depthTexture)throw Error('Cloud pass needs separate opaque depth')
    renderer.setRenderTarget(read)
    const clear=renderer.autoClear
    renderer.autoClear=false
    try{this.quad.render(renderer)}finally{renderer.autoClear=clear}
  }
  dispose(){
    this.material.uniforms.cloudVolume.value.dispose()
    this.material.dispose()
    this.quad.dispose()
  }
}
