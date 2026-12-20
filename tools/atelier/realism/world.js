import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {Water} from 'three/addons/objects/Water.js'
import {Sky} from 'three/addons/objects/Sky.js'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {v,terrain,scene,flush,stone} from './site.js'
import {track,target} from './path.js'
import {village} from './masonry.js'
import {plants} from './ecology.js'

const $=s=>document.querySelector(s)
const canvas=$('canvas')
const render=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
render.setPixelRatio(Math.min(1.5,devicePixelRatio))
render.shadowMap.enabled=true
render.shadowMap.type=T.PCFShadowMap
render.toneMapping=T.ACESFilmicToneMapping
render.toneMappingExposure=.88
render.info.autoReset=false
const camera=new T.PerspectiveCamera(50,1,.16,690)
const controls=new OrbitControls(camera,canvas)
controls.maxPolarAngle=Math.PI
controls.minDistance=.65
controls.maxDistance=82
controls.zoomToCursor=true
const sun=v(.86,.48,.36).normalize()
const sky=new Sky()
sky.scale.setScalar(450)
const params=sky.material.uniforms
params.turbidity.value=3
params.rayleigh.value=1.28
params.mieCoefficient.value=.004
params.mieDirectionalG.value=.84
params.sunPosition.value.copy(sun)
params.showSunDisc.value=0
params.cloudCoverage.value=.56
params.cloudScale.value=.00062
params.cloudDensity.value=.65
const atmosphere=new T.Scene()
atmosphere.add(sky)
const bake=new T.PMREMGenerator(render)
const skyMap=bake.fromScene(atmosphere,0,1,700)
bake.dispose()
scene.environment=skyMap.texture
scene.environmentIntensity=.062
params.showSunDisc.value=1
scene.add(sky)
scene.fog=new T.FogExp2(0xaac3d7,.0088)
const key=new T.DirectionalLight(0xffdfae,4.75)
key.target.position.set(-6,3,-7)
key.position.copy(key.target.position).addScaledVector(sun,88)
key.castShadow=true
Object.assign(key.shadow.camera,{left:-46,right:46,bottom:-45,top:45,near:4,far:163})
key.shadow.mapSize.set(3072,3072)
key.shadow.bias=-.00012
key.shadow.normalBias=.034
key.shadow.radius=2
key.shadow.autoUpdate=false
key.shadow.needsUpdate=true
scene.add(key,key.target,new T.HemisphereLight(0xe4eeff,0x98826a,.54))
const shared=globalThis.riverStudy
const terrainInfo=shared?.info.grid??terrain()
const lots=shared?.info.lots??village()
const plantInfo=shared?.info.foliage??plants(lots)
if(!shared)flush()
const river=new Water(shared?.waterGeometry??new T.PlaneGeometry(530,530),{textureWidth:1024,textureHeight:768,
  waterNormals:shared?.normals??stone(1,true).normalMap,waterColor:0x135e5b,sunDirection:sun,sunColor:0xffebc6,distortionScale:1.19,fog:true})
river.material.uniforms.size.value=5.6
if(shared){
  key.color.setHex(0xffe8cd)
  key.intensity=4.06
  scene.fog.color.setHex(0xb3c3d5)
  scene.fog.density=.0097
  scene.environmentIntensity=.085
  river.material.uniforms.waterColor.value.setHex(0x148993)
  river.material.uniforms.distortionScale.value=.73
  // At a shallow angle the stock water goes almost entirely mirror-like.
  // Approximate the blue-green in-scattering of the river under the arch.
  river.material.fragmentShader=river.material.fragmentShader.replace(
    'vec3 outgoingLight = albedo;',
    'vec3 outgoingLight = mix(albedo * vec3(.74,.89,1.), waterColor * (.19 + .58 * getShadowMask()), .31);'
  )
}
river.rotation.x=-Math.PI/2
scene.add(river)
const output=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType,samples:4})
if(shared)output.depthTexture=new T.DepthTexture(16,16,T.UnsignedIntType)
const composer=new EffectComposer(render,output)
const ao=new GTAOPass(scene,camera,16,16)
ao.updateGtaoMaterial({radius:1.5,thickness:1.35,distanceExponent:1.6,scale:1.28,samples:16})
ao.blendIntensity=.62
if(shared){
  // Reconstruct view normals from this frame's resolved depth. Do not draw all
  // the meshes again solely for AO. Read-buffer selection follows swaps.
  const fullPass=ao.render.bind(ao)
  ao.render=(renderer,write,read,...rest)=>{
    if(ao.depthTexture!==read.depthTexture)ao.setGBuffer(read.depthTexture,null)
    fullPass(renderer,write,read,...rest)
  }
}
// Water's mirrored camera only needs the colour pass, never the AO normal pass.
const mirror=river.onBeforeRender
river.onBeforeRender=function(...args){ if(!scene.overrideMaterial)mirror.apply(this,args) }
composer.addPass(new RenderPass(scene,camera))
composer.addPass(ao)
composer.addPass(new OutputPass())

const slider=$('input'),play=$('button')
let last=0,position=0,active=false,scheduled=false,adjusting=false
let rear=false
if(shared){
  const clay=new T.MeshStandardMaterial({color:0xaca394,roughness:.8,side:T.DoubleSide})
  const originals=scene.children.filter(o=>o.isMesh&&o!==sky&&o!==river).map(o=>[o,o.material])
  $('#clay').onclick=()=>{
    const show=$('#clay').getAttribute('aria-pressed')!=='true'
    $('#clay').setAttribute('aria-pressed',String(show))
    for(const [o,mat] of originals)o.material=show?clay:mat
    schedule()
  }
  $('#rear').onclick=()=>{
    rear=!rear
    $('#rear').setAttribute('aria-pressed',String(rear))
    seek(position)
  }
}
function draw(){
  scheduled=false
  render.info.reset()
  river.material.uniforms.time.value=position*24
  composer.render()
  canvas.dataset.frame=String(Number(canvas.dataset.frame||0)+1)
  if(active){
    const now=performance.now()
    if(last)position=Math.min(1,position+Math.min(.15,(now-last)/1000)/24)
    last=now
    if(position>=1)pause()
    seek(position)
  }
}
function schedule(){
  if(!scheduled){scheduled=true;requestAnimationFrame(draw)}
}
function seek(p){
  adjusting=true
  position=p
  camera.position.copy(track.getPoint(p))
  controls.target.copy(target.getPoint(p))
  if(rear){
    controls.target.x=2*camera.position.x-controls.target.x
    controls.target.z=2*camera.position.z-controls.target.z
  }
  controls.update()
  slider.value=String(Math.round(p*1000))
  $('output').textContent=(p*100).toFixed(1)+'%'
  if(shared){
    shared.motion.reset(camera.position)
    $('#cycles').refresh?.()
  }
  adjusting=false
  schedule()
}
function pause(){
  active=false;last=0;play.textContent='Chạy thử'
}
play.onclick=()=>{
  if(active){pause();return}
  if(position>=1)position=0
  active=true;play.textContent='Dừng';seek(position)
}
controls.addEventListener('start',pause)
controls.addEventListener('change',()=>{
  if(adjusting)return
  if(shared)shared.motion.move(camera,controls.target)
  schedule()
})
slider.oninput=()=>{pause();seek(slider.valueAsNumber/1000)}
$('#reset').onclick=()=>{
  pause()
  if(shared){
    if(rear)$('#rear').click()
    if($('#clay').getAttribute('aria-pressed')==='true')$('#clay').click()
  }
  seek(0)
}
function size(){
  const {clientWidth:w,clientHeight:h}=canvas.parentElement
  render.setSize(w,h,false)
  composer.setSize(w,h)
  if(shared){
    const frames=shared.info.views
    const sheet=$('#cycles')
    const updateSheet=()=>{
      const here=Math.round(position*1000)
      const closest=frames.reduce((a,b)=>Math.abs(a.n-here)<Math.abs(b.n-here)?a:b)
      sheet.href=String(closest.n).padStart(4,'0')+'.png'
      sheet.textContent='Cycles '+(closest.n/10)+'%'
    }
    updateSheet()
    sheet.onfocus=sheet.onpointerenter=updateSheet
    sheet.onclick=updateSheet
    sheet.refresh=updateSheet
  }
  camera.aspect=w/h;camera.updateProjectionMatrix();schedule()
}
new ResizeObserver(size).observe(canvas.parentElement)
size();seek(0)
scene.updateMatrixWorld(true)
window.study={scene,track,target,camera,seek,river,sky,terrainInfo,plantInfo,lots,stats:()=>({...render.info.render}),
  // Test only. Keep the same physical camera and geometry for each comparison.
  async measure(occlusion,reflection){
    ao.enabled=occlusion
    let saved
    if(!reflection){
      saved=river.onBeforeRender
      // Retain a frozen reflection to isolate the cost of refreshing that pass.
      river.onBeforeRender=()=>{}
    }
    const gl=render.getContext()
    const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const query=ext?gl.createQuery():null
    const probe=new Uint8Array(4)
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,probe)
    if(ext)gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
    const t0=performance.now()
    render.info.reset()
    composer.render()
    if(ext)gl.endQuery(ext.TIME_ELAPSED_EXT)
    gl.readPixels(2,2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,probe)
    const elapsed=performance.now()-t0
    let gpu=null
    if(query){
      for(let i=0;i<120;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        if(gl.getParameter(ext.GPU_DISJOINT_EXT))break
        if(gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
          gpu=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
          break
        }
      }
      gl.deleteQuery(query)
    }
    if(saved)river.onBeforeRender=saved
    ao.enabled=true
    return {elapsed,gpu,...render.info.render}
  }
}
$('#loading').remove()
