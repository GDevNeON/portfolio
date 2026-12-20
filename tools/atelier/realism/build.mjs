import {build} from 'esbuild'
import {copyFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=path.dirname(fileURLToPath(import.meta.url))
const out=path.resolve(process.argv[2]||path.join(dir,'../../../../Worlds-3D/Realism'))
await mkdir(out,{recursive:true})
await build({entryPoints:[path.join(dir,'world.js')],outfile:path.join(out,'valley.js'),bundle:true,format:'iife',minify:true,legalComments:'inline'})
await copyFile(path.join(dir,'index.html'),path.join(out,'index.html'))
