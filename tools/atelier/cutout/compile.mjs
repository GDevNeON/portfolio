// Local A01 compiler. Source files remain read-only. Run after survey.py.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { browserPath } from '../../../scripts/foundation-paths.mjs'
import { planes } from './contours.mjs'
import { trace } from './mattes.mjs'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const work = resolve(process.argv[2])
const out = resolve(process.argv[3])
const traits = JSON.parse(readFileSync(join(work,'atelier.json')))
const mesh = readFileSync(join(work,'atelier.bin'))
const sha = data => createHash('sha256').update(data).digest('hex')
const art = readFileSync(join(root,'portfolio-planning/sketches/resources/young-qin-10re.jpg'))
assert.equal(sha(art),'90a674b1fe09c69cbb61380ec76120ab87a2ea0cb6f0b7b8115cd49904bcd29b')
const {width:W,height:H,focal} = traits
const N = W*H, clip=(n,lo,hi)=>Math.max(lo,Math.min(n,hi))
mkdirSync(join(work,'uv'),{recursive:true})
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:browserPath()})
const {source,owner,west}=await (async()=>{
  try {
    const page=await browser.newPage()
    const result=await page.evaluate(trace,{url:'data:image/jpeg;base64,'+art.toString('base64'),planes})
    return {source:Buffer.from(result.source,'base64'),owner:Buffer.from(result.owner,'base64'),west:Buffer.from(result.west,'base64')}
  } finally { await browser.close() }
})()
assert.equal(owner.length,N)
assert.equal(source.length,4*N)

function png(w,h,data) {
  function chunk(name,payload) {
    const b=Buffer.alloc(12+payload.length)
    b.writeUInt32BE(payload.length)
    b.write(name,4)
    payload.copy(b,8)
    b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4)
    return b
  }
  const head=Buffer.alloc(13)
  head.writeUInt32BE(w)
  head.writeUInt32BE(h,4)
  head[8]=8
  head[9]=6
  const raw=Buffer.alloc(h*(1+w*4))
  for(let y=0;y<h;y++) {
    const p=y*(1+w*4)
    raw[p]=1
    for(let k=0;k<w*4;k++) {
      const i=y*w*4+k
      raw[p+1+k]=data[i]-(k>=4?data[i-4]:0)
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),
    chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}

// The nearest original triangle of each group supplies its reciprocal depth.
// Rasterize again per group so a bough cannot flatten the tower below it.
function ranges(ids) {
  const depth=new Float32Array(N)
  let triangles=0
  for(const key of ids) {
    const g=traits.groups.find(v=>v.id===key)
    const p=new Float32Array(mesh.buffer,mesh.byteOffset+g.offset,3*g.vertices)
    const t=new Uint32Array(mesh.buffer,p.byteOffset+12*g.vertices,3*g.triangles)
    triangles+=g.triangles
    for(let k=0;k<t.length;k+=3){
      const a=t[k]*3,b=t[k+1]*3,c=t[k+2]*3
      const x=p[a],y=p[a+1],xb=p[b],yb=p[b+1],xc=p[c],yc=p[c+1]
      const l=Math.max(0,Math.ceil(Math.min(x,xb,xc)-.5)), r=Math.min(W-1,Math.floor(Math.max(x,xb,xc)-.5))
      const top=Math.max(0,Math.ceil(Math.min(y,yb,yc)-.5)), bot=Math.min(H-1,Math.floor(Math.max(y,yb,yc)-.5))
      if(l>r||top>bot||Math.min(p[a+2],p[b+2],p[c+2])<=0) continue
      const det=(xb-x)*(yc-y)-(xc-x)*(yb-y)
      if(Math.abs(det)<1e-6) continue
      const dx=(yc-y)/det,dy=(x-xc)/det,ex=(y-yb)/det,ey=(xb-x)/det
      const d=1/p[a+2],db=1/p[b+2]-d,dc=1/p[c+2]-d
      for(let j=top;j<=bot;j++){
        let u=(l+.5-x)*dx+(j+.5-y)*dy, v=(l+.5-x)*ex+(j+.5-y)*ey
        for(let i=l;i<=r;i++,u+=dx,v+=ex) {
          if(u<0||v<0||u+v>1) continue
          const pos=j*W+i
          depth[pos]=Math.max(depth[pos],d+u*db+v*dc)
        }
      }
    }
  }
  return {depth,triangles}
}

// Bounded camera travel allows a finite overlap behind each silhouette.
// Extend UVs into occlusions only. Never duplicate a foreground pixel in
// the layer behind it or change a sample visible from the source camera.
function support(layer) {
  const distance=new Uint16Array(N).fill(65535), nearest=new Int32Array(N).fill(-1)
  let l=W,t=H,r=-1,b=-1, visible=0
  for(let k=0;k<N;k++) if(owner[k]===layer) {
    distance[k]=0
    nearest[k]=k
    const x=k%W,y=(k/W)|0
    l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y)
    visible++
  }
  assert(visible>0)
  function check(k,n,x,y) {
    const q=nearest[n]
    if(q<0) return
    const d=(x-q%W)**2+(y-((q/W)|0))**2
    if(d<distance[k]) { distance[k]=d;nearest[k]=q }
  }
  const pad=36
  const x0=Math.max(l-pad,0),x1=Math.min(r+pad,W-1)
  const y0=Math.max(t-pad,0),y1=Math.min(b+pad,H-1)
  for(const s of [1,-1]) {
    for(let y=s>0?y0:y1;y>=y0&&y<=y1;y+=s) {
      for(let x=s>0?x0:x1;x>=x0&&x<=x1;x+=s){
        const k=W*y+x
        if(!distance[k]) continue
        const hx=x-s>=x0&&x-s<=x1
        if(hx) check(k,k-s,x,y)
        if(y-s<y0||y-s>y1) continue
        check(k,k-W*s,x,y)
        if(hx) check(k,k-W*s-s,x,y)
        if(x+s>=x0&&x+s<=x1) check(k,k-W*s+s,x,y)
      }
    }
  }
  const left=x0===0?-32:x0,top=y0===0?-13:y0
  const width=(x1===W-1?W+32:x1+1)-left,height=(y1===H-1?H+13:y1+1)-top
  const data=Buffer.alloc(width*height*4)
  // Summed colours for hidden texels. Only same-surface samples contribute.
  // A larger footprint behind wider silhouettes avoids echoing rigging or
  // leaves in the scenery revealed by the moving camera.
  const stride=x1-x0+2
  const sums=new Int32Array(4*stride*(y1-y0+2))
  for(let y=y0;y<=y1;y++){
    let r=0,g=0,b=0,n=0
    for(let x=x0;x<=x1;x++){
      const k=W*y+x
      if(owner[k]===layer) {
        n++;r+=source[k*4];g+=source[k*4+1];b+=source[k*4+2]
      }
      const t=4*(stride*(y-y0+1)+x-x0+1),u=t-4*stride
      sums[t]=sums[u]+n
      sums[t+1]=sums[u+1]+r
      sums[t+2]=sums[u+2]+g
      sums[t+3]=sums[u+3]+b
    }
  }
  function extend(x,y,d,pos){
    const radius=Math.ceil(d*1.22)+3
    const xlo=Math.max(x-radius,x0)-x0,xhi=Math.min(x+radius,x1)-x0+1
    const ylo=(Math.max(y-radius,y0)-y0)*stride,yhi=(Math.min(y+radius,y1)-y0+1)*stride
    const a=4*(xlo+ylo),b=4*(xhi+ylo),c=4*(xlo+yhi),e=4*(xhi+yhi)
    const count=sums[e]+sums[a]-sums[b]-sums[c]
    if(count===0)return
    for(let i=1;i<=3;i++){
      const value=(sums[e+i]+sums[a+i]-sums[b+i]-sums[c+i])/count
      const factor=layer===0 ? .97 : .78
      data[pos+i-1]=Math.round(data[pos+i-1]*(1-factor)+value*factor)
    }
  }
  let extended=0
  for(let row=0;row<height;row++) for(let col=0;col<width;col++) {
    const u=col+left,v=row+top
    const x=clip(u<0&&v>316&&v<360?-u:u,0,W-1)
    const y=clip(u<0&&v>316&&v<360?Math.round(v+u*.68):v,0,H-1)
    const k=y*W+x
    if(owner[k]<layer||distance[k]>pad**2||nearest[k]<0)continue
    if(owner[k]===16&&layer===4&&!west[k])continue
    const travel=5+focal*1.05*(1/planes[owner[k]][2]-1/planes[layer][3])
    if(distance[k]>travel*travel)continue
    const dst=(row*width+col)*4
    const q=nearest[k],xx=q%W,yy=(q/W)|0
    let sample=q
    if(k!==q) {
      extended++
      // Mirror into valid texels on the same object. Taper steep folds
      // to short border samples for narrow cables, sprays and open arches.
      for(const a of [.85,.5,.25,.125]){
        const tx=clip(Math.round(xx+(xx-u)*a),0,W-1),ty=clip(Math.round(yy+(yy-v)*a),0,H-1)
        if(owner[ty*W+tx]===layer){ sample=ty*W+tx;break }
      }
    }
    data.writeUInt32LE(source.readUInt32LE(sample*4),dst)
    if(k!==q) extend(x,y,Math.sqrt(distance[k]),dst)
  }
  return {left,top,width,height,visible,extended,data}
}

function surface(box,depth,near,far) {
  const {left,top,width,height}=box
  const step=14, cols=Math.ceil(width/step),rows=Math.ceil(height/step)
  const values=[]
  let hits=0
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const x=clip(Math.round(left+width*i/cols),0,W-1)
    const y=clip(Math.round(top+height*j/rows),0,H-1)
    let weight=0,total=0
    for(let v=Math.max(0,y-35);v<=Math.min(y+35,H-1);v+=2)
      for(let u=Math.max(0,x-35);u<=Math.min(x+35,W-1);u+=2){
        const z=depth[v*W+u]
        if(!z)continue
        const a=(36-Math.abs(u-x))*(36-Math.abs(v-y))
        total+=clip(z,1/far,1/near)*a; weight+=a
      }
    if(weight)hits++
    const prior=0.5/near+0.5/far
    values.push(Math.round(1000*(weight+59000)/(total+59000*prior))/1000)
  }
  assert(hits>0)
  return {cols,rows,values,hits}
}

const layers=[], atlas=[], label=Buffer.alloc(4*N)
for (let i=0; i<planes.length;i++) {
  const [name,groups,near,far] = planes[i]
  if (i) assert(far < planes[i-1][2], 'Depth bands must not intersect: ' + name)
  const ids=groups.split(' '),{depth,triangles}=ranges(ids)
  const {data,...box}=support(i)
  const shape=surface(box,depth,near,far)
  const texture=png(box.width,box.height,data)
  writeFileSync(join(work,'uv',name+'.png'),texture)
  const layer={name,ids,near,far,triangles,...box,...shape,sha:sha(texture)}
  layers.push(layer)
  atlas.push(texture.toString('base64'))
  for(let k=0;k<N;k++) if(owner[k]===i) {
    label[4*k]=i*81%225+27;label[4*k+1]=i*151%230+20;label[4*k+2]=i*51%230+20;label[4*k+3]=255
  }
  console.log(name,box.visible,shape.hits,'/',shape.values.length)
}
const info={source:sha(art),atelier:traits.sha256,focal,travel:[.96,.31],width:W,height:H,layers}
const total=layers.reduce((sum,l)=>sum+l.visible,0)
const tris=layers.reduce((sum,l)=>sum+2*l.cols*l.rows,0)
assert.equal(total,N)
assert(tris<100000)
console.log('visible',total,'tris',tris,'focal',focal)
writeFileSync(join(work,'owners.png'),png(W,H,label))
writeFileSync(join(work,'master.png'),png(W,H,source))
writeFileSync(join(work,'scene.json'),JSON.stringify(info))
writeFileSync(join(out,'relief.js'),'window.ATELIER='+JSON.stringify({...info,atlas})+';\n')
