import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {scene} from '../realism/site.js'
import {inflate,pagePool,streamScene} from '../vale/stream.js'
import {navigation} from './motion.js'
import {surfaceFinish} from '../vale/surfaces.js'
const notice=document.querySelector('#loading')

function textured(material,kind,info,paint){
  const mat=material
  for(const texture of [mat.map,mat.normalMap,mat.metalnessMap])if(texture)texture.anisotropy=4
  if(info.finish==='mineral-1')return surfaceFinish(mat,kind,info,paint)
  if(kind==='Land')mat.shadowSide=T.DoubleSide
  if(['Glow','Foam','Cloud'].includes(kind)){
    mat.emissive.setRGB(1,1,1)
    mat.emissiveIntensity=kind==='Glow'?2.4:kind==='Foam'?.54:.25
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=diffuseColor.rgb;')
    }
    return
  }
  if(['Glass','Leaves','Pine','Grass','Bark'].includes(kind))return
  const stone=kind==='Rock'||kind==='Ridge'||kind==='Land'
  const wet=info.id&&!info.water?false:true
  mat.customProgramCacheKey=()=>kind
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 sitePosition; varying vec3 siteNormal;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
        sitePosition=position;
        siteNormal=normal;
        #ifdef USE_INSTANCING
          sitePosition=(instanceMatrix*vec4(position,1.)).xyz;
          siteNormal=normalize(mat3(instanceMatrix)*normal);
        #endif
      `)
    shader.fragmentShader='varying vec3 sitePosition; varying vec3 siteNormal;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      vec3 P=sitePosition;
      vec3 n=normalize(siteNormal);
      #ifdef USE_MAP
        vec3 weights=pow(abs(n),vec3(4.));
        weights/=max(dot(weights,vec3(1.)),.0001);
        vec3 uv=P*${stone?'.21':'.47'};
        float grain=texture2D(map,uv.zy).r*weights.x+
                    texture2D(map,uv.xz).r*weights.y+
                    texture2D(map,uv.xy).r*weights.z;
        float dec=texture2D(map,vec2(P.x+.33*P.z,P.z+P.y*.72)*1.83).r;
        float wet=1.-smoothstep(.12,1.18,P.y+.68*(dec-.85));
        ${wet?'diffuseColor.rgb*=mix(vec3(1.),vec3(.29,.44,.32),wet);':''}
        diffuseColor.rgb*=clamp(1.+1.92*(grain-.88)+1.31*(dec-.88),.37,1.4);
        ${stone?`
          float rock=smoothstep(.22,.9,1.-weights.y);
          float ridge=sin(P.y*5.+cos(P.x*.68)+P.z*.71+3.*dec);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.81,.86,.94)+ridge*.107,rock);
        `:''}
      #endif
      ${kind==='Ridge'?`
        float caps=smoothstep(43.,62.,P.y+sin(.5*P.z)+n.y*9.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.87,.99),caps);
      `:''}
    `)
  }
}
// Do not simplify the meshes or discard unseen faces. Spatially coherent
// batches let the main, reflected and shadow cameras cull independently.
function spatialBatches(o,items){
  const g=o.geometry
  const triangles=(g.index?.count??g.attributes.position.count)/3
  if(!o.isInstancedMesh||o.count*triangles<60000||o.count<6){items.push(o);return}
  const a=o.instanceMatrix.array
  const groups=[],m=new T.Matrix4(),c=new T.Color()
  function divide(ids){
    const bounds=new T.Box3(),p=new T.Vector3()
    for(const id of ids)bounds.expandByPoint(p.fromArray(a,id*16+12))
    const span=bounds.getSize(p)
    if(ids.length*triangles<36000||ids.length<4||Math.max(...span)<6){
      groups.push(ids)
      return
    }
    const axis=span.x>span.z?(span.x>span.y?0:1):(span.z>span.y?2:1)
    ids.sort((i,j)=>a[16*i+12+axis]-a[16*j+12+axis])
    const mid=ids.length>>1
    divide(ids.slice(0,mid));divide(ids.slice(mid))
  }
  divide(Array.from({length:o.count},(_,i)=>i))
  for(const ids of groups){
    const sub=new T.InstancedMesh(g,o.material,ids.length)
    sub.name=o.name
    sub.position.copy(o.position);sub.quaternion.copy(o.quaternion);sub.scale.copy(o.scale)
    sub.receiveShadow=sub.castShadow=true
    ids.forEach((id,j)=>{
      o.getMatrixAt(id,m);sub.setMatrixAt(j,m)
      if(o.instanceColor){o.getColorAt(id,c);sub.setColorAt(j,c)}
    })
    sub.computeBoundingSphere()
    items.push(sub)
  }
}
async function load(){
  const {gzip,hash,views,manifest,baseHash}=globalThis.riverPackage
  delete globalThis.riverPackage
  const buffer=await inflate(gzip,baseHash??hash)
  const model=await new GLTFLoader().parseAsync(buffer,'')
  const info=model.parser.json.extras
  if(manifest&&(info.sourceHash!==hash||!info.pigment))throw Error('Unexpected streamed scene')
  const paint=info.pigment?await model.parser.getDependency('texture',info.pigment.texture):null
  if(paint){
    if(info.id!=='A01'||paint.image.width!==(manifest?1024:2048)||paint.image.height!==paint.image.width||paint.flipY)
      throw Error('Invalid pigment data')
    paint.colorSpace=T.NoColorSpace
    if(manifest)paint.pages=pagePool()
    paint.generateMipmaps=false
    paint.needsUpdate=true
  }
  let water=null,submitted=0
  const meshes=[]
  model.scene.traverse(o=>{
    if(!o.isMesh)return
    const g=o.geometry,kind=o.material.name
    submitted+=(g.index?.count??g.attributes.position.count)/3*(o.count??1)
    if(kind==='River'){water=o;return}
    o.castShadow=o.receiveShadow=true
    if(o.isInstancedMesh)o.computeBoundingSphere()
    textured(o.material,kind,info,paint)
    meshes.push(o)
  })
  if((!water&&(!info.id||info.water))||submitted!==(info.baseTriangles??info.triangles))throw Error('Geometry did not round trip')
  const drawables=[]
  const grouped=!manifest&&new URLSearchParams(location.search).get('batches')!=='large'
  for(const obj of meshes){
    if(grouped)spatialBatches(obj,drawables)
    else drawables.push(obj)
  }
  let total=0
  for(const obj of drawables){
    scene.add(obj)
    total+=(obj.geometry.index?.count??obj.geometry.attributes.position.count)/3*(obj.count??1)
  }
  if(total+((water?.geometry.index.count??0)/3)!==submitted)throw Error('Batch count mismatch')
  const waterGeometry=water?.geometry.rotateX(Math.PI/2)
  const normals=water?.material.normalMap
  if(normals)normals.wrapT=normals.wrapS=T.RepeatWrapping
  const limits=info.id?{floor:info.water?info.water.level??0:-Infinity,limit:390,radius:info.near*2}:undefined
  // The separate foreground spray of samaras moves in air. It should
  // not stop a camera 15 metres from its starting point. Attached oak
  // foliage, rigging, masonry and every terrain collider remain solid.
  if(manifest&&info.id==='A01'){
    for(const o of meshes){
      if(o.material.name!=='Leaves'||!o.isInstancedMesh)continue
      o.computeBoundingBox()
      if(o.boundingBox.min.z>60&&o.boundingBox.max.z<69)o.userData.windborne=true
    }
  }
  const motion=navigation(meshes,limits)
  const stream=manifest?streamScene(manifest,meshes,paint.pages,motion,limits):null
  globalThis.riverStudy={hash,baseHash,stream,paintSize:paint?.image.width,info:{...info,views:info.views.filter(view=>views.includes(view.n))},
    waterGeometry,normals,motion,grouped,drawables:drawables.length}
  notice.textContent='Đang chuẩn bị bóng và phản chiếu…'
  if(info.id)await import('../vale/orbit.js')
  else await import('../realism/world.js')
}
load().catch(err=>{
  console.error(err)
  notice.textContent='Không mở được cảnh. Kiểm tra tệp dữ liệu và WebGL 2.'
})
