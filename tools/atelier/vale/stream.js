import * as T from 'three'
import {navigation} from '../river/motion.js'

// file:// and HTTP use the same individually addressable, compressed assets.
// No chunk scripts are linked by the page or prefetched by the browser.
export async function inflate(gzip,hash){
  const bin=Uint8Array.fromBase64?Uint8Array.fromBase64(gzip):Uint8Array.from(atob(gzip),c=>c.charCodeAt(0))
  const buffer=await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('')
  if(hash!==sha)throw Error('Unexpected geometry or texture checksum')
  return buffer
}
const pending=new Map()
function readChunk(row){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='./A01/chunks/'+row.id+'.js'
    let data
    globalThis.valePage=(id,value)=>pending.get(id)?.(value)
    pending.set(row.id,value=>{data=value})
    const close=()=>{
      pending.delete(row.id)
      script.remove()
      if(!pending.size)delete globalThis.valePage
      if(data)resolve(inflate(data,row.hash))
      else reject(Error('Missing district '+row.id))
    }
    script.onerror=script.onload=close
    document.head.append(script)
  })
}
function geometryBlock(buffer,slots){
  const size=new DataView(buffer).getUint32(0,true),base=(size+7)&~3
  const layout=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size)))
  const names={POSITION:'position',NORMAL:'normal',COLOR_0:'color',TEXCOORD_0:'uv'}
  const next=[]
  for(const {index:[offset,length,stride],attrs,slots:ids} of layout){
    const g=new T.BufferGeometry()
    for(const [key,[at,n,,width]] of Object.entries(attrs)){
      g.setAttribute(names[key],new T.BufferAttribute(new Float32Array(buffer,base+at,n),width))
    }
    const C=stride===2?Uint16Array:Uint32Array
    g.setIndex(new T.BufferAttribute(new C(buffer,base+offset,length),1))
    g.computeBoundingBox();g.computeBoundingSphere()
    for(const id of ids){
      const o=slots.get(id)
      if(!o)throw Error('Unknown mesh slot '+id)
      next.push([o,g,o.geometry])
    }
  }
  return next
}
const layers=3,tw=1280,th=952
export function pagePool(){
  const texture=new T.DataArrayTexture(new Uint8Array(tw*th*layers*4),tw,th,layers)
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.needsUpdate=true
  return {texture,indices:new Float32Array(12).fill(-1)}
}
// Keep coarse geometry in place until the entire replacement is validated.
// LOD swaps preserve node identity, materials, instance buffers and clay mode.
export function streamScene(rows,meshes,pool,motion,limits){
  const slots=new Map(meshes.map(o=>[o.userData.slot,o]))
  const windborne=meshes.reduce((n,o)=>n+(o.userData.windborne?o.count:0),0)
  const active=new Map(),loading=new Set(),failed=new Set()
  // Never cull landmarks or seam-bearing terrain/water by distance. Only
  // small, isolated decoration batches can fall below the projected cutoff.
  const decorations=[]
  for(const obj of meshes){
    if(!['Grass','Copper','Foam','Timber','Leaves','Bark'].includes(obj.material.name))continue
    const bounds=obj.isInstancedMesh?obj:obj.geometry
    if(!bounds.boundingSphere)bounds.computeBoundingSphere()
    const sphere=bounds.boundingSphere
    if(!sphere||sphere.radius>7)continue
    const distance=Math.max(68,Math.min(245,sphere.radius*165))
    decorations.push({obj,centre:sphere.center.clone(),distance})
  }
  const frustum=new T.Frustum(),pv=new T.Matrix4(),probe=new T.Vector3()
  const metrics={fetched:0,evicted:0,peak:0,errors:0,bytes:0,peakLoads:0,discarded:0}
  const maxCells=6,maxExtra=1100000
  let culled=0,wanted=new Set(),queue=[],redraw=()=>{},timer,scheduled=false
  for(const row of rows)if(row.bounds)row.box=new T.Box3(new T.Vector3(...row.bounds.slice(0,3)),new T.Vector3(...row.bounds.slice(3)))
  function swap(o,g){
    o.geometry=g
    if(o.isInstancedMesh){o.boundingBox=null;o.computeBoundingSphere()}
  }
  function retire(row){
    const state=active.get(row)
    if(row.box){
      for(const [o,,coarse] of state.items)swap(o,coarse)
      for(const g of new Set(state.items.map(([,g])=>g)))g.dispose()
    }else{
      // Reuse a fixed texture array. The next page overwrites the released
      // layer. No hidden high-resolution copy is kept for evicted regions.
      const start=state.layer*tw*th*4
      pool.texture.image.data.fill(0,start,start+tw*th*4)
      pool.texture.addLayerUpdate(state.layer)
      pool.texture.needsUpdate=true
      pool.indices[row.page]=-1
    }
    active.delete(row);metrics.evicted++
  }
  function install(row,buffer){
    if(row.box){
      const items=geometryBlock(buffer,slots)
      const extra=items.reduce((n,[o,g,old])=>n+(g.index.count-old.index.count)*(o.count??1)/3,0)
      if(extra!==row.extra)throw Error('Wrong LOD0 count')
      for(const [o,g] of items)swap(o,g)
      active.set(row,{items,collider:navigation(items.map(([o])=>o),limits)})
    }else{
      const layer=[0,1,2].find(n=>!pool.indices.includes(n))
      if(layer===undefined||buffer.byteLength!==tw*th*4)throw Error('Invalid texture page')
      pool.texture.image.data.set(new Uint8Array(buffer),layer*tw*th*4)
      pool.texture.addLayerUpdate(layer)
      pool.texture.needsUpdate=true
      pool.indices[row.page]=layer
      active.set(row,{layer})
    }
    metrics.peak=Math.max(metrics.peak,active.size)
  }
  // Test the full near mesh in addition to the conservative resident proxy.
  motion.extra=()=>Array.from(active.values(),v=>v.collider).filter(Boolean)
  function pump(){
    while(loading.size<2&&queue.length){
      const row=queue.shift()
      if(active.has(row)||loading.has(row)||failed.has(row))continue
      loading.add(row)
      metrics.peakLoads=Math.max(metrics.peakLoads,loading.size)
      readChunk(row).then(buffer=>{
        metrics.fetched++;metrics.bytes+=row.bytes
        if(!wanted.has(row))metrics.discarded++
        else{
          install(row,buffer)
          redraw(!!row.box)
        }
      }).catch(err=>{
        failed.add(row);metrics.errors++
        console.warn('Using resident LOD',row.id,err.message)
      }).finally(()=>{loading.delete(row);pump()})
    }
  }
  function choose(camera,reset,range,focus){
    scheduled=false
    camera.updateMatrixWorld()
    pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(pv)
    const ranked=[],eye=camera.position
    let focusPage=null,focusRank=Infinity
    let changed=false
    culled=0
    for(const {obj,centre,distance} of decorations){
      const d=centre.distanceTo(eye)
      const visible=d<distance*(!reset&&obj.visible?1.1:1)&&
        (!obj.userData.windborne||d>(obj.visible?6.8:7.6))
      if(visible!==obj.visible){obj.visible=visible;changed=true}
      if(!visible)culled++
    }
    if(changed)redraw(true)
    for(const row of rows){
      if(failed.has(row))continue
      const retain=!reset&&(active.has(row)||loading.has(row))
      // A very wide orbit can skim a large, mostly off-screen terrain box.
      // Coarse ground is sufficient at this framing even inside its AABB.
      if(range>(retain?160:140))continue
      if(row.box){
        const d=row.box.distanceToPoint(eye)
        if(d>(retain?46:35)||!frustum.intersectsBox(row.box))continue
        // Trees in the eastern garden share a district with outlying
        // rocks. Refine a dense canopy only near its projected centre.
        if(row.extra>300000){
          const centre=row.box.getCenter(probe)
          if(centre.distanceTo(eye)>(retain?58:49))continue
          centre.applyMatrix4(pv)
          if(Math.abs(centre.x)>1.24||Math.abs(centre.y)>1.55||centre.z>1)continue
        }
        // Large off-axis bounds are lower priority than the sector underfoot.
        ranked.push([d-(retain?6:0),row])
      }else{
        let best=Infinity,hits=0,under=Infinity,close=0
        const samples=row.samples
        for(let i=0;i<samples.length;i+=4){
          probe.fromArray(samples,i).applyMatrix4(camera.matrixWorldInverse)
          const ratio=-probe.z/samples[i+3]
          if(ratio<=0||ratio>(focus?.915:retain?.87:.74))continue
          probe.applyMatrix4(camera.projectionMatrix)
          if(Math.abs(probe.x)>1.04||Math.abs(probe.y)>1.08||Math.abs(probe.z)>1)continue
          // Count nearby probes rather than trusting a lone leaf. Reserve
          // at most one of the existing layers, never an extra allocation.
          if(focus){
            const x=(probe.x-focus.x)*camera.aspect,y=probe.y-focus.y
            const d=x*x+y*y
            if(d<.0529){
              under=Math.min(under,d+.018*ratio)
              close++
            }
          }
          if(ratio>(retain?.87:.74))continue
          best=Math.min(best,ratio+.26*Math.hypot(probe.x,probe.y));hits++
        }
        if(close>=3&&under<focusRank){focusRank=under;focusPage=row}
        if(hits>=2)ranked.push([best*24-(retain?3:0),row])
      }
    }
    if(focusPage){
      const rankedPage=ranked.find(([,item])=>item===focusPage)
      if(rankedPage)rankedPage[0]=-8
      else ranked.push([-8,focusPage])
    }
    const selected=[]
    let cells=0,pages=0,extra=0
    for(const [,row] of ranked.sort(([a],[b])=>a-b)){
      if(row.box){
        if(cells>=maxCells||extra+row.extra>maxExtra)continue
        cells++;extra+=row.extra
      }else if(++pages>layers)continue
      selected.push(row)
    }
    wanted=new Set(selected)
    for(const row of active.keys())if(!wanted.has(row)){retire(row);redraw(!!row.box)}
    queue=selected.filter(row=>!active.has(row)&&!loading.has(row))
    pump()
  }
  return {
    update(camera,range,request,reset=false,focus=null){
      redraw=request
      clearTimeout(timer)
      scheduled=true
      // Discard a superseded queue immediately, even before debounce ends.
      wanted=new Set()
      queue=[]
      // Avoid dispatching downloads for districts crossed during a gesture.
      timer=setTimeout(()=>choose(camera,reset,range,focus),135)
    },
    get stats(){
      const resident=[...active.keys()]
      return {...metrics,culled,triangles:resident.reduce((n,r)=>n+(r.extra||0),0),
        windborne,resident:resident.map(r=>r.id),busy:scheduled||queue.length>0||loading.size>0,
        maxCells,maxExtra,layers,total:rows.length}
    }
  }
}
