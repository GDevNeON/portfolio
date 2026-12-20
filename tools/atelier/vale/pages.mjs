// Bake near material pages from the archived studies using the same camera,
// shape and light control as the offline Blender material.
import {Scene} from 'three'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {loadGeometry} from '../river/read.mjs'
import {pigment} from './pigment.mjs'
const [folder,control,archive]=process.argv.slice(2)
const scene=new Scene()
const {hash,pigment:paint}=await loadGeometry(join(folder,'A01.glb'),scene)
scene.updateMatrixWorld()
for(const obj of scene.children)obj.material.name=obj.name.split(' ')[0]
const sha=b=>createHash('sha256').update(b).digest('hex')
assert.equal(sha(await readFile(join(control,'A01.glb'))),paint.controlGeometry)
const {atlas,meta}=pigment(scene.children,join(control,'A01.png'),archive,paint.gain,2)
assert.equal(meta.control,paint.control)
assert.deepEqual(meta.tiles,paint.tiles)
const out=join(folder,'pages'),pages=[]
await mkdir(out,{recursive:true})
for(let i=0;i<12;i++){
  const x0=(i%3)*1280+128,y0=(i%6<3?0:2048)+(i>=6?952:0)+72
  const bytes=Buffer.alloc(1280*952*4),samples=[]
  for(let y=0;y<952;y++){
    const off=((y+y0)*4096+x0)*4
    atlas.copy(bytes,y*1280*4,off,off+1280*4)
    // A regular set of visibility probes in world space. Empty sky, river
    // and silhouettes with no pigment never request a finer page.
    if(y%60!==28)continue
    for(let x=32;x<1280;x+=64){
      const depth=bytes[(1280*y+x)*4+3]
      if(!depth)continue
      const d=2**((depth+191)/48),s=4.4/60,c=1/Math.hypot(1,s)
      const u=(x+1280*(i%6)-3840+.5)/3780,v=(476*2-y-(i>=6?952:0)-.5)/3780
      samples.push(...[d*u,31+d*c*(v-s),80-d*c*(1+s*v),d].map(n=>Math.round(n*100)/100))
    }
  }
  assert.ok(samples.length)
  const id='paint-'+i,compressed=gzipSync(bytes,{level:3})
  await writeFile(join(out,id+'.gz'),compressed)
  pages.push({id,page:i,hash:sha(bytes),samples})
}
await writeFile(join(out,'pages.json'),JSON.stringify({hash,pages}))
console.log('Baked',pages.length,'material pages for',hash)
