import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {Water} from 'three/addons/objects/Water.js'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {scene} from '../realism/site.js'

const {info,motion,waterGeometry,normals}=globalThis.riverStudy
const {near,far,aspect,fov,id}=info
const $=s=>document.querySelector(s)
if(id!==$('#scene').value)throw Error('Unexpected scene')
const canvas=$('canvas'),frame=$('main'),camera=new T.PerspectiveCamera(fov,aspect,near,far)
const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.toneMapping=T.AgXToneMapping
renderer.toneMappingExposure=2**(info.exposure??-.23)
const controls=new OrbitControls(camera,canvas)
controls.enableDamping=false
controls.zoomToCursor=true
controls.minDistance=near*2.5
controls.maxDistance=far*.69
const objects=scene.children.filter(m=>m.isMesh).map(o=>[o,o.material])
const clay=new T.MeshStandardMaterial({color:0xc2b9ad,roughness:.89,side:T.DoubleSide})
const size={A01:142,A02:30,A03:44,A04:20,A05:43,A06:34,A07:148,A08:81,A09:86}[id]
const tint=c=>new T.Color().fromArray(c)
const sun=new T.Vector3(...info.sun)
const key=new T.DirectionalLight(0xffe8d0,info.energy??7.15)
key.castShadow=true
key.target.position.fromArray(info.views[0].target)
key.position.copy(key.target.position).addScaledVector(sun,2.9*size)
Object.assign(key.shadow.camera,{left:-size,right:size,bottom:-size,top:size,near:1,far:6*size})
key.shadow.camera.updateProjectionMatrix()
key.shadow.mapSize.set(3072,3072)
key.shadow.normalBias=size*.00074
key.shadow.bias=-.000095
key.shadow.autoUpdate=false
key.shadow.needsUpdate=true
scene.add(key,key.target,new T.HemisphereLight(0xdceaff,0xaaa092,(info.skylight??.67)*3.85))
for(const [x,y,z,power,r,g,b] of info.lights??[]){
  const light=new T.PointLight(new T.Color(r,g,b),power/(4*Math.PI))
  light.position.set(x,y,z)
  scene.add(light)
}
const [start,depth]=info.mist??[42,281]
const air=tint(info.air??[.94,1.34,1.85])
scene.fog=new T.Fog(air,start,start+depth*Math.sqrt(.65/(info.haze??.64)))
const sky=new T.Mesh(new T.SphereGeometry(1,48,28),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{topColor:{value:tint(info.zenith??[.16,.43,.82])},rim:{value:tint(info.horizon??[1.66,2,2.43])},
    h:{value:info.skyHeight??.39},sun:{value:sun}},
  vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
  fragmentShader:`varying vec3 ray;
    uniform vec3 topColor,rim,sun;
    uniform float h;
    void main(){
      vec3 dir=normalize(ray);
      vec3 sky=mix(rim,topColor,smoothstep(-.015,h,dir.y));
      float glare=max(0.,dot(dir,sun));
      gl_FragColor=vec4(sky+vec3(1.,.83,.62)*(pow(glare,47.)*.48+pow(glare,3260.)*4.),1.);
    }`
}))
sky.frustumCulled=false
scene.add(sky)
if(waterGeometry){
  const level=info.water.level??0
  waterGeometry.translate(0,0,-level)
  const water=new Water(waterGeometry,{textureWidth:768,textureHeight:512,waterNormals:normals,
    sunDirection:sun,waterColor:tint(info.water.tint),sunColor:0xffecd7,distortionScale:1.13,fog:true})
  water.rotation.x=-Math.PI/2
  water.position.y=level
  water.material.fragmentShader=water.material.fragmentShader.replace('vec3 outgoingLight = albedo;',
    'vec3 outgoingLight = mix(albedo, waterColor * (.17 + .58 * getShadowMask()), .36);')
  scene.add(water)
}
const target=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType,samples:4})
target.depthTexture=new T.DepthTexture(16,16,T.UnsignedIntType)
const composer=new EffectComposer(renderer,target)
const ao=new GTAOPass(scene,camera,16,16)
ao.updateGtaoMaterial({radius:near*6,thickness:near*4.2,distanceExponent:1.6,scale:1.21,samples:16})
const drawAO=ao.render.bind(ao)
ao.render=(renderer,write,read,...rest)=>{
  if(ao.depthTexture!==read.depthTexture)ao.setGBuffer(read.depthTexture,null)
  drawAO(renderer,write,read,...rest)
}
composer.addPass(new RenderPass(scene,camera))
composer.addPass(ao)
composer.addPass(new OutputPass())
let pending=false,resetting=false
function schedule(){
  if(pending)return
  pending=true
  requestAnimationFrame(()=>{
    pending=false
    composer.render()
    $('#loading')?.remove()
    canvas.dataset.ready=id
  })
}
function reset(){
  resetting=true
  camera.position.fromArray(info.views[0].eye)
  controls.target.fromArray(info.views[0].target)
  controls.update()
  motion.reset(camera.position)
  resetting=false
  schedule()
}
controls.addEventListener('change',()=>{
  if(!resetting)motion.move(camera,controls.target)
  schedule()
})
$('#reset').onclick=reset
$('#clay').onclick=()=>{
  const active=$('#clay').getAttribute('aria-pressed')!=='true'
  $('#clay').setAttribute('aria-pressed',String(active))
  for(const [o,material] of objects)o.material=active?clay:material
  schedule()
}
function fit(){
  const w=Math.min(frame.clientWidth,frame.clientHeight*aspect)
  const scale=Math.min(devicePixelRatio,Math.sqrt(3600000*aspect)/w,4096/w,4096*aspect/w)
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(w*scale/aspect))
  canvas.style.width=w+'px'
  canvas.style.height=w/aspect+'px'
  if(canvas.width===width&&canvas.height===height)return
  renderer.setSize(width,height,false)
  composer.setSize(width,height)
  schedule()
}
globalThis.riverStudy.camera=camera
new ResizeObserver(fit).observe(frame)
fit()
reset()
