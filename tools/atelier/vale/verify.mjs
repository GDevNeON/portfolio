// Compare the renderer and browser receipts with every file delivered.
// Usage: node verify.mjs <offline folder> <browser receipts> <report.json>
import {readFile,writeFile,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'

const [root,web,out,scope]=process.argv.slice(2)
const read=async file=>JSON.parse(await readFile(file,'utf8'))
const sha=async file=>{
  const h=createHash('sha256')
  for await(const buf of createReadStream(file))h.update(buf)
  return h.digest('hex')
}
const index=await read(path.join(root,'index.json'))
const geometry=await read(path.join(root,'audit.json'))
const html=await readFile(path.join(root,'index.html'),'utf8')
const viewerHash=await sha(path.join(root,'viewer.js'))
// Check an isolated review without changing the full-package default.
if(scope!==undefined)assert.equal(scope,'--A01-only')
const expected=scope?['A01']:Array.from({length:9},(_,j)=>'A0'+(j+1))
assert.deepEqual(index.map(o=>o.id),expected)
assert.equal(geometry.rows.length,expected.length)
const report={scope:scope??'all',viewerHash,triangles:0,sourceCameras:0,sweeps:0,stopped:0,violations:0,detailCrops:0,scenes:[]}
for(const scene of index){
  const {id,hash,title,triangles}=scene
  assert.ok(html.includes('value="'+id+'">'+id+' · '+title+'</option>'))
  const local=name=>path.join(root,id,name)
  const browser=await read(path.join(web,id+'.json'))
  const blender=await read(local('reopen.json'))
  const data=await read(local('geometry.json'))
  const sweep=await read(local('sweep.json'))
  const audit=geometry.rows.find(o=>o.id===id)
  const packed=await readFile(local('data.js'),'utf8')
  assert.ok(packed.startsWith('globalThis.riverPackage='))
  const baked=JSON.parse(packed.slice(packed.indexOf('=')+1,packed.lastIndexOf(';')))
  assert.deepEqual(baked.views,[0])
  const boot=gunzipSync(Buffer.from(baked.gzip,'base64'))
  const decoded=createHash('sha256').update(boot).digest('hex')
  const meta=JSON.parse(boot.toString('utf8',20,20+boot.readUInt32LE(12)))
  if(baked.manifest){
    assert.equal(id,'A01')
    assert.equal(decoded,baked.baseHash)
    assert.equal(browser.baseHash,decoded)
    assert.equal(browser.baseTriangles,meta.extras.baseTriangles)
    assert.equal(meta.extras.sourceHash,hash)
    const slots=new Map()
    let total=0
    for(const n of meta.nodes){
      const prim=meta.meshes[n.mesh].primitives[0]
      const count=meta.accessors[prim.indices??prim.attributes.POSITION].count
      const a=n.extensions?.EXT_mesh_gpu_instancing?.attributes
      const instances=a?meta.accessors[a.TRANSLATION].count:1
      total+=count*instances/3
      assert.ok(!slots.has(n.extras.slot))
      slots.set(n.extras.slot,{count,instances})
    }
    assert.equal(total,browser.baseTriangles)
    assert.ok(total<triangles*.72)
    const pages=new Set()
    for(const row of baked.manifest){
      assert.match(row.id,/^(paint|mesh)-\d+$/)
      const text=await readFile(local('chunks/'+row.id+'.js'),'utf8')
      assert.equal(text.length,row.bytes)
      const prefix='globalThis.valePage("'+row.id+'","'
      assert.ok(text.startsWith(prefix)&&text.endsWith('");\n'))
      const raw=gunzipSync(Buffer.from(text.slice(prefix.length,-4),'base64'))
      assert.equal(createHash('sha256').update(raw).digest('hex'),row.hash)
      if(!row.bounds){
        assert.equal(raw.length,1280*952*4)
        pages.add(row.page)
        continue
      }
      let extra=0
      const header=JSON.parse(raw.toString('utf8',4,4+raw.readUInt32LE(0)))
      for(const part of header){
        const [at,n,step]=part.index
        const start=raw.byteOffset+((raw.readUInt32LE(0)+7)&~3)
        const idx=step===2?new Uint16Array(raw.buffer,start+at,n):new Uint32Array(raw.buffer,start+at,n)
        const vertices=part.attrs.POSITION[1]/3
        assert.ok(idx.every(i=>i<vertices))
        for(const key of part.slots){
          const slot=slots.get(key)
          extra+=(n-slot.count)*slot.instances/3
          slots.delete(key)
        }
      }
      assert.equal(extra,row.extra)
      total+=extra
    }
    assert.equal(total,triangles)
    assert.deepEqual([...pages].sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i))
  }else assert.equal(decoded,hash)
  for(const signature of [browser.hash,blender.hash,data.hash,sweep.digest,audit.hash,baked.hash,
    await sha(local(id+'.glb'))])assert.equal(signature,hash,id)
  assert.equal(await sha(local(id+'.png')),scene.png)
  assert.equal(await sha(local('Detail.png')),scene.detail)
  const blendHash=await sha(local(id+'.blend'))
  assert.ok((await stat(local(id+'.blend'))).size>1024)
  assert.equal(blender.cameras,1)
  assert.equal(blender.flat,0)
  assert.ok(blender.maxPositionErrorMetres<.0001)
  assert.equal(blender.packed,audit.embedded.length)
  assert.equal(data.views.length,1)
  assert.equal(data.id,id)
  assert.equal(browser.id,id)
  if(data.finish==='mineral-1'){
    const a=blender.lighting,b=browser.lighting
    assert.equal(a.finish,data.finish);assert.equal(b.finish,data.finish)
    if(data.sail){
      const orbit=await read(path.join(web,id+'-orbit.json'))
      assert.equal(orbit.hash,hash)
      assert.ok(orbit.changed>.1&&orbit.restored<1e-8)
      assert.deepEqual(orbit.errors,[])
      assert.deepEqual(blender.dimensions,[scene.width,scene.height])
      assert.ok(blender.cyclesSamples>0)
      assert.equal(b.lamps,data.lights.length)
      assert.equal(blender.halo,data.halo?.length)
      assert.equal(b.halo,blender.halo)
      if(data.gorgeMist){
        const {lamps,lobes,web}=data.gorgeMist
        assert.equal(id,'A01')
        assert.equal(blender.spray.lamps,lamps.length)
        assert.equal(blender.spray.lobes,lobes.length)
        assert.equal(blender.spray.total,data.halo.length-lamps.length+lobes.length)
        assert.ok(Math.abs(blender.villageSpecular-.048)<1e-5)
        if(baked.manifest){
          assert.equal(b.spray.samples,20)
          assert.equal(b.spray.lamps,lamps.length)
          assert.deepEqual(b.spray.parameters,web)
        }
      }
    }
    if(data.pigment){
      assert.equal(id,'A01')
      assert.equal(b.paintSize,baked.manifest?1024:2048)
      if(baked.manifest)assert.equal(b.nearPages,3)
      assert.ok(blender.pigment.vertices>0)
      assert.deepEqual(blender.pigment.covered,data.pigment.hits)
      assert.equal(blender.pigment.controlGeometry,data.pigment.controlGeometry)
      assert.equal(data.pigment.tiles.length,12)
      assert.ok(data.pigment.hits.every(count=>count>0&&count<=640*476))
    }
    if(data.sail||id==='A04'){
      assert.ok(blender.cloudVolume.bounces>=2)
      assert.equal(blender.cloudVolume.objects,b.cloudGrid.lobes)
      if(data.cloudDensity!==undefined){
        assert.equal(b.cloudDensity,data.cloudDensity)
        assert.ok(Math.abs(blender.cloudVolume.density-data.cloudDensity)<1e-6)
        assert.ok(Math.abs(b.cloudScale-(.52/b.cloudGrid.pitch)*(data.cloudDensity/.045))<1e-6)
        for(const mat of meta.materials){
          if(!['Azure','Glacier'].includes(mat.name))continue
          const base=mat.name==='Azure'?.39:.45
          assert.ok(Math.abs(mat.extras.specular-base*data.enamel.reflection)<1e-6)
          assert.ok(mat.pbrMetallicRoughness.roughnessFactor-mat.extras.variation>=data.enamel.roughnessFloor-1e-6)
        }
      }
      assert.ok(b.cloudGrid.occupied>0&&b.cloudGrid.dims.every(n=>n>1))
    }
    if(id==='A09'){
      assert.equal(b.bayLights,2)
      assert.equal(blender.bayBounce.length,b.bayLights)
    }
    assert.equal(a.look,data.sail?'AgX - Medium High Contrast':'AgX - Base Contrast')
    assert.deepEqual(a.surfaces,Object.keys(audit.materials).sort())
    assert.ok(Math.abs(a.exposure-data.exposure)<1e-5)
    assert.ok(Math.abs(Math.log2(b.exposure)-data.exposure-data.webEV)<1e-5)
    for(const sample of [a,b]){
      assert.ok(Math.abs(sample.bloom-data.bloom)<1e-5)
      assert.ok(Math.abs(sample.sunlight-data.energy)<1e-5)
    }
  }
  assert.ok(browser.cameras===1&&!browser.overflow&&!browser.lost)
  assert.deepEqual(browser.packages,[id])
  assert.deepEqual(browser.links,['./'+id+'/Detail.png','./'+id+'/'+id+'.png'])
  assert.deepEqual(browser.errors,[])
  assert.ok(browser.eyeDelta<1e-8&&browser.axisDelta<1e-8&&browser.fovDelta<1e-8)
  assert.equal(browser.aspect,scene.width/scene.height)
  assert.ok(Math.abs(browser.frame[0]-browser.aspect*browser.frame[1])<.1)
  for(const count of [browser.triangles,blender.triangles,data.triangles,sweep.tris,audit.triangles])assert.equal(count,triangles,id)
  assert.equal(sweep.failures,0)
  assert.equal(sweep.paths.length,data.sail?13:id==='A07'?11:10)
  if(data.sail){
    for(const label of ['Mainmast','Court','Bridge pier']){
      assert.ok(sweep.paths.some(test=>test.label===label&&test.truncated&&test.tests>0))
    }
  }
  for(const test of sweep.paths){
    assert.ok(test.length>.001)
    assert.ok(test.min===null||test.min>=sweep.radius-1e-5)
  }
  report.triangles+=triangles
  report.sweeps+=sweep.paths.length
  report.stopped+=sweep.stopped
  report.violations+=sweep.failures
  report.sourceCameras+=blender.cameras
  report.detailCrops+=3
  const navigation={tested:sweep.paths.length,stopped:sweep.stopped,violations:sweep.failures,radius:sweep.radius}
  report.scenes.push({scene,blendHash,blender,navigation,browser})
}
await writeFile(out,JSON.stringify(report,null,2)+'\n')
console.log(report.triangles,'triangles',report.sweeps,'paths',report.stopped,'stops',report.violations,'violations')
