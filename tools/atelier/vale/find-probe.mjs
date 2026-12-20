import * as T from 'three'
import {loadGeometry} from '../river/read.mjs'
const scene=new T.Scene()
await loadGeometry(process.argv[2],scene)
for(const o of scene.children){o.material.side=T.DoubleSide}
scene.updateMatrixWorld()
const cam=new T.PerspectiveCamera(2*Math.atan(238/945)*180/Math.PI,1920/476,.18,1600)
cam.position.set(0,31,80);cam.lookAt(0,26.6,20);cam.updateMatrixWorld()
for(const opt of process.argv.slice(3)){
 const [x,y]=opt.split(',').map(Number)
 const ray=new T.Raycaster()
 ray.setFromCamera(new T.Vector2(x/960-1,1-y/238),cam)
 const hits=ray.intersectObjects(scene.children.filter(o=>!o.name.startsWith('Cloud')))
 const seen=new Set()
 let out=[]
 for(const {point,object:o,instanceId:i} of hits){
   const m=new T.Matrix4()
   if(i!==undefined)o.getMatrixAt(i,m)
   const label=o.name+'#'+i
   if(seen.has(label))continue
   seen.add(label)
   const p=new T.Vector3(),s=new T.Vector3()
   m.decompose(p,new T.Quaternion(),s)
   const f=pt=>pt.toArray().map(t=>+t.toFixed(1)).join('/')
   out.push(label+' '+f(point)+' @ '+f(p)+' x'+f(s))
   if(out.length>=4)break
 }
 console.log(opt,out.join(' | '))
}
