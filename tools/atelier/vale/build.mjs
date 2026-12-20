import {build} from 'esbuild'
import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const dir=path.dirname(fileURLToPath(import.meta.url)),app=path.join(dir,'../../..')
const out=path.resolve(process.argv[2])
const sources=JSON.parse(await readFile(path.join(app,'src/foundation/config/source-manifest.json'),'utf8')).sources
const sha=data=>createHash('sha256').update(data).digest('hex')
const records=[]
const json=async file=>JSON.parse(await readFile(file,'utf8'))
await mkdir(out,{recursive:true})
const stream=process.argv[3]==='--stream'
for(const folder of process.argv.slice(stream?4:3)){
  const data=await json(path.join(folder,'geometry.json'))
  const proof=await json(path.join(folder,'reopen.json'))
  const sweep=await json(path.join(folder,'sweep.json'))
  const {id,title,hash,triangles,aspect}=data
  assert.equal(sweep.digest,hash)
  assert.equal(sweep.tris,triangles)
  assert.equal(sweep.failures,0)
  assert.equal(sweep.paths.length,data.sail?13:id==='A07'?11:10)
  const detail=await readFile(path.join(folder,'Detail.png'))
  assert.deepEqual([detail.readUInt32BE(16),detail.readUInt32BE(20)],[1240,1440])
  assert.match(id,/^A0[1-9]$/)
  assert.ok(!records.find(s=>s.id===id))
  const source=sources.find(o=>o.sourceId===id)
  const dst=path.join(out,id)
  assert.notEqual(path.resolve(folder),dst)
  assert.equal(proof.hash,hash)
  assert.equal(proof.flat,0)
  assert.equal(proof.cameras,1)
  assert.equal(proof.triangles,triangles)
  assert.equal(proof.packed,data.images)
  assert.equal(data.views.length,1)
  const png=await readFile(path.join(folder,id+'.png'))
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20)
  assert.deepEqual([width,height],[source.width,source.height])
  assert.equal(aspect,width/height)
  const glb=await readFile(path.join(folder,id+'.glb'))
  assert.equal(sha(glb),hash)
  await mkdir(dst,{recursive:true})
  for(const file of [id+'.glb',id+'.blend',id+'.png','geometry.json','reopen.json','sweep.json','Detail.png']){
    await copyFile(path.join(folder,file),path.join(dst,file))
  }
  if(stream&&id==='A01'){
    const {districtPackage}=await import('./districts.mjs')
    await districtPackage(glb,folder,dst)
  }else{
    const gzip=gzipSync(glb,{level:2}).toString('base64')
    await writeFile(path.join(dst,'data.js'),'globalThis.riverPackage='+JSON.stringify({hash,gzip,views:[0]})+';\n')
  }
  records.push({id,title,source:source.filename,width,height,hash,triangles,png:sha(png),detail:sha(detail),packed:proof.packed})
  console.log(id,triangles,hash)
}
records.sort((a,b)=>a.id.localeCompare(b.id))
assert.ok(records.length)
await writeFile(path.join(out,'index.json'),JSON.stringify(records,null,2)+'\n')
await build({entryPoints:[path.join(dir,'../river/viewer.js')],outfile:path.join(out,'viewer.js'),bundle:true,format:'iife',minify:true,legalComments:'inline'})
let css=await readFile(path.join(app,'src/foundation/styles/spectral.css'),'utf8')
for(const [,url] of css.matchAll(/url\('(\/foundation\/fonts\/spectral\/[^']+)'\)/g)){
  const font=await readFile(path.join(app,'public',url))
  css=css.replace(url,'data:font/woff2;base64,'+font.toString('base64'))
}
await writeFile(path.join(out,'spectral.css'),css)
await copyFile(path.join(app,'public/foundation/fonts/spectral/OFL.txt'),path.join(out,'OFL.txt'))
const template=await readFile(path.join(dir,'index.html'),'utf8')
const options=records.map(({id,title})=>'<option value="'+id+'">'+id+' · '+title+'</option>').join('\n')
await writeFile(path.join(out,'index.html'),template.replace('<!-- options -->',options))
