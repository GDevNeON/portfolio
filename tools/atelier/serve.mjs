// Local-only review surface. Never expose a directory listing or project files.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const app = path.resolve(here, '../..')
const folder = path.resolve(process.argv[2] || '../Worlds-3D')
const port = Number(process.argv[3] || 4189)
const files = new Map([
  ['/', path.join(here,'index.html')],
  ['/orbit.js', path.join(here,'orbit.js')],
  ['/spectral.css', path.join(app,'src/foundation/styles/spectral.css')],
  ['/OrbitControls.js', path.join(app,'node_modules/three/examples/jsm/controls/OrbitControls.js')],
  ...['three.module.js','three.core.js'].map(name => ['/'+name, path.join(app,'node_modules/three/build',name)]),
])
const types = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.woff2':'font/woff2', '.png':'image/png', '.jpg':'image/jpeg', '.mesh':'application/octet-stream'}
const sources = JSON.parse(fs.readFileSync(path.join(app,'src/foundation/config/source-manifest.json'),'utf8')).sources
for (const {sourceId:id, filename} of sources) {
  for (const ext of ['.mesh','.mesh.json','.png','-rear.png','-side.png']) files.set('/'+id+ext, path.join(folder,id+ext))
  files.set('/'+id+'.jpg', path.join(app,'public/foundation/review/sources',filename))
  files.set('/detail/'+id+'.png',path.join(folder,'detail',id+'.png'))
}
const fonts = 'foundation/fonts/spectral'
for (const name of fs.readdirSync(path.join(app,'public',fonts))) {
  if (name.endsWith('.woff2')) files.set('/'+fonts+'/'+name,path.join(app,'public',fonts,name))
}
http.createServer((req,res) => {
  const request = req.url.split('?')[0]
  const file = files.get(request)
  if (req.headers.host !== '127.0.0.1:'+port || !['GET','HEAD'].includes(req.method) || !file) {
    res.writeHead(404).end()
    return
  }
  fs.stat(file,(error,stat) => {
    if (error || !stat.isFile()) return res.writeHead(404).end()
    res.writeHead(200, {'Content-Type':types[path.extname(file)],'Content-Length':stat.size,
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'})
    if (req.method === 'HEAD') return res.end()
    const stream=fs.createReadStream(file)
    stream.on('error',()=>res.destroy())
    res.on('close',()=>stream.destroy())
    stream.pipe(res)
  })
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'))
