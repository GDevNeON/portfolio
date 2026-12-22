// Build the double-clickable viewer beside the local .mesh and Cycles files.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'

const here = path.dirname(fileURLToPath(import.meta.url))
const app = path.resolve(here, '../..')
const root = path.resolve(process.argv[2] || path.join(app, '../Worlds-3D'))
const edition = /^--atelier-a0[1-9]$/.test(process.argv[3]) ? process.argv[3].slice(-3).toUpperCase() : undefined
const mira = edition && process.argv.includes('--mira')
const hyWorld = edition && process.argv.includes('--hy-world')
assert.ok(!(mira && hyWorld), 'Choose one scene edition')
const title = ({A01:'Thung lũng hoàng kim',A02:'Hang pha lê muối',A03:'Gió trên vực',A04:'Bờ biển',
  A05:'Khách qua thung lũng',A06:'Người bảo hộ',A07:'Thành phố trên mây',A08:'Quỹ đạo pha lê',A09:'Thành cổ giữa trời'})[edition]
const out = path.join(root, 'offline')
const sha = data => createHash('sha256').update(data).digest('hex')
const sources = JSON.parse(await readFile(path.join(app, 'src/foundation/config/source-manifest.json'), 'utf8')).sources
assert.equal(new Set(sources.map(row => row.sourceId)).size, 9)
await mkdir(out, { recursive: true })
for (const {sourceId:id, filename, sha256} of sources) {
  if (edition && id !== edition) continue
  assert.match(id, /^A0[1-9]$/)
  const descriptor = JSON.parse(await readFile(path.join(root, id+'.mesh.json'), 'utf8'))
  if (edition) assert.deepEqual(Object.keys(descriptor.cameras), ['front','offset'])
  const bytes = await readFile(path.join(root, id+'.mesh'))
  const jpg = await readFile(path.join(app, 'public/foundation/review/sources', filename))
  assert.equal(sha(jpg), sha256)
  assert.equal(descriptor.scene, id)
  assert.equal(bytes.length, descriptor.bytes)
  assert.equal(sha(bytes), descriptor.geometryHash)
  const gzip = gzipSync(bytes, {level: 2}).toString('base64')
  await writeFile(path.join(out, id+'.js'), 'globalThis.atelierScene='+JSON.stringify({descriptor,gzip})+';\n')
  await writeFile(path.join(out, id+'.jpg'), jpg)
  console.log(id, bytes.length, descriptor.geometryHash)
}

let css = await readFile(path.join(app,'src/foundation/styles/spectral.css'), 'utf8')
for (const [,url] of css.matchAll(/url\('(\/foundation\/fonts\/spectral\/[^']+)'\)/g)) {
  const font = await readFile(path.join(app,'public',url))
  css = css.replace(url, 'data:font/woff2;base64,'+font.toString('base64'))
}
await writeFile(path.join(out, 'spectral.css'), css)
await build({
  entryPoints:[path.join(here,'orbit.js')], outfile:path.join(out,'viewer.js'),
  bundle:true, format:'iife', platform:'browser', minify:true, legalComments:'inline',
})
let template = await readFile(path.join(here,'index.html'), 'utf8')
if (edition) {
  template = template.replace('<html lang="vi">','<html lang="vi" data-atelier="'+edition+'">')
    .replace(/Không gian 3D/g,(mira ? 'Mira · ' : hyWorld ? 'HY-World · ' : 'Atelier · ')+title)
    .replace(/<select [^>]*id="scene">[^]*?<\/select>/, '<span id="scene">'+edition+'</span>')
    .replace('data-angle="side"', 'data-angle="offset"').replace('Góc bên','Góc lệch')
    .replace(/<button data-angle="rear"[^<]+<\/button>/, '')
    .replace('Chi tiết 2×','So 12 ô')
    .replace(/location\.protocol === 'file:'/g,'true')
    .replace('Xem ánh sáng đầy đủ trong bản Cycles.', 'Ánh sáng gốc trong bản Cycles.')
    .replace('Mở Xem-3D.cmd trong Worlds-3D rồi vào http://127.0.0.1:4189/', 'Kiểm tra thư mục offline cạnh index.html.')
  assert.ok(template.includes('data-angle="offset"') && !template.includes('data-angle="rear"'))
}
assert.ok(template.includes("base.href = '../../../Worlds-3D/'"))
await writeFile(path.join(root,'index.html'),template.replace("base.href = '../../../Worlds-3D/'", "base.href = './'"))
console.log('Local viewer ready:',path.join(root,'index.html'))
