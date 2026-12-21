// Offline material fitting for the valley. No photographic backdrop.
// Build a multiplicative, scene-linear pigment correction from the coloured
// study and its unpainted control. A fourth channel stores first-hit range.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {inflateSync} from 'node:zlib'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {Matrix4} from 'three'

const clip=(x,a,b)=>Math.min(b,Math.max(a,x))
const sha=b=>createHash('sha256').update(b).digest('hex')

// The archived twelve paintings and Cycles control are RGB8 non-interlaced PNGs.
export function rgb(file,w,h,hash,canvas=false){
  const f=readFileSync(file),data=[]
  if(hash)assert.equal(sha(f),hash.toLowerCase(),file)
  assert.equal(f.readUInt32BE(16),w)
  assert.equal(f.readUInt32BE(20),h)
  const channels=canvas&&f[25]===6?4:3
  assert.deepEqual([...f.subarray(24,29)],[8,channels===4?6:2,0,0,0])
  for(let p=8;p+12<=f.length;){
    const size=f.readUInt32BE(p)
    if(f.toString('ascii',p+4,p+8)==='IDAT')data.push(f.subarray(p+8,p+8+size))
    p+=size+12
  }
  const stride=channels*w,src=inflateSync(Buffer.concat(data),{maxOutputLength:(stride+1)*h})
  assert.equal(src.length,(stride+1)*h)
  const dest=Buffer.alloc(stride*h)
  for(let y=0;y<h;y++){
    const k=(stride+1)*y,mode=src[k]
    assert.ok(mode<=4)
    for(let x=0;x<stride;x++){
      const i=y*stride+x,a=x>=channels?dest[i-channels]:0,b=y?dest[i-stride]:0,c=y&&x>=channels?dest[i-stride-channels]:0
      const da=Math.abs(b-c),db=Math.abs(a-c),dc=Math.abs(a+b-2*c)
      const paeth=da<=db&&da<=dc?a:db<=dc?b:c
      dest[i]=src[k+x+1]+(mode===0?0:mode===1?a:mode===2?b:mode===3?(a+b)>>1:paeth)
    }
  }
  if(channels===4){
    for(let i=0;i<w*h;i++){
      assert.equal(dest[i*4+3],255,'Expected opaque WebGL canvas')
      for(let j=0;j<3;j++)dest[i*3+j]=dest[i*4+j]
    }
    return dest.subarray(0,w*h*3)
  }
  return dest
}
export function resample(W,dest,left,top,width,height,pixels,w,h){
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=clip((x+.5)*w/width-.5,0,w-1.001),v=clip((y+.5)*h/height-.5,0,h-1.001)
    const dx=u%1,dy=v%1,k=3*(Math.floor(v)*w+Math.floor(u))
    for(let c=0;c<3;c++){
      const i=k+c,j=i+3*w
      dest[((top+y)*W+left+x)*3+c]=Math.round(
        (pixels[i]*(1-dx)+pixels[i+3]*dx)*(1-dy)+(pixels[j]*(1-dx)+pixels[j+3]*dx)*dy)
    }
  }
}
// Visibility is computed from the same indexed triangles and instance
// transforms that go into the GLB. Interpolate reciprocal axial distance.
export function raster(objects,{W,H,N,scale}){
  const inv=new Float32Array(N),strength=new Float32Array(N)
  const rate={Land:1,Rock:1,Limestone:.93,Masonry:1,Cloth:.86,Azure:.88,Plaster:.94,
    Leaves:.79,Grass:.94,Bark:.83,Glacier:1,Timber:.62,Glass:.4,Shell:.5,Petal:.57}
  const material=new Uint8Array(N)
  const categories=['Land','Rock','Limestone','Masonry','Cloth','Azure','Plaster','Leaves','Grass','Bark','Glacier','Timber','Glass','Shell','Petal','River','Copper','Foam','Glow','Crystal']
  let active=0
  const m=new Matrix4(),slope=4.4/60,c=1/Math.hypot(1,slope)
  function triangle(p,a,b,d,weight){
    const ax=p[a],ay=p[a+1],bx=p[b],by=p[b+1],dx=p[d],dy=p[d+1]
    const minX=Math.max(0,Math.ceil(Math.min(ax,bx,dx))),maxX=Math.min(W-1,Math.floor(Math.max(ax,bx,dx)))
    if(minX>maxX)return
    const minY=Math.max(0,Math.ceil(Math.min(ay,by,dy))),maxY=Math.min(H-1,Math.floor(Math.max(ay,by,dy)))
    if(minY>maxY)return
    const det=(bx-ax)*(dy-ay)-(by-ay)*(dx-ax)
    if(Math.abs(det)<1e-7)return
    const az=p[a+2],bz=p[b+2],dz=p[d+2]
    if(Math.min(az,bz,dz)<=0)return
    const ux=(dy-ay)/det,uy=(ax-dx)/det,vx=(ay-by)/det,vy=(bx-ax)/det
    for(let y=minY;y<=maxY;y++){
      let u=ux*(minX-ax)+uy*(y-ay),v=vx*(minX-ax)+vy*(y-ay)
      for(let x=minX;x<=maxX;x++,u+=ux,v+=vx){
        if(u<0||v<0||u+v>1)continue
        const z=az+u*(bz-az)+v*(dz-az),i=y*W+x
        if(z>inv[i]){inv[i]=z;strength[i]=weight;material[i]=active}
      }
    }
  }
  for(const o of objects){
    const kind=o.material.name||o.name
    if(kind==='Cloud')continue
    const g=o.geometry,idx=g.index?.array,xyz=g.attributes.position.array,p=new Float64Array(xyz.length)
    const weight=rate[kind]??0
    active=categories.indexOf(kind)+1
    for(let j=0;j<(o.count??1);j++){
      if(o.isInstancedMesh)o.getMatrixAt(j,m)
      else m.copy(o.matrixWorld)
      const t=m.elements
      for(let k=0;k<p.length;k+=3){
        const x=xyz[k],y=xyz[k+1],z=xyz[k+2]
        const px=t[0]*x+t[4]*y+t[8]*z+t[12]
        const py=t[1]*x+t[5]*y+t[9]*z+t[13]-31
        const pz=80-(t[2]*x+t[6]*y+t[10]*z+t[14])
        const depth=(pz-slope*py)*c
        p[k]=W/2-.5+1890*scale*px/depth
        p[k+1]=H/2-.5-1890*scale*(py+slope*pz)*c/depth
        p[k+2]=1/depth
      }
      if(idx)for(let k=0;k<idx.length;k+=3)triangle(p,idx[k]*3,idx[k+1]*3,idx[k+2]*3,weight)
      else for(let k=0;k<p.length;k+=9)triangle(p,k,k+3,k+6,weight)
    }
  }
  return {inv,strength,material,categories}
}
// Box means keep each generated tile independent at its cut boundaries.
function means(src,channel,radius,{W,H,N,tw,th}){
  const out=new Float32Array(N),stride=tw+1,table=new Int32Array(stride*(th+1))
  for(let y0=0;y0<H;y0+=th)for(let x0=0;x0<W;x0+=tw){
    for(let y=0;y<th;y++){
      let sum=0
      for(let x=0;x<tw;x++){
        const i=(y+1)*stride+x+1
        sum+=src[3*((y0+y)*W+x0+x)+channel]
        table[i]=table[i-stride]+sum
      }
    }
    for(let y=0;y<th;y++)for(let x=0;x<tw;x++){
      const l=Math.max(0,x-radius),r=Math.min(tw,x+radius+1)
      const a=Math.max(0,y-radius),b=Math.min(th,y+radius+1)
      out[(y0+y)*W+x0+x]=(table[b*stride+r]-table[b*stride+l]-table[a*stride+r]+table[a*stride+l])/((b-a)*(r-l))
    }
  }
  return out
}
export function pigment(objects,control,archive,gain,scale=1){
  assert.ok([1,2].includes(scale))
  const W=3840*scale,H=952*scale,N=W*H,side=2048*scale,tw=640*scale,th=476*scale
  const size={W,H,N,tw,th,scale}
  assert.ok(gain>0&&gain<=2)
  const tiles=JSON.parse(readFileSync(join(archive,'tiles.json'))).tiles
  assert.equal(tiles.length,12)
  const ref=Buffer.alloc(3*N),base=Buffer.alloc(3*N),atlas=Buffer.alloc(side*side*4)
  for(const [i,{id,Enhanced:e}] of tiles.entries()){
    assert.equal(id,String(i+1).padStart(2,'0'))
    const src=rgb(join(archive,'Enhanced',id+'.png'),e.width,e.height,e.sha256)
    resample(W,ref,i%6*tw,Math.floor(i/6)*th,tw,th,src,e.width,e.height)
  }
  resample(W,base,0,0,W,H,rgb(control,1920,476),1920,476)
  const {inv,strength,material,categories}=raster(objects,size)
  const hits=Array(12).fill(0),offset=new Uint32Array(N)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x,dx=x%(W/2),dy=y+(x>=W/2?side/2:0)
    const k=offset[i]=4*((dy+36*scale)*side+dx+64*scale)
    if(!strength[i]||inv[i]<=0)continue
    // Logarithmic range code. Zero denotes an unpainted texel.
    atlas[k+3]=clip(Math.round(1+48*Math.log2(1/(16*inv[i]))),1,255)
    hits[Math.floor(y/th)*6+Math.floor(x/tw)]++
    const edge=Math.min(x%tw,tw-1-x%tw,y%th,th-1-y%th)
    strength[i]*=clip((edge+1)/(12*scale),.07,1)
  }
  // Depth handles inter-object occlusion. A reference can still put leaves
  // over masonry or a ribbon over a distant ridge. Reject foreign pigments
  // before transferring the fine strokes. Use a broad local match for tone.
  const affinity=new Float32Array(N),confidence=new Float32Array(N)
  for(let i=0;i<N;i++){
    if(!strength[i])continue
    const k=i*3,kind=categories[material[i]-1],x=(i%W)/scale,y=Math.floor(i/W)/scale
    const r=ref[k],g=ref[k+1],b=ref[k+2]
    const red=r-g,blue=b-r,leaf=g-b,cyan=g-r
    const contrast=Math.max(r,g,b)-Math.min(r,g,b)
    const cast=Math.hypot(red-(base[k]-base[k+1]),leaf-(base[k+1]-base[k+2]))
    const value=Math.abs(.27*(r-base[k])+.56*(g-base[k+1])+.17*(b-base[k+2]))
    let allowed=1
    if(kind==='Cloth'&&x<920){
      if(red<18)allowed=.04
      // A spar in the study crosses the sail at a slightly different
      // height. Keep its shadow and silhouette on the actual spar.
      if(r<108&&y>490&&y<635){allowed=0;strength[i]*=.42}
    }
    if(kind==='Rock'||kind==='Glacier'){
      if(x<884&&(red>17||leaf>39))allowed=0
      if(x<690&&y<362&&r<74)allowed=.03
      if(y>495&&cyan>36&&b>g-34&&base[k+1]<base[k]+5)allowed=.15
      if(leaf>65||red>52)allowed=Math.min(.21,allowed)
    }
    if(kind==='Land'&&((cyan>30&&b>g-25)||(r>195&&red>45)))allowed=.12
    if(['Limestone','Masonry','Plaster'].includes(kind)&&x>2820&&(leaf>37||cyan>31||red>48))allowed=.08
    if(kind==='Azure'&&(red>20||leaf>36))allowed=.08
    if(kind==='Leaves'&&contrast<19&&r>160)allowed=.11
    if(x>2750&&y>710&&r>195&&red>12&&kind==='Rock')allowed=.18
    // Preserve the fine architecture and micro-contrast of the rock garden.
    // Hard rigging silhouettes are rebuilt as actual rods, never tinted into rock.
    if(x<740&&y<590&&kind==='Rock'&&red>11)allowed=0
    if(kind==='Timber'&&x<940)allowed=.21
    if(kind==='Rock'&&x>2750&&y>520&&leaf>24)allowed=Math.min(allowed,.23)
    if(kind==='Limestone'&&x>2900&&blue>28)allowed=Math.min(allowed,.39)
    if(kind==='Azure'&&y<405&&x>2980&&leaf>2)allowed=Math.min(allowed,.12)
    if(kind==='Glass')allowed=Math.min(allowed,.26)
    if(kind==='Cloth'&&x>1100)allowed=.13
    if(kind==='Bark'&&x>3180&&y<220)allowed=.47
    // Exclude the sails' vermilion streamers on the near cliff. Keep
    // turquoise pool colour on water, not on the arches behind it.
    if(kind==='Rock'&&x<820&&y<420&&red>38)strength[i]*=.24
    if(x>2780&&y>410&&y<753&&kind==='Plaster'&&blue>40)strength[i]*=.36
    if(kind==='Rock'&&x>2420&&x<2960&&y>389&&cyan>50)strength[i]*=.49
    if(kind==='Leaves'&&x<2000&&y>460)allowed=.19
    // A strand of ink across an unrelated object becomes a false ridge
    // under parallax. Keep pigment on the same family of surfaces.
    if(x>3150&&y<475){
      if(kind==='Azure'&&blue<12&&g>r-18)allowed*=.34
      if(['Limestone','Plaster'].includes(kind)&&contrast>84)allowed*=.16
      if(kind==='Leaves'&&(red>18||cyan< -4||blue>17))allowed*=.19
      if(kind==='Bark')allowed=(red>0&&blue<4)?.97:.12
    }
    if(kind==='Rock'||kind==='Glacier'){
      // Cold, raked planes in the three fans can take much finer strokes
      // than foreground cliffs intersecting orange leaves and white water.
      if(y<485&&x>860&&x<3000&&blue>9&&g-b<8)allowed=1
      if(y>510&&blue>31&&base[k]>base[k+2]+18)allowed*=.19
      if(y>661&&x>1350&&x<1670&&kind==='Glacier'&&red>11)allowed=0
      if(x<930&&red>23)allowed=0
    }
    if(kind==='Cloth'&&x<900&&red<12)allowed=0
    if(kind==='Timber'&&x<940)strength[i]*=.46
    if(kind==='Land'&&leaf>38&&red<49)allowed=1
    // Ochre lichen and turf are continuous on the new undercut shelf.
    // Reject airborne orange petals and keep blue water off its rim.
    if(kind==='Rock'&&x>975&&x<1490&&y>685&&leaf>15&&red<47&&cyan<10){
      allowed=.96
    }
    // The cyan root lies in the rock, below an orange leaf at a depth of
    // just 15 m. Do not bake a second copy of that leaf into the striations.
    // The hillside behind it stays in cool shadow even on the tilted beds.
    if(kind==='Rock'&&x>802&&x<1380&&y>450&&inv[i]>1/217&&inv[i]<1/56){
      if(red>27){allowed=0;strength[i]*=.11}
      else if(blue>9&&cyan<106&&base[k+2]>base[k]-14)allowed=.97
      else if(leaf>6&&red<19&&y>706)allowed=.95
    }
    if(kind==='Leaves'&&x>2770&&y>492&&leaf<13)allowed*=.22
    if(y>723&&x>3210&&kind==='Limestone'&&leaf>18)allowed*=.17
    // Prevent a dark shadow in a different place from leaving a false
    // window. Match hue separately from brightness on known blue enamel.
    const roof=kind==='Azure'&&x>3150&&y<405
    if(roof){
      if(blue<21&&r<183)allowed*=.05
      if(blue>29&&b>g*1.32)allowed=.98
    }
    // The underwater bed and sky may both have a strong cyan cast.
    if(kind==='Glacier'&&y>660&&x>1450&&x<1680&&b<g-10)allowed=0
    // The tiny blue pitches sit in front of pale architecture. Do
    // not bleach the roof when a reference gable is a pixel lower.
    if(x>2770&&x<3026&&y>555&&y<722&&inv[i]>1/86&&inv[i]<1/62){
      if(kind==='Azure'&&blue<30){allowed=0;strength[i]*=.08}
      if(kind==='Plaster'&&blue>25){allowed=.04;strength[i]*=.32}
      if(kind==='Rock'&&blue>32)allowed*=.12
    }
    if(kind==='Cloth'&&x<820&&y>180&&red>25)allowed=1
    affinity[i]=allowed*clip((191-cast)/102,.22,1)*clip((199-value)/105,.17,1)
    confidence[i]=clip((182-value)/93,.19,1)*clip((157-cast)/95,.32,1)
    if(roof)confidence[i]*=.62
    if(kind==='Rock'&&x<850&&red>20)confidence[i]*=.37
    if(kind==='Leaves'&&x>2850&&y<382)confidence[i]*=.51
    if(kind==='Cloth'&&x<900&&red<12)confidence[i]*=.32
  }
  // Constrain colour changes on blue roofs and masonry. Independent RGB
  // gains on a bright blue reflection can otherwise put magenta bands on
  // the shadow side. Fit luminance detail first, then the weaker chroma.
  const luminance=pixels=>{
    const data=Buffer.alloc(3*N)
    for(let j=0;j<3*N;j+=3)data[j]=Math.round(.2126*pixels[j]+.7152*pixels[j+1]+.0722*pixels[j+2])
    return data
  }
  const yRef=luminance(ref),yBase=luminance(base)
  const targetLuma=means(yRef,0,6*scale,size),baseLuma=means(yBase,0,6*scale,size)
  for(let c=0;c<3;c++){
    const paint=means(ref,c,6*scale,size),render=means(base,c,6*scale,size)
    const wide=means(ref,c,32*scale,size),area=means(base,c,32*scale,size)
    for(let i=0;i<N;i++){
      if(!strength[i])continue
      const j=i*3+c
      // Separate broad colour from strokes. Cap correction, particularly in
      // shadow, so changes to light, normals and occlusion remain visible.
      const bias=clip(Math.log2((paint[i]+34)/(render[i]+34)),-1.02,1.02)
      const stroke=clip(Math.log2((ref[j]+22)/(paint[i]+22)),-.84,.84)
      const relief=clip(Math.log2((base[j]+30)/(render[i]+30)),-.55,.55)
      const broad=clip(Math.log2((wide[i]+40)/(area[i]+40)),-.78,.78)
      const local=affinity[i],tone=broad*(1-local)*confidence[i]+bias*local
      const kind=categories[material[i]-1]
      const mineral=kind==='Land'||kind==='Glacier'||kind==='Rock'
      // Resolve the broken bright rims of ice without transplanting a
      // second set of embroidered shadows onto the real sail.
      const detail=kind==='Glacier'?4.04:mineral?3.67:kind==='Bark'?3.64:kind==='Cloth'?1.92:2.98
      const chroma=kind==='Azure'?.46:kind==='Glacier'?.63:kind==='Rock'?.76:.92
      const target=targetLuma[i]
      const keyL=clip(Math.log2((target+34)/(baseLuma[i]+34)),-1.02,1.02)
      const fineL=clip(Math.log2((yRef[3*i]+22)/(target+22)),-.77,.77)
      const fine=local*(stroke*chroma+fineL*(1-chroma))
      let value=tone*chroma+keyL*(1-chroma)*local
      // In the open meadow a blue fill from the sky desaturates ochre.
      // Remove that cast only on sunlit grass matched to a yellow swatch.
      if(kind==='Land'&&ref[3*i+1]-ref[3*i+2]>62&&ref[3*i]>154){
        value+=local*(c===2?-.246:c===1?.066:.018)
      }
      const west=kind==='Rock'&&inv[i]>1/217&&inv[i]<1/56&&(i%W)>817*scale&&(i%W)<1372*scale&&i/W>450*scale
      if(west){
        // Preserve the cool value of the flank under the warm sky. The
        // correction tapers away at the crest, and never paints pure black.
        const shadow=clip((baseLuma[i]-target-5)/53,0,1)*clip((138-target)/66,0,1)
        value-=shadow*local*(c===0?.176:c===1?.122:.093)
      }
      if(kind==='Cloth'&&ref[3*i]-ref[3*i+1]>28)value-=c===1?.057:.016
      // Suppress displaced marks on backs of slate and white archivolts
      // where observed ink does not follow the underlying surface.
      const sharp=kind==='Azure'||kind==='Limestone'||kind==='Plaster'
      const power=sharp?.92:kind==='Bark'?1.13:kind==='Land'?1.14:kind==='Rock'?1.09:1
      const adjustment=strength[i]*gain*power*(3.08*value+detail*fine-.94*local*relief)
      // 1/21 EV steps keep colour banding low and repeated deltas compressible.
      atlas[offset[i]+c]=clip(128+2*Math.round(21*adjustment),2,254)
    }
  }
  // Two 1920 x 952 strips with empty gutters. No mip cross-talk at the join.
  assert.ok(hits.every(n=>n>0))
  return {atlas,meta:{hits,gain,control:sha(readFileSync(control)),tiles:tiles.map(t=>t.Enhanced.sha256)}}
}
