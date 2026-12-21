'use strict'

const $=s=>document.querySelector(s)
const area=$('main'),stage=$('#stage'),canvas=$('canvas'),notice=$('#notice')
const photo=$('#photo'),image=$('img'),wipe=$('#wipe'),split=$('#split'),hint=$('#hint')
const region=$('#region'),play=$('#play'),modes=['scene','source','pair']
const clip=(v,a,b)=>Math.max(a,Math.min(b,v))
const media=matchMedia('(prefers-reduced-motion: reduce)')
const portrait=matchMedia('(max-aspect-ratio: 9/10) and (min-height:585px)')
const overview=$('#overview')
const fingers=new Map()
let draw, mode='scene', zoom=1, cx=960, cy=238, x=0, y=0, start=0, tick=0, previous
let layout={w:1920,h:476,px:1}

function fit(){
  return Math.min(area.clientWidth/1920,area.clientHeight/476)
}
function redraw(){
  const mapped=portrait.matches&&zoom>1
  document.body.classList.toggle('mapped',mapped)
  overview.hidden=!mapped
  const px=fit()*zoom
  const width=Math.min(area.clientWidth,Math.round(px*1920))
  const height=Math.min(area.clientHeight,Math.round(px*476))
  if(!width||!height)return
  const w=width===Math.round(px*1920)?1920:Math.min(1920,width/px)
  const h=height===Math.round(px*476)?476:Math.min(476,height/px)
  cx=clip(cx,w/2,1920-w/2)
  cy=clip(cy,h/2,476-h/2)
  layout={w,h,px}
  if(mapped){
    const lens=overview.firstElementChild
    lens.style.width=w/19.2+'%'
    lens.style.height=h/4.76+'%'
    lens.style.left=(cx-w/2)/19.2+'%'
    lens.style.top=(cy-h/2)/4.76+'%'
  }
  stage.style.width=width+'px'
  stage.style.height=height+'px'
  const dpr=Math.min(devicePixelRatio,3,4096/width,4096/height)
  const rw=Math.round(width*dpr),rh=Math.round(height*dpr)
  if(canvas.width!==rw)canvas.width=rw
  if(canvas.height!==rh)canvas.height=rh
  if(mode!=='source' && draw)draw([cx,cy],[w,h],[x*ATELIER.travel[0],y*ATELIER.travel[1]])
  if(mode!=='scene'){
    image.style.width=(1920*width/w)+'px'
    image.style.height=(476*height/h)+'px'
    image.style.left=(width*(.5-cx/w))+'px'
    image.style.top=(height*(.5-cy/h))+'px'
    photo.style.clipPath=mode==='pair'?'inset(0 '+(100-split.value)+'% 0 0)':'none'
    wipe.style.setProperty('--at',split.value+'%')
  }
  $('#minus').disabled=zoom<=1
  $('#plus').disabled=zoom>=10
  $('#scale').value=Number(zoom.toFixed(1)).toLocaleString('vi')+'×'
  const touch=matchMedia('(pointer:coarse)').matches
  hint.textContent=mode==='pair'?'Kéo vạch so sánh · Gốc bên trái':
    (zoom>1?'Kéo để di chuyển':mode==='source'?'Ảnh gốc':'Kéo để đổi góc')+
    (touch?' · Chụm để thu phóng':' · Cuộn để thu phóng')
}
function pause(){
  cancelAnimationFrame(tick)
  tick=0
  play.querySelector('span').textContent='Xem chuyển động'
  play.querySelector('path').setAttribute('d','M5 3L17 10 5 17Z')
}
function animate(){
  if(tick){pause();return}
  play.querySelector('span').textContent='Tạm dừng'
  play.querySelector('path').setAttribute('d','M4 3H8V17H4ZM12 3H16V17H12Z')
  const fromX=x, fromY=y
  start=performance.now()
  function run(time){
    const t=(time-start)/1000,q=clip(t*1.4,0,1)
    const a=q*q*(3-2*q),s=Math.sin(.2*Math.PI*t)
    x=(1-a)*fromX+a*s
    y=(1-a)*fromY+.72*a*s
    redraw()
    tick=requestAnimationFrame(run)
  }
  tick=requestAnimationFrame(run)
}
function reset(){
  pause()
  x=y=0;cx=960;cy=238;zoom=1
  region.selectedIndex=0
  split.value=50
  redraw()
}
function setMode(next){
  mode=next
  for(const id of modes)$('#'+id).setAttribute('aria-pressed',id===mode?'true':'false')
  if(mode==='source')pause()
  play.disabled=mode==='source'
  photo.hidden=mode==='scene'
  canvas.hidden=mode==='source'
  wipe.hidden=mode!=='pair'
  redraw()
}
function zoomAt(value,u=.5,v=.5){
  const anchorX=cx+layout.w*(u-.5),anchorY=cy+layout.h*(v-.5)
  zoom=clip(value,1,10)
  const scale=fit()*zoom
  cx=anchorX-(u-.5)*Math.min(1920,area.clientWidth/scale)
  cy=anchorY-(v-.5)*Math.min(476,area.clientHeight/scale)
  region.selectedIndex=0
  redraw()
}
function zoomFromPointer(e,ratio){
  const box=stage.getBoundingClientRect()
  zoomAt(zoom*ratio,(e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height)
}
function move(dx,dy){
  if(zoom>1){
    cx-=dx/layout.px
    cy-=dy/layout.px
    region.selectedIndex=0
  }else if(mode!=='source'){
    x=clip(x-dx/(stage.clientWidth*.24),-1,1)
    y=clip(y+dy/(stage.clientHeight*.42),-1,1)
  }
  redraw()
}
function points(){
  const [a,b]=fingers.values()
  return b?{clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2,
    distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}:a
}

function wire(){
  for(const id of modes)$('#'+id).onclick=()=>setMode(id)
  image.onerror=()=>{notice.hidden=false;notice.textContent='Không đọc được Original.jpg. Chọn Parallax để xem cảnh.'}
  $('#reset').onclick=reset
  $('#minus').onclick=()=>zoomAt(zoom/1.5)
  $('#plus').onclick=()=>zoomAt(zoom*1.5)
  play.onclick=animate
  function locate(e){
    const bounds=overview.getBoundingClientRect()
    cx=(e.clientX-bounds.left)*1920/bounds.width
    cy=(e.clientY-bounds.top)*476/bounds.height
    region.selectedIndex=0
    redraw()
  }
  overview.onpointerdown=e=>{overview.setPointerCapture(e.pointerId);locate(e)}
  overview.onpointermove=e=>{if(overview.hasPointerCapture(e.pointerId))locate(e)}
  overview.onclick=e=>{if(!e.detail&&!e.pointerType){cx=960;cy=238;redraw()}}
  function arrange(){
    // Portrait keeps the full frame as a navigator above the live detail.
    // Reset always provides an uncut, centered neutral view.
    if(portrait.matches&&zoom===1){
      zoom=clip((area.clientHeight-12)/(area.clientWidth*476/1920)-1,2,5)
      cx=990
      redraw()
    } else if(!portrait.matches) reset()
  }
  portrait.addEventListener('change',arrange)
  arrange()
  region.onchange=()=>{
    const n=region.selectedIndex-1
    if(n<0){reset();return}
    pause()
    x=y=0
    cx=(n%6+.5)*320
    cy=(Math.floor(n/6)+.5)*238
    zoom=Math.min(area.clientWidth/320,area.clientHeight/238)/fit()
    redraw()
  }
  split.oninput=redraw
  stage.addEventListener('wheel',e=>{
    e.preventDefault()
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1)
    zoomFromPointer(e,Math.exp(-clip(delta,-320,320)*.00165))
  },{passive:false})
  stage.addEventListener('dblclick',e=>{if(mode!=='pair')zoomFromPointer(e,zoom===1?2.5:1/zoom)})
  stage.onpointerdown=e=>{
    if(e.target===split||e.button!==0)return
    pause()
    stage.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId,e)
    previous=points()
  }
  stage.onpointermove=e=>{
    if(!fingers.has(e.pointerId))return
    fingers.set(e.pointerId,e)
    const next=points()
    if(previous.distance&&next.distance)zoomFromPointer(next,next.distance/previous.distance)
    move(next.clientX-previous.clientX,next.clientY-previous.clientY)
    previous=next
  }
  stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=e=>{
    fingers.delete(e.pointerId)
    previous=points()
  }
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||['INPUT','SELECT'].includes(e.target.tagName))return
    if(['Enter',' '].includes(e.key)&&e.target.tagName==='BUTTON')return
    const steps={ArrowRight:[-1,0],ArrowLeft:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}
    if(e.key in steps) {
      const [dx,dy]=steps[e.key]
      pause()
      move(dx*stage.clientWidth*.06,dy*stage.clientHeight*.105)
    }else if(e.key==='+'||e.key==='=')zoomAt(zoom*1.5)
    else if(e.key==='-')zoomAt(zoom/1.5)
    else if(e.key==='0'||e.key==='Escape')reset()
    else if(e.key===' '&&mode!=='source')animate()
    else return
    e.preventDefault()
  })
  new ResizeObserver(redraw).observe(area)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else redraw()})
  media.addEventListener('change',()=>{if(media.matches)pause()})
}
async function init(){
  try {
    draw=await createView(canvas,ATELIER)
    notice.hidden=true
    setMode(mode)
    stage.dataset.ready='true'
  } catch(error){
    console.error(error)
    notice.hidden=false
    notice.textContent='Không mở được lớp cảnh. Kiểm tra tệp relief.js hoặc chọn Ảnh gốc.'
  }
}
wire()
pause()
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  pause()
  stage.dataset.ready='false'
  draw=null
  notice.hidden=false
  notice.textContent='Đang khôi phục cảnh…'
})
canvas.addEventListener('webglcontextrestored',init)
init()
