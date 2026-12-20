import {build} from 'esbuild'
import {readFile,writeFile,access} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=path.dirname(fileURLToPath(import.meta.url))
const out=path.resolve(process.argv[2])
const glb=await readFile(path.join(out,'River.glb'))
const hash=createHash('sha256').update(glb).digest('hex')
const data=JSON.parse(await readFile(path.join(out,'geometry.json'),'utf8'))
if(data.hash!==hash)throw Error('Invalid GLB hash')
const views=[]
for(const view of data.views){
  try{await access(path.join(out,String(view.n).padStart(4,'0')+'.png'));views.push(view.n)}catch{ /* unrendered probe */ }
}
if(!views.length)throw Error('Render Cycles cameras before packing.')
const gzip=gzipSync(glb,{level:2}).toString('base64')
await writeFile(path.join(out,'river-data.js'),'globalThis.riverPackage='+JSON.stringify({hash,gzip,views})+';\n')
await build({entryPoints:[path.join(dir,'viewer.js')],outfile:path.join(out,'valley.js'),bundle:true,format:'iife',minify:true,legalComments:'inline'})
const app=path.join(dir,'../../..')
let css=await readFile(path.join(app,'src/foundation/styles/spectral.css'),'utf8')
for(const [,url] of css.matchAll(/url\('(\/foundation\/fonts\/spectral\/[^']+)'\)/g)){
  const font=await readFile(path.join(app,'public',url))
  css=css.replace(url,'data:font/woff2;base64,'+font.toString('base64'))
}
await writeFile(path.join(out,'spectral.css'),css)
await writeFile(path.join(out,'OFL.txt'),await readFile(path.join(app,'public/foundation/fonts/spectral/OFL.txt')))
const template=(await readFile(path.join(dir,'../realism/index.html'),'utf8')).replace('../offline/spectral.css','./spectral.css')
await writeFile(path.join(out,'index.html'),template
  .replaceAll('Thử camera qua cầu','Ven sông')
  .replace('</style>',`
    button[aria-pressed="true"]{background:#e4bb77;color:#24211d}
    #cycles{color:#e4bb77;display:flex;align-items:center;min-height:48px;min-width:7em}
    @media(max-width:990px){
      footer{gap:6px 9px;font-size:16px}button{min-width:0;padding:4px 9px}
      strong{flex-basis:auto}input{order:5;flex-basis:100%}
      #cycles{order:4;min-width:0;margin-left:auto}
    }
    @media(max-width:640px){
      strong{flex-basis:45%}output{order:0}button{order:2;flex:auto}
      #cycles{order:1;min-width:6.5em;justify-content:end}
      footer{padding:6px 10px;gap:3px 6px}input{margin:0}
    }
    @media(max-width:390px){strong{flex-basis:30%}button{padding-inline:5px}}
  </style>`)
  .replace('<button id="reset">',`<button id="rear" aria-pressed="false" title="Quay 180° tại vị trí trên đường bay">Nhìn sau</button>
    <button id="clay" aria-pressed="false" title="Tắt màu và vân trên vật thể">Khối</button>
    <a id="cycles" target="_blank" rel="noopener" title="Mở ảnh Cycles gần nhất theo hướng nhìn ban đầu">Cycles</a><button id="reset">`)
  .replace('<script src="./valley.js">','<script src="./river-data.js"></script><script src="./valley.js">'))
console.log('Offline GLB',hash,gzip.length,views)
