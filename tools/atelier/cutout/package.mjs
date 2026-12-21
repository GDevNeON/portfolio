// The local review package is intentionally independent of the site build.
import { copyFileSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const here=fileURLToPath(new URL('.',import.meta.url))
const root=resolve(here,'../../../..')
const out=resolve(process.argv[2])
assert(existsSync(join(out,'relief.js')))
for(const f of ['index.html','cutout.css','relief-view.js','controls.js']) copyFileSync(join(here,f),join(out,f))
for(const f of ['spectral.css','OFL.txt']) copyFileSync(join(root,'Worlds-3D/A01-Spindrift-Review',f),join(out,f))
copyFileSync(join(root,'portfolio-planning/sketches/resources/young-qin-10re.jpg'),join(out,'Original.jpg'))
