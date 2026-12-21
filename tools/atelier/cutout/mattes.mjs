// Called by the offline compiler in a local browser. The JPEG is decoded once.
// No plate, per-frame projector or camera-space mask is needed by the viewer.
export async function trace({ url, planes }) {
  const width = 1920, height = 476, count = width * height
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', {willReadFrequently:true})
  ctx.drawImage(image, 0, 0)
  const plate = ctx.getImageData(0, 0, width, height).data
  const id = new Uint8Array(count)
  const west = new Uint8Array(count)
  const path = d => ctx.fill(new Path2D(d), 'evenodd')
  const line = (d, size) => {
    ctx.lineWidth = size
    ctx.lineCap = 'round'
    ctx.stroke(new Path2D(d))
  }
  function rig() {
    // Sail and small spinnaker. Keep the sky inside the rigging transparent.
    path('M145 118L183 102 207 130Q231 208 300 298L371 369Q383 429 362 478H237L233 463 219 469 198 478 170 478Q208 413 184 273Z')
    path('M269 155L282 163Q324 268 351 261L358 257 356 340 350 363 327 349Q299 255 269 155Z')
    path('M345 362L358 313 371 292 374 304 373 331 393 364 413 389 425 422 437 477H352Q379 453 373 398L367 387 371 369Z')
    path('M69 -1L93 -1 153 88 177 100 161 32Q171 29 185 46L176 44Q174 65 193 112L205 128 171 122 141 110 82 96 80 88 140 97 103 40Z')
    path('M244 143L259 147 279 154 279 165 254 159Z M162 284L175 262 209 264 221 285 204 301 182 292Z')
    line('M65 -1L148 100 196 117 258 140M96 0L128 90 165 115 125 123M244 151L303 167M181 100L217 137', 3.7)
    line('M141 110L175 277M150 116L198 270M272 156L330 349M191 292L231 477M210 278L397 302', 3)
    line('M189 299L169 477M280 167L306 291M369 297Q397 286 401 235M379 283L408 405M353 356L384 283M225 282L238 477', 1.55)
    line('M222 282L375 300 404 302M207 287L107 370M202 296L185 286 152 281 44 259M187 285Q101 302 -2 338M178 284L110 307', 2.9)
    line('M191 291L202 282 205 278 188 278M213 282Q271 282 319 294', 6)
    line('M148 289L172 269 203 269 180 285 171 262M153 287Q180 285 192 307M120 297Q157 286 184 302M108 369L188 303', 1.9)
    line('M44 260Q69 266 173 277L206 283M215 287L106 370M148 284L199 290',4.1)
    line('M-1 338L112 300Q160 293 181 298L186 302M95 306L170 275M145 121L174 273',2.4)
    line('M214 281C242 274 269 290 292 289L373 301 405 303',4.5)
    line('M325 337L274 164 268 146M239 155L300 166M197 118L255 139M128 92L99 32 71 -1',4)
    path('M66 -2L100 -2 120 54 151 95 175 101 160 33 164 31 185 44 177 45 190 111 178 122 133 98 116 57Z')
    path('M360 334L358 299 372 275 387 267 402 237 398 263 381 292 386 355 418 408 437 478H339L377 417Z')
    // Ribbons have open loops. Do not cut rectangles of sky along with them.
    path('M174 99Q214 125 249 111Q291 84 318 85Q347 94 363 82Q350 99 320 91Q294 79 251 115Q219 122 174 99Z')
    path('M186 104Q239 135 260 119L291 125 323 134 341 146 365 144 333 152 317 145 277 127 301 149 320 165 315 167 279 143 259 123 213 124Z')
    path('M261 121Q287 129 316 136L348 148 385 160 413 179 436 181 421 190Q396 192 363 166L329 159 292 139Z')
    line('M199 112Q225 125 268 99T311 88M221 116Q255 113 276 132T323 118L347 121M249 117Q269 150 306 155L331 170',2.8)
  }

  for (let i=0; i<planes.length; i++) {
    const [name,,,,d] = planes[i]
    ctx.clearRect(0,0,width,height)
    if (name === 'Pennant') rig()
    else path(d)
    const a = ctx.getImageData(0,0,width,height).data
    if(name==='West') {
      // The basalt spur ends *behind* the ribbons. Retain its original
      // silhouette there, with two pixels of overlap over the sky.
      line(d,4)
      const edge=ctx.getImageData(0,0,width,height).data
      for(let k=0;k<count;k++)west[k]=edge[4*k+3]>=110?1:0
    }
    for(let k=0;k<count;k++) {
      const x=k%width,y=(k/width)|0,j=k*4
      const r=plate[j],g=plate[j+1],b=plate[j+2]
      let inside = a[j+3]>=118
      if(name==='Pennant') {
        if(x>145 && x<370 && y>130 && y<476 && x<y*.68+165 && r>g+22 && g>b+12) inside=true
        if(x>=188 && x<435 && y>=80 && y<193) {
          if (x>205 && y<192 && r>g+41 && r>b+42 && r>145) inside=true
          if (x>218 && y<192 && b>134 && b>=r-28 && g>110) inside=false
          if (x>302 && y<192 && r<167 && b>g) inside=false
        }
        if(x>355 && x<398 && y>251 && y<382 && r>171 && b>172 && g>138 && x<401-(y-249)*.16) inside=true
        if(x>324 && x<393 && y>170 && y<226 && !(r>g+41 && r>b+41)) inside=false
        if(x>265 && x<315 && y>88 && y<113 && r<g+55) inside=false
        if(x>340 && x<403 && y>281 && y<361 && b>r+17 && b<100) inside=true
      }
      if(name==='Bough' && inside) {
        if(x<1693 && y>30 && b>r+16 && b>g+22) inside=false
        if(x<1667 && b>r+10 && b>g+20 && b>141) inside=false
        if(x>1704 && y>63 && (b>g+18 || Math.min(r,g,b)>161)) inside=false
      }
      if(name==='Garden' && inside && y<339 && x<1690) {
        inside = g>b+12 || (r>b+19 && r>g+8 && b<155)
      }
      if(name==='Copper') {
        if(inside && (x<551||x>604)) inside = r>g+9 && r>b+13
        if(x>442 && x<651 && y>266 && y<393 && r>g+19 && g>b+7 && r>94) inside=true
        if(x>564 && x<600 && y>304 && y<359 && Math.min(r,g,b)>125) inside=true
      }
      if(inside) id[k]=i
    }
  }
  // Keep antialiased pixels on thin foreground features with their owner.
  const before = id.slice()
  for(let k=0;k<count;k++) {
    const x=k%width,y=(k/width)|0
    if(x>795)continue
    const a=before[k]
    if(a>=15)continue
    const radius=x<434 && (y>=196 || x<205) ? 2 : 1
    for(let dy=-radius;dy<=radius;dy++) for(let dx=-radius;dx<=radius;dx++){
      if(dx*dx+dy*dy>radius*radius+1||x+dx<0||x+dx>=width)continue
      const n=before[k+dx+dy*width]
      if(n===16||n===15)id[k]=Math.max(id[k],n)
    }
  }
  function encode(array){
    let text=''
    for(let i=0;i<array.length;i+=24576) text+=btoa(String.fromCharCode(...array.subarray(i,i+24576)))
    return text
  }
  return {owner:encode(id), source:encode(plate), west:encode(west)}
}
