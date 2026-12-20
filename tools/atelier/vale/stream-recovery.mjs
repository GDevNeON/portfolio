// Replay over a local HTTP origin with a broken checksum and a missing
// chunk. Exercise fallback and release without altering the review files.
import {chromium} from 'playwright'
import {browserPath} from '../../../scripts/foundation-paths.mjs'
import assert from 'node:assert/strict'
import {writeFile,readFile} from 'node:fs/promises'
import path from 'node:path'
const [root,out]=process.argv.slice(2)
const browser=await chromium.launch({headless:true,executablePath:browserPath(),args:['--disable-background-networking','--no-first-run','--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({viewport:{width:1280,height:700}})
  const broken=[],caught=[],errors=[]
  let delayed=false,release,signal
  const gate=new Promise(resolve=>{release=resolve})
  const arrived=new Promise(resolve=>{signal=resolve})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='warning'&&m.text().includes('Using resident LOD'))caught.push(m.text())})
  await p.route('**/*',async route=>{
    const url=new URL(route.request().url())
    const file=url.pathname.slice(1)
    if(url.origin!=='http://localhost'||!(/^(index\.html|spectral\.css|viewer\.js|A01\/(data|chunks\/(mesh|paint)-\d+)\.js)$/.test(file)))return route.abort()
    if(file.includes('/chunks/')&&broken.length<2){
      broken.push(file)
      if(broken.length===1)return route.fulfill({status:404,body:''})
      const id=path.basename(file,'.js')
      const data=await readFile(path.join(root,file),'utf8')
      const [source,other]=JSON.parse('['+data.slice(data.indexOf('(')+1,data.lastIndexOf(')'))+']')
      assert.equal(source,id)
      const {gunzipSync,gzipSync}=await import('node:zlib')
      const buf=gunzipSync(Buffer.from(other,'base64'))
      buf[buf.length-1]^=1
      return route.fulfill({contentType:'application/javascript',body:'globalThis.valePage("'+id+'","'+gzipSync(buf).toString('base64')+'");'})
    }
    if(!delayed&&file.includes('chunks/paint-')){
      delayed=true
      signal()
      await gate
    }
    await route.fulfill({path:path.join(root,file)})
  })
  await p.goto('http://localhost/index.html',{timeout:90000})
  await p.waitForFunction(()=>document.querySelector('canvas').dataset.ready==='A01'&&!globalThis.riverStudy.stream.stats.busy,null,{timeout:120000})
  const canvas=p.locator('canvas')
  const state=await p.evaluate(()=>globalThis.riverStudy.stream.stats)
  assert.equal(state.errors,2)
  assert.equal(caught.length,2)
  assert.ok(caught.some(w=>w.includes('checksum')))
  await p.locator('#clay').click()
  await p.locator('#clay').click()
  const box=await canvas.boundingBox()
  await p.mouse.move(box.x+box.width*.127,box.y+box.height*.601)
  await p.mouse.wheel(0,-2050)
  await Promise.race([arrived,p.waitForTimeout(10000)])
  assert.ok(delayed)
  await p.locator('#reset').click()
  await p.mouse.move(640,350)
  await p.mouse.wheel(0,2600)
  await p.waitForFunction(()=>globalThis.riverStudy.camera.position.z>180)
  release()
  await p.waitForFunction(()=>!globalThis.riverStudy.stream.stats.busy&&!globalThis.riverStudy.stream.stats.resident.length,null,{timeout:30000})
  const far=await p.evaluate(()=>globalThis.riverStudy.stream.stats)
  assert.ok(far.discarded>0)
  assert.equal(far.errors,2)
  const lost=await canvas.evaluate(c=>c.getContext('webgl2').isContextLost())
  assert.equal(lost,false)
  assert.deepEqual(errors,[])
  await writeFile(out,JSON.stringify({broken,caught,state,far,lost,errors},null,2)+'\n')
  console.log(caught)
}finally{await browser.close()}
