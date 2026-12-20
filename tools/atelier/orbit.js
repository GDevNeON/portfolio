import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const $ = selector => document.querySelector(selector)
const canvas = $('canvas')
const notice = $('#notice')
const selector = $('#scene')
const stage = $('main')
const world = new THREE.Scene()
const camera = new THREE.PerspectiveCamera()
camera.up.set(0,0,1)
const selection = new URLSearchParams(location.search)
const id = /^A0[1-9]$/.test(selection.get('scene')) ? selection.get('scene') : 'A01'
selector.value = id
const offline = location.protocol === 'file:'
$('#source').href = (offline ? 'offline/' : '/') + id + '.jpg'
$('#detail').href = 'detail/' + id + '.png'
$('#final').href = id + '.png'
selector.onchange = () => location.assign(new URL('?scene=' + selector.value, location.href))
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance' })
renderer.setClearColor(0x171716)
renderer.setPixelRatio(Math.min(1.55,Math.max(devicePixelRatio,innerWidth<1550 ? 1.35 : 1)))
const controls = new OrbitControls(camera, canvas)
controls.enableDamping = false
controls.screenSpacePanning = true
const presets = Array.from(document.querySelectorAll('[data-angle]'))
let view, meta, post, pending = false, preset = true
const finish = $('#finish')
const clay = $('#clay')
const clayUniform = {value:0}
let resumeGrade = true
clay.onclick=()=>{
  const active=clay.getAttribute('aria-pressed')!=='true'
  if(active) resumeGrade=finish.getAttribute('aria-pressed')==='true'
  clay.setAttribute('aria-pressed',String(active))
  finish.disabled=active
  finish.setAttribute('aria-pressed',String(!active && resumeGrade))
  clayUniform.value=Number(active)
  draw()
}
finish.onclick=()=>{
  finish.setAttribute('aria-pressed',String(finish.getAttribute('aria-pressed')!=='true'))
  draw()
}
// A depth-aware approximation of the optics in the source Blender scene.
// Both texture inputs are live render attachments from this WebGL context.
function optics({fog=[],grade={}}) {
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const depth=new THREE.DepthTexture(1,1,THREE.UnsignedIntType)
  const target=new THREE.WebGLRenderTarget(1,1,{
    type:hdr?THREE.HalfFloatType:THREE.UnsignedByteType,
    samples:Math.min(2,renderer.capabilities.maxSamples),
    depthTexture:depth,
  })
  const pixel=new THREE.Vector2()
  const plane=new THREE.Scene()
  const screen=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const material=new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    defines:{BANKS:fog.length},
    uniforms:{
      picture:{value:target.texture},depthMap:{value:depth},pixel:{value:pixel},
      toWorld:{value:camera.matrixWorld},unproject:{value:camera.projectionMatrixInverse},
      localSpace:{value:fog.map(bank=>new THREE.Matrix4().set(...bank.space.flat()))},
      scatter:{value:fog.map(bank=>new THREE.Vector4(...bank.tint,bank.density))},
      grading:{value:new THREE.Vector4(grade.saturation??1,grade.value??1,grade.threshold??.79,grade.strength??.1)},
    },
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D picture,depthMap;
      uniform vec2 pixel;
      uniform mat4 toWorld,unproject;
      uniform vec4 grading;
      #if BANKS > 0
      uniform mat4 localSpace[BANKS];
      uniform vec4 scatter[BANKS];
      #endif
      vec3 throughMist(vec3 colour,float depth){
        #if BANKS > 0
        vec4 hit=unproject*vec4(st*2.-1.,depth*2.-1.,1.);
        vec3 path=mat3(toWorld)*(hit.xyz/hit.w);
        float farEdge=length(path);
        vec3 ray=path/farEdge;
        vec3 source=toWorld[3].xyz;
        vec3 tint=vec3(0.);
        float total=0.;
        // Solve the ray interval in each ellipsoid. Clip the interval at
        // the current fragment so near objects correctly occlude vapour.
        for(int k=0;k<BANKS;k++){
          vec3 q=(localSpace[k]*vec4(source,1.)).xyz;
          vec3 d=mat3(localSpace[k])*ray;
          float a=dot(d,d);
          float t=-dot(d,q)/a;
          vec3 closest=q+t*d;
          float gap=1.-dot(closest,closest);
          if(gap<=0.)continue;
          float halfWidth=sqrt(gap/a);
          float lo=max(t-halfWidth,0.);
          float hi=min(t+halfWidth,farEdge);
          if(hi<=lo)continue;
          float amount=0.;
          for(int j=0;j<5;j++){
            vec3 p=q+d*mix(lo,hi,(float(j)+.5)/5.);
            float wind=sin(p.x*11.+p.y*5.)*cos(p.z*12.+p.y*7.)+.41*sin(dot(p,vec3(23.,35.,31.)));
            amount+=max(0.,.5+.107*wind-.64*length(p));
          }
          float density=amount*.2*(hi-lo)*scatter[k].a;
          tint+=density*scatter[k].rgb;
          total+=density;
        }
        colour=mix(colour,tint/max(.00001,total),1.-exp(-total));
        #endif
        return colour;
      }
      void main(){
        float z=texture2D(depthMap,st).r;
        vec3 raw=texture2D(picture,st).rgb;
        // Suppress isolated sub-pixel glints on roof tiles and fine foliage.
        vec3 axis=vec3(pixel,0.);
        vec3 adjacent=.25*(texture2D(picture,st+axis.xz).rgb+texture2D(picture,st-axis.xz).rgb+
           texture2D(picture,st+axis.zy).rgb+texture2D(picture,st-axis.zy).rgb);
        raw=mix(raw,adjacent,.24*smoothstep(.12,.78,length(raw-adjacent)));
        vec3 radiance=throughMist(raw,z);
        vec3 glow=vec3(0.);
        float occlusion=0.;
        vec2 tap=vec2(.752,.659);
        for(int j=0;j<22;j++){
          tap=mat2(-.73739,.67549,-.67549,-.73739)*tap;
          float span=1.+float(j)*float(j)*.071;
          vec3 c=texture2D(picture,st+pixel*tap*span).rgb;
          float bright=max(c.r,max(c.g,c.b));
          glow+=smoothstep(grading.z*.84,grading.z*1.28,bright)*min(c,vec3(2.5));
          if(j<9){
            float q=texture2D(depthMap,st+pixel*tap*span*1.4).r;
            float delta=(z-q)/max(.000001,1.-z);
            occlusion+=smoothstep(.002,.02,delta)*(1.-smoothstep(.035,.17,delta));
          }
        }
        radiance*=1.-.019*occlusion;
        radiance+=grading.w*glow/22.;
        float peak=max(radiance.r,max(radiance.g,radiance.b));
        radiance=max(vec3(0.),mix(vec3(peak),radiance,grading.x)*grading.y);
        gl_FragColor=vec4(radiance,1.);
        #include <colorspace_fragment>
      }`,
  })
  plane.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material))
  return ()=>{
    target.setSize(canvas.width,canvas.height)
    pixel.set(1/canvas.width,1/canvas.height)
    renderer.setRenderTarget(target)
    renderer.render(world,camera)
    const count=renderer.info.render.triangles
    renderer.setRenderTarget(null)
    renderer.render(plane,screen)
    return count
  }
}
function draw() {
  if (!view || pending) return
  pending = true
  requestAnimationFrame(() => {
    pending = false
    if(post && finish.getAttribute('aria-pressed')==='true') canvas.dataset.triangles=post()
    else {
      renderer.render(world,camera)
      canvas.dataset.triangles = renderer.info.render.triangles
    }
  })
}
function fit() {
  if (!view) return
  const w = stage.clientWidth, h = stage.clientHeight
  const aspect = preset ? view.aspect : w/h
  const width = Math.min(w,h*aspect)
  renderer.setSize(Math.round(width),Math.round(width/aspect))
  const {left,right,top,bottom,near,far}=view
  const factor = Math.max(1,aspect / view.aspect)
  const vertical = Math.min(2.6,Math.max(1,view.aspect/aspect))
  camera.aspect = aspect
  camera.near = near
  camera.far = far
  camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(.5*(top-bottom)))
  const horizontal = Math.min(factor,vertical*aspect/view.aspect)
  camera.projectionMatrix.makePerspective(left*near*horizontal,right*near*horizontal,top*near*vertical,bottom*near*vertical,near,far)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  draw()
}
function unlock() {
  if (!preset || !view) return
  preset = false
  for (const b of presets) b.setAttribute('aria-pressed','false')
  fit()
}
function jump(key) {
  if (!meta) return
  preset = true
  view=meta.cameras[key]
  for (const b of presets) b.setAttribute('aria-pressed',String(b.dataset.angle===key))
  controls.target.fromArray(view.center)
  camera.position.fromArray(view.eye)
  controls.minDistance=Math.max(.025,view.near*1.3)
  controls.maxDistance=camera.position.distanceTo(controls.target)*3
  controls.update()
  $('#final').href = id + (key==='front'?'':'-'+key) + '.png'
  fit()
}
controls.addEventListener('start',unlock)
controls.addEventListener('change',draw)
for (const b of presets) b.onclick=()=>jump(b.dataset.angle)
new ResizeObserver(fit).observe(stage)
canvas.addEventListener('dblclick',e=>{
  if (!meta) return
  const rect=canvas.getBoundingClientRect()
  const ray = new THREE.Raycaster()
  ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera)
  const hit=ray.intersectObjects(world.children.filter(o=>!o.userData.sky && !o.material.transparent),false)[0]
  if (!hit) return
  unlock()
  controls.target.copy(hit.point)
  controls.maxDistance=Math.max(controls.maxDistance,hit.distance*2)
  controls.update()
})
canvas.addEventListener('keydown',event=>{
  if (!meta) return
  if (event.key==='0') return jump('front')
  const key=event.key
  if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','='].includes(key)) return
  event.preventDefault()
  unlock()
  const delta=camera.position.clone().sub(controls.target)
  const angle=(key==='ArrowLeft'||key==='ArrowUp'?1:-1)*.08
  if (key==='+' || key==='=' || key==='-') delta.multiplyScalar(key==='-'?1.12:1/1.12)
  else delta.applyAxisAngle(key==='ArrowLeft'||key==='ArrowRight'?camera.up:
    new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),angle)
  camera.position.copy(controls.target).add(delta)
  controls.update()
})
function paint(sky,amount=1) {
  return new THREE.ShaderMaterial({
    side:amount<1?THREE.FrontSide:THREE.DoubleSide,
    transparent:amount<1,
    depthWrite:amount===1,
    uniforms:{air:{value:sky?1:0},alpha:{value:amount},clay:clayUniform,
      grainSize:{value:({A01:.19,A02:1.5,A03:2,A04:2.7,A05:.7})[id]??3.8}},
    vertexShader:`
      attribute vec4 pigment;
      varying vec3 pos;
      varying vec3 ink;
      void main(){
        pos=position;
        ink=4.*pigment.rgb*pigment.rgb;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float air;
      uniform float clay;
      uniform float alpha;
      uniform float grainSize;
      varying vec3 pos;
      varying vec3 ink;
      float hash(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float noise3(vec3 p){
        vec3 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        vec2 t=vec2(0.,1.);
        return mix(mix(mix(hash(i),hash(i+t.yxx),f.x),mix(hash(i+t.xyx),hash(i+t.yyx),f.x),f.y),
          mix(mix(hash(i+t.xxy),hash(i+t.yxy),f.x),mix(hash(i+t.xyy),hash(i+t.yyy),f.x),f.y),f.z);
      }
      void main(){
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        vec3 sun=normalize(vec3(-.66,-.27,.81));
        float light=dot(n,sun)*.5+.5;
        float rim=pow(1.-abs(dot(n,normalize(cameraPosition-pos))),3.);
        float grain=noise3(pos*grainSize*vec3(1.,1.,2.1));
        float fine=noise3(pos*grainSize*7.);
        float value=.935+.089*grain+.041*fine;
        vec3 albedo=value*ink*mix(vec3(.69,.75,.89),vec3(1.28,1.19,1.09),light)+vec3(.018,.024,.042)*rim;
        float density=alpha<1.?alpha*(.67+.68*grain)*(1.-.91*rim):1.;
        vec3 shade=mix(albedo,ink,air);
        if(clay>.5){
          vec3 lit=vec3(.107,.126,.159)+vec3(.584,.546,.474)*max(0.,dot(n,sun))
            +vec3(.086,.118,.155)*max(0.,n.z)+rim*vec3(.087,.095,.11);
          shade=mix(lit,vec3(.055,.065,.079),air);
          density=1.;
        }
        gl_FragColor=vec4(shade,density);
        #include <colorspace_fragment>
      }`,
  })
}
async function geometry() {
  if (offline) {
    const script=document.createElement('script')
    script.src='offline/'+id+'.js'
    await new Promise((resolve,reject)=>{
      script.onload=resolve
      script.onerror=reject
      document.body.append(script)
    })
    script.remove()
    const {descriptor,gzip}=globalThis.atelierScene
    delete globalThis.atelierScene
    if(descriptor.scene!==id) throw Error('Wrong offline scene')
    const packed=Uint8Array.fromBase64 ? Uint8Array.fromBase64(gzip) :
      Uint8Array.from(atob(gzip),ch=>ch.charCodeAt(0))
    const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))
    return {descriptor,stream}
  }
  const res=await fetch('/'+id+'.mesh.json')
  if (!res.ok) throw Error('Missing geometry index')
  const descriptor=await res.json()
  const response=await fetch('/'+id+'.mesh')
  if (!response.ok) throw Error('Missing geometry')
  return {descriptor,stream:response.body}
}
async function load() {
  const {descriptor,stream}=await geometry()
  const reader=stream.getReader()
  const bytes=new Uint8Array(descriptor.bytes)
  let received=0
  while(true) {
    const {done,value}=await reader.read()
    if(done)break
    bytes.set(value,received)
    received+=value.length
    notice.textContent='Đang nhận hình học '+id+' · '+Math.floor(received*100/bytes.length)+'%'
  }
  if(received!==bytes.length) throw Error('Incomplete geometry')
  const body=paint(false), sky=paint(true), mist=paint(false,.22), vapour=paint(false,.39)
  let count=0
  for(const row of descriptor.objects){
    const {points,start,triangles}=row
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(bytes.buffer,start,3*points),3))
    g.setAttribute('pigment',new THREE.BufferAttribute(new Uint8Array(bytes.buffer,start+12*points,4*points),4,true))
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(bytes.buffer,start+16*points,triangles*3),1))
    const haze=(id==='A01' && /^(24 |31 )/.test(row.name)) ||
      (id==='A03' && /^(05b |05c |05d )/.test(row.name)) ||
      (id==='A05' && /^(03 |19 |44 )/.test(row.name))
    const cloud=(id==='A04' && /^(0[3456789][a-z]? )/.test(row.name)) ||
      (id==='A08' && row.name.includes('Vapor'))
    const o=new THREE.Mesh(g,row.sky?sky:haze?mist:cloud?vapour:body)
    o.name=row.name
    o.userData.sky=row.sky
    world.add(o)
    count+=triangles
  }
  post=optics(descriptor)
  meta=descriptor
  $('#metrics').textContent=id+' · '+count.toLocaleString('vi-VN')+' tam giác'
  notice.hidden=true
  jump('front')
}
canvas.addEventListener('webglcontextlost',()=>{
  notice.hidden=false
  notice.textContent='Trình duyệt mất kết nối với GPU. Hãy mở lại cảnh.'
})
canvas.addEventListener('webglcontextrestored',()=>{ notice.hidden=true; draw() })
load().catch(()=>{
  notice.hidden=false
  notice.textContent='Chưa mở được dữ liệu 3D. Tải lại trang hoặc xem bản Cycles.'
})
