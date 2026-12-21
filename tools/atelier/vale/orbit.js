import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {Water} from 'three/addons/objects/Water.js'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {FXAAPass} from 'three/addons/postprocessing/FXAAPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {scene} from '../realism/site.js'
import {stillFrame} from './still.js'
import {spindrift} from './spindrift.js'
import {areaFalloff} from './surfaces.js'
import {cloudGrid,cloudTrace,CloudPass} from './cumulus.js'

const {info,motion,waterGeometry,normals,stream}=globalThis.riverStudy
const {near,far,aspect,fov,id}=info
const $=s=>document.querySelector(s)
if(id!==$('#scene').value)throw Error('Unexpected scene')
const canvas=$('canvas'),frame=$('main'),camera=new T.PerspectiveCamera(fov,aspect,near,far)
const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.toneMapping=T.AgXToneMapping
renderer.toneMappingExposure=2**((info.exposure??-.23)+(info.webEV??0))
// Capture the wheel target before OrbitControls updates the camera. A
// foreground obstruction can shorten the travel, leaving the requested
// surface at medium distance, while its neighbours already qualify.
let focus=null
if(stream){
  canvas.addEventListener('wheel',event=>{
    const bounds=canvas.getBoundingClientRect()
    focus=event.deltaY<0&&bounds.width&&bounds.height
      ?new T.Vector2(2*(event.clientX-bounds.left)/bounds.width-1,1-2*(event.clientY-bounds.top)/bounds.height)
      :null
  },{capture:true,passive:true})
  canvas.addEventListener('pointerdown',()=>{focus=null},{capture:true,passive:true})
}
const controls=new OrbitControls(camera,canvas)
controls.enableDamping=false
controls.zoomToCursor=true
controls.minDistance=near*2.5
controls.maxDistance=far*.69
const objects=scene.children.filter(m=>m.isMesh).map(o=>[o,o.material])
const pigments=new WeakMap()
const clay=new T.MeshStandardMaterial({color:0xc2b9ad,roughness:.89,side:T.DoubleSide})
const size={A01:142,A02:30,A03:44,A04:20,A05:43,A06:34,A07:148,A08:81,A09:86}[id]
const tint=c=>new T.Color().fromArray(c)
const sun=new T.Vector3(...info.sun)
const valley=id==='A01'&&!!info.sail
const lobes=valley||id==='A04'?objects.filter(([,mat])=>mat.name==='Cloud').map(([o])=>o):[]
const grid=lobes.length?cloudGrid(lobes,sun,valley?2.24:.52):null
if(grid&&valley&&info.cloudDensity){
  // Calibrate extinction relative to the original valley density. Both
  // camera rays and water reflections use the scaled volume uniform.
  grid.uniforms.cloudScale.value*=info.cloudDensity/.045
}
const vapor=grid?new CloudPass(grid,camera,info):null
if(vapor&&stream){
  // Fine erosion is evaluated along the volume ray in world coordinates.
  // The reflected sky retains the coarse density field.
  const n=48,noise=new Uint8Array(n*n*n)
  let seed=731
  for(let i=0;i<noise.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    noise[i]=seed>>>24
  }
  const field=new T.Data3DTexture(noise,n,n,n)
  field.format=T.RedFormat
  field.wrapS=field.wrapT=field.wrapR=T.RepeatWrapping
  field.minFilter=field.magFilter=T.LinearFilter
  field.needsUpdate=true
  vapor.material.uniforms.turbulence={value:field}
  vapor.material.fragmentShader='uniform highp sampler3D turbulence;\n'+vapor.material.fragmentShader
    .replace('if(gas.x<.001)continue;',`if(gas.x<.001)continue;
      vec3 q=pos*vec3(.0053,.0077,.0053);
      float erosion=textureLod(turbulence,q,0.).r*.71+textureLod(turbulence,q.zyx*2.57,0.).r*.29;
      float wisps=textureLod(turbulence,q.zxy*5.93,0.).r;
      float edge=gas.x+1.48*erosion+.28*wisps-1.03;
      gas.x*=smoothstep(.04,.61,edge);
      gas.y=smoothstep(.32,.99,gas.y+1.73*(erosion-.61)+.61*(wisps-.46));`)
    .replace('vec3(1.12,.89,1.63)+gas.y*vec3(8.3,5.8,6.1)',
      'vec3(.323,.163,.51)+gas.y*vec3(8.63,4.7,4.96)')
}
const spray=stream&&vapor&&info.gorgeMist?spindrift(vapor.material,info.halo,info.gorgeMist):undefined
for(const o of lobes)o.visible=false
const key=new T.DirectionalLight(0xffe8d0,info.energy??7.15)
key.castShadow=true
key.target.position.fromArray(info.views[0].target)
key.position.copy(key.target.position).addScaledVector(sun,2.9*size)
Object.assign(key.shadow.camera,{left:-size,right:size,bottom:-size,top:size,near:1,far:6*size})
key.shadow.camera.updateProjectionMatrix()
key.shadow.mapSize.set(3072,3072)
key.shadow.radius=2.35
key.shadow.normalBias=size*.00074
key.shadow.bias=-.000095
key.shadow.autoUpdate=false
key.shadow.needsUpdate=true
const bounce={A01:valley?.52:1.31,A03:1.6,A04:1.48,A07:1.1,A09:1.28}[id]??1
scene.add(key,key.target,new T.HemisphereLight(0xdceaff,0x958675,(info.skylight??.67)*3.34*bounce))
// Approximate the two broad fill lights in the bay with short-range
// emitters. Keep the distant tower and sky at their authored exposure.
const bounceLights=id==='A09'?[-1,1].map(s=>[s*5.8,5.6,12.5,860,.78,.89,1.,5.]):[]
const sources=[...info.lights??[],...bounceLights]
for(const [x,y,z,power,r,g,b] of sources){
  const light=new T.PointLight(new T.Color(r,g,b),power*(valley?.58:1)/(4*Math.PI))
  light.position.set(x,y,z)
  scene.add(light)
}
const [start,depth]=info.mist??[42,281]
const air=tint(info.air??[.94,1.34,1.85])
// Keep mist proportional to optical distance as in the Cycles compositor.
// Standard Three fog uses axial depth and smoothstep, which leave the
// sides of this very wide valley much clearer than the centre.
scene.fog=new T.Fog(air,start,start+depth)
const haze=info.haze??.64
for(const mat of new Set([...objects.map(([,m])=>m),clay])){
  const prepare=mat.onBeforeCompile.bind(mat)
  const shaderId=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>shaderId+'-radial'
  mat.onBeforeCompile=(shader,renderer)=>{
    prepare(shader,renderer)
    // Painted stone, ice and enamel retain the key-light specular.
    // Local fill on their rough surfaces only needs diffuse irradiance.
    const matte=mat.roughness>=.68||info.pigment&&['Glacier','Azure'].includes(mat.name)
    areaFalloff(shader,sources,valley&&matte&&mat.metalness===0,!!stream&&valley)
    shader.uniforms.mistStrength={value:haze}
    shader.fragmentShader='uniform float mistStrength;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        float opticalLength=length(vViewPosition);
        float density=clamp((opticalLength-fogNear)/(fogFar-fogNear),0.,1.)*mistStrength;
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,density);
      #endif
    `)
  }
}
const sky=new T.Mesh(new T.SphereGeometry(1,48,28),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{...grid?.uniforms,drawMirrorCloud:{value:!!grid},topColor:{value:tint(info.zenith??[.16,.43,.82])},rim:{value:tint(info.horizon??[1.66,2,2.43])},
    h:{value:info.skyHeight??.39},sun:{value:sun},clouds:{value:info.cloudStrength??.7},
    lightPower:{value:info.skylight??.67},vapour:{value:tint(info.cloud??[2.9,2.81,3.12])},
    mistColor:{value:air},distant:{value:haze}},
  vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
  fragmentShader:(grid?cloudTrace:'')+`varying vec3 ray;
    uniform bool drawMirrorCloud;
    uniform vec3 topColor,rim,sun;
    uniform float h,clouds,lightPower,distant;
    uniform vec3 vapour,mistColor;
    float hash3(vec3 q){
      q=fract(q*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float valueNoise(vec3 p){
      vec3 i=floor(p),u=fract(p);
      u=u*u*(3.-2.*u);
      vec3 d=vec3(1.,0.,1.);
      return mix(mix(mix(hash3(i),hash3(i+d.xyy),u.x),mix(hash3(i+d.yxy),hash3(i+d.xxy),u.x),u.y),
        mix(mix(hash3(i+d.yyx),hash3(i+d.xyx),u.x),mix(hash3(i+d.yxx),hash3(i+d.xxx),u.x),u.y),u.z);
    }
    void main(){
      vec3 dir=normalize(ray);
      vec3 sky=mix(rim,topColor,smoothstep(-.015,h,dir.y));
      vec3 p=dir*vec3(8.,${valley?'46.':'17.'},8.);
      float cloud=0.;
      float amplitude=.53;
      for(int j=0;j<5;j++){
        cloud+=valueNoise(p)*amplitude;
        p=p.yzx*2.13+vec3(2.01,.08,3.07);
        amplitude*=.51;
      }
      sky=mix(sky,vapour,smoothstep(.49,.84,cloud)*clouds)*lightPower;
      ${stream?`float streak=valueNoise(dir*vec3(23.,260.,15.));
      vec3 drift=vec3(dir.x,dir.y-.18*dir.x,dir.z);
      float scud=valueNoise(drift*vec3(45.,451.,51.));
      float veil=valueNoise(drift*vec3(11.,96.,9.));
      sky*=vec3(1.,.87,1.07)*(.86+.15*streak+.11*scud+.06*veil);
      sky=mix(sky,vapour*lightPower,.11*smoothstep(.45,.77,veil+.23*scud));`:''}
      sky=mix(sky,mistColor,distant);
      ${grid?`
        if(drawMirrorCloud&&cameraPosition.y<${(info.water.level??0).toFixed(3)}){
          vec4 mist=scatterCloud(cameraPosition,dir,2800.,1.32);
          sky=sky*(1.-mist.a)+mist.rgb;
        }
      `:''}
      float glare=max(0.,dot(dir,sun));
      gl_FragColor=vec4(sky+vec3(1.,.83,.62)*(pow(glare,55.)*.16+pow(glare,3260.)*1.2),1.);
    }`
}))
sky.frustumCulled=false
scene.add(sky)
if(waterGeometry){
  const level=info.water.level??0
  waterGeometry.translate(0,0,-level)
  const water=new Water(waterGeometry,{textureWidth:valley?448:768,textureHeight:valley?224:512,waterNormals:normals,
    sunDirection:sun,waterColor:tint(info.water.tint),sunColor:0xffecd7,distortionScale:1.13,fog:true})
  water.rotation.x=-Math.PI/2
  water.position.y=level
  water.material.fragmentShader=water.material.fragmentShader
    .replace('100.0, 2.0, 0.5','68.0, 0.63, 0.42')
    .replace('vec3 outgoingLight = albedo;',
    valley?`vec3 deep=mix(vec3(.009,.042,.122),waterColor,smoothstep(-72.,-32.,worldPosition.x));
    float ripple=clamp(.88+.41*surfaceNormal.x+.32*surfaceNormal.z,.52,1.15);
    vec3 outgoingLight=mix(albedo,deep*ripple*(.54+1.09*getShadowMask()),.82);
    ${stream?`float ripplePhase=worldPosition.z*11.+worldPosition.x*2.7+surfaceNormal.z*8.;
    float edge=smoothstep(.84,.99,cos(ripplePhase))*(1.-smoothstep(.38,1.83,fwidth(ripplePhase)));
    outgoingLight+=vec3(.045,.131,.155)*edge*max(.0,surfaceNormal.x+.25);`:""}`
    :'vec3 outgoingLight = mix(albedo, waterColor * (.14 + .47 * getShadowMask()), .42);')
  scene.add(water)
}
const target=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType,samples:4})
target.depthTexture=new T.DepthTexture(16,16,T.UnsignedIntType)
const composer=new EffectComposer(renderer,target)
const ao=new GTAOPass(scene,camera,16,16)
ao.updateGtaoMaterial({radius:near*6,thickness:near*4.2,distanceExponent:1.6,scale:1.21,samples:16})
if(stream)ao.updateGtaoMaterial({radius:.64,thickness:.44,scale:.78,samples:12})
const drawAO=ao.render.bind(ao)
ao.render=(renderer,write,read,...rest)=>{
  if(ao.depthTexture!==read.depthTexture)ao.setGBuffer(read.depthTexture,null)
  if(vapor)vapor.material.uniforms.opaqueDepth.value=read.depthTexture
  drawAO(renderer,write,read,...rest)
}
composer.addPass(new RenderPass(scene,camera))
composer.addPass(ao)
if(vapor)composer.addPass(vapor)
const glow=new UnrealBloomPass(new T.Vector2(16,16),info.bloom??.06,.34,valley?5.7:2.65)
composer.addPass(glow)
const output=new OutputPass()
if(valley){
  // Bring the neutral WebGL AgX transform closer to the contrast and
  // chroma of the Blender view. Retain headroom before the display curve.
  output.material.fragmentShader=output.material.fragmentShader.replace(
    'gl_FragColor = sRGBTransferOETF( gl_FragColor );',
    `gl_FragColor = sRGBTransferOETF( gl_FragColor );
    vec3 c=gl_FragColor.rgb;
    float l=dot(c,vec3(.2126,.7152,.0722));
    // Lift the blue component of shaded stone and cloth, keeping white
    // clouds neutral. Preserve differentiation below the eaves.
    float fill=1.-smoothstep(.42,.95,l);
    vec3 grade=${stream?'(mix(vec3(l),c,1.25)-.57)*1.106+.573':'(mix(vec3(l),c,1.34)-.59)*1.16+.566'};
    gl_FragColor.rgb=clamp(grade+fill*vec3(.009,.032,.047),.036,1.);`)
}
composer.addPass(output)
// Filter high-contrast rigging and thin leaf edges in display space.
// MSAA alone does not smooth the shading within each triangle.
if(stream){
  // The post-process attachment has only mip level zero. FXAA terminates
  // its edge walk at different pixels, so implicit derivatives inside
  // that loop are undefined on some Direct3D drivers.
  const fxaa=new FXAAPass()
  fxaa.material.fragmentShader=fxaa.material.fragmentShader.replace(
    'texture( tex2D, uv )','textureLod( tex2D, uv, 0. )')
  composer.addPass(fxaa)
}
const still=stream&&stillFrame(renderer,camera,composer,stream)
if(still)globalThis.riverStudy.still=still.metrics
let pending=false,resetting=false
function schedule(){
  still?.cancel()
  if(pending)return
  pending=true
  requestAnimationFrame(()=>{
    pending=false
    composer.render()
    still?.schedule($('#clay').getAttribute('aria-pressed')==='true')
    $('#loading')?.remove()
    canvas.dataset.ready=id
  })
}
let shadowTimer
function redrawChunk(geometryChanged){
  if(geometryChanged){
    clearTimeout(shadowTimer)
    shadowTimer=setTimeout(()=>{
      key.shadow.needsUpdate=true
      schedule()
    },110)
  }
  schedule()
}
function refresh(reset=false){
  if(reset){
    focus=null
    still?.reset()
  }
  stream?.update(camera,controls.getDistance(),redrawChunk,reset,focus)
  schedule()
}
function reset(){
  resetting=true
  camera.position.fromArray(info.views[0].eye)
  controls.target.fromArray(info.views[0].target)
  controls.update()
  motion.reset(camera.position)
  resetting=false
  refresh(true)
}
controls.addEventListener('change',()=>{
  if(resetting)return
  motion.move(camera,controls.target)
  refresh()
})
$('#reset').onclick=reset
$('#clay').onclick=()=>{
  const active=$('#clay').getAttribute('aria-pressed')!=='true'
  $('#clay').setAttribute('aria-pressed',String(active))
  for(const [o,material] of objects){
    // InstancedMesh multiplies even a neutral material by its per-instance tint.
    if(valley&&o.isInstancedMesh){
      if(active){
        pigments.set(o,o.instanceColor)
        o.instanceColor=null
      }else o.instanceColor=pigments.get(o)
    }
    o.material=active?clay:material
  }
  if(vapor){
    vapor.enabled=!active
    sky.material.uniforms.drawMirrorCloud.value=!active
    for(const o of lobes)o.visible=active
  }
  schedule()
}
function fit(){
  const w=Math.min(frame.clientWidth,frame.clientHeight*aspect)
  const scale=Math.min(Math.max(devicePixelRatio,1),Math.sqrt(3600000*aspect)/w,4096/w,4096*aspect/w)
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(w*scale/aspect))
  canvas.style.width=w+'px'
  canvas.style.height=w/aspect+'px'
  if(canvas.width===width&&canvas.height===height)return
  renderer.setSize(width,height,false)
  composer.setSize(width,height)
  if(stream)ao.setSize(Math.max(1,Math.round(.8*width)),Math.max(1,Math.round(.8*height)))
  glow.setSize(Math.max(32,width>>1),Math.max(32,height>>1))
  schedule()
}
globalThis.riverStudy.camera=camera
globalThis.riverStudy.lighting={finish:info.finish,exposure:renderer.toneMappingExposure,
  sunlight:key.intensity,bloom:glow.strength,lamps:info.lights?.length??0,
  cloudDensity:info.cloudDensity,cloudScale:grid?.uniforms.cloudScale.value,
  paintSize:globalThis.riverStudy.paintSize,nearPages:stream?.stats.layers,
  halo:info.halo?.length,spray,cloudGrid:grid?.stats,bayLights:bounceLights.length||undefined}
new ResizeObserver(fit).observe(frame)
fit()
reset()
