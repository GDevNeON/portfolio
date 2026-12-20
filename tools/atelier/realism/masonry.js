import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {batch,transform,add,color,r,PI,cos,sin,abs,min,max,pow,height,surface} from './site.js'
const block=new T.BoxGeometry()
const cut=new RoundedBoxGeometry(1,1,1,1,.05)
const stone=new T.MeshStandardMaterial({...surface,roughness:.79,roughnessMap:surface.map})
// Break repeated UVs and accumulate mineral deposits at the waterline.
stone.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 masonry; varying vec3 masonryN;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nmasonry=(instanceMatrix*vec4(position,1.)).xyz;masonryN=normalize(mat3(instanceMatrix)*normal);')
  shader.fragmentShader='varying vec3 masonry; varying vec3 masonryN;\n'+shader.fragmentShader.replace(
    '#include <map_fragment>',`
    vec3 weight=pow(abs(masonryN),vec3(4.));
    weight/=max(dot(weight,vec3(1.)),.001);
    vec3 bed=texture2D(map,masonry.zy*.36).rgb*weight.x+
             texture2D(map,masonry.xz*.36).rgb*weight.y+
             texture2D(map,masonry.xy*.36).rgb*weight.z;
    float organic=texture2D(map,vec2(masonry.x+masonry.z,masonry.y*.25)*.76).r;
    float wet=1.-smoothstep(.16,1.34,masonry.y+.95*(organic-.88));
    vec3 granules=texture2D(map,vMapUv*2.1).rgb;
    float dirt=clamp(.89+2.*(organic-.86),.54,1.09);
    diffuseColor.rgb*=max(vec3(.33),bed*granules*1.35)*dirt;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.27,.4,.23),wet);
    `)
}
const glass=new T.MeshStandardMaterial({color:0x202d34,metalness:.36,roughness:.16,envMapIntensity:2.6})
const pane=new T.BoxGeometry()
const umber='#463322',ash='#756756',slate='#4d5962',chalk='#cbbca3'
function cube(x,y,z,w,h,d,c,rz=0,shape=block,ry=0){
  batch(shape,shape===pane?glass:stone,transform(x,y,z,w,h,d,0,ry,rz),color(c))
}
const tint=(c,a=.78,b=1.17)=>color(c).multiplyScalar(r(a,b))
function bridge(){
  // Continuous barrel vaults, with real soffits, individual voussoirs and capstones.
  const deck=new T.Shape()
  deck.moveTo(-21,6.05);deck.lineTo(-21,-2.8)
  for(const [cx,radius] of [[-12,5],[0,5.1],[12,5]]){
    deck.lineTo(cx-radius,-2.8);deck.lineTo(cx-radius,.15)
    deck.absarc(cx,.15,radius,PI,0,true)
    deck.lineTo(cx+radius,-2.8)
    for(let j=0;j<7;j++){
      const t=PI/38
      for(let i=0;i<38;i++){
        const a=t*(i+.5)
        cube(cx+radius*cos(a),.15+radius*sin(a),.49*(j-3),.075,t*radius-.017,.478,
          color('#98856b').multiplyScalar(.82+.18*sin(i*29+j*7)),a)
      }
    }
    for(const side of [-1,1]){
      for(let i=0;i<35;i++){
        const t=PI*(i+.5)/35,rad=radius+.28
        cube(cx+rad*cos(t),.15+rad*sin(t),side*1.84,.56,PI*rad/35*.981,.36,tint('#afa18b'),t,cut)
      }
      for(const dir of [-1,1])for(let j=0;j<5;j++)
        cube(cx+dir*(radius+.28),-.1-j*.49,side*1.84,.56,.48,.38,tint('#817566'),0,cut)
      for(let j=0;j<15;j++)for(let k=0;k<14;k++){
        const x=-5.92+k*.86+(j%2)*.42,y=.15+j*.36
        if(x>5.99||Math.hypot(max(0,abs(x)-.42),y-.18)<radius+.46)continue
        cube(cx+x,y,side*1.805,.84,.343,r(.08,.16),tint('#9c8c78'),0,cut)
      }
    }
  }
  deck.lineTo(21,-2.8);deck.lineTo(21,6.05);deck.closePath()
  const g=new T.ExtrudeGeometry(deck,{curveSegments:48,depth:3.6,bevelEnabled:false})
  g.translate(0,0,-1.8)
  add(g,new T.MeshStandardMaterial({color:'#837460',...surface}))
  for(let i=-19;i<19;i++){
    cube(i+.5,6.065,0,.994,.15,4.05,tint(chalk),0,cut)
    for(const side of [-1,1]){
      for(let j=0;j<3;j++)
        cube(i+.5,6.22+j*.225,side*1.76,.985,.211,.34,tint('#9c8c76'),0,cut)
      cube(i+.5,6.87,side*1.76,.999,.14,.45,tint(chalk),0,cut)
    }
  }
  for(const x of [-18,-6,6,18]){
    for(const s of [-1,1]){
      for(let j=0;j<17;j++)
        cube(x,-.35+j*.383,s*2,1.48-.032*j,.373,1.48-j*.043,tint('#918572'),0,cut,PI/4)
      cube(x,6.52,s*1.74,.75,1.12,.77,ash,0,cut)
      cube(x,7.12,s*1.74,.91,.17,.91,chalk,0,cut)
    }
  }
}
function windowFrame(x,y,z,dx,dz,w,side,recess=false){
  const along=dx!==0
  const piece=(u,v,b,a,h,t,c,shape=block)=>{
    cube(x+(along?dx*b:u),y+v,z+(along?u:dz*b),along?t:a,h,along?a:t,c,0,shape)
  }
  if(!recess)piece(0,0,.028,w,1.25,.08,'#ffffff',pane)
  for(const m of [-1,1]){
    piece(w*.5*m,0,.08,.12,1.46,.18,chalk)
    piece((w*.5+.24)*m,0,.074,.34,1.22,.085,side)
    for(let j=-1;j<=1;j++)piece((w*.5+.24)*m,j*.44,.13,.35,.047,.043,umber)
  }
  piece(0,-.68,.1,w+.38,.15,.34,chalk)
  piece(0,.68,.07,w+.28,.16,.21,ash)
  piece(0,0,.08,.05,1.25,.04,umber)
  piece(0,.12,.08,w,.051,.04,umber)
}
function dwelling(x,z,w,d,h,detail){
  let lo=Infinity,hi=-Infinity
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    const ground=height(x+i*w/8,z+j*d/8)
    lo=min(lo,ground);hi=max(hi,ground)
  }
  const y=hi+.27,top=y+h,roofH=w*r(.43,.7),slope=Math.atan2(roofH,w/2)
  const hue=tint(r()<.5?'#f4e1c3':'#dbc4a1'),shutter=r()<.6?'#354748':'#703e2b'
  cube(x,(lo-.65+y)/2,z,w+.28,y-lo+.65,d+.28,ash)
  for(let j=0;j<Math.ceil((y-lo)/.34);j++){
    for(const s of [-1,1]){
      for(const [along,span] of [[true,w],[false,d]]){
        const cols=Math.ceil(span/.88)
        for(let k=0;k<cols;k++){
          const dim=span/cols,off=(k+.5)*dim-span/2
          const tone=color('#938570').multiplyScalar(.73+.23*sin(k*23+j*17+s))
          cube(x+(along?off:s*(w/2+.132)),y-.18-j*.34,z+(along?s*(d/2+.132):off),
            along?dim-.012:.13,.326,along?.13:dim-.012,tone,0,block)
        }
      }
    }
  }
  if(detail)detail.envelope(x,y,z,w,d,h,hue)
  else cube(x,y+h/2,z,w,h,d,hue)
  const gable=new T.Shape()
  gable.moveTo(-w/2,0);gable.lineTo(0,roofH);gable.lineTo(w/2,0);gable.closePath()
  add(new T.ExtrudeGeometry(gable,{depth:d,bevelEnabled:false}).translate(x,top,z-d/2),new T.MeshStandardMaterial({color:hue,...surface}))
  detail?.roofTrim(x,top,z,w,d,roofH,slope)
  cube(x,top+roofH+.11,z,.34,.25,d+1.32,ash,0,cut)
  for(const s of [-1,1]){
    const run=w*.25+(detail ? .21*Math.cos(slope) : 0)
    cube(x+s*run,top+roofH/2-(detail ? .21*sin(slope) : 0),z,Math.hypot(w*.5,roofH)+(detail ? .50 : .92),.21,d+1.18,slate,-s*slope)
    for(let j=0;j<=13;j++){
      const u=(w*.5+.34)*(detail?(j+.5)/14:j/13)
      const base=tint(slate,.84,1.24)
      const tiles=Math.ceil((d+1.17)/.46),step=(d+1.17)/tiles
      for(let t=0;t<tiles;t++){
        const shifted=z+(t+.5-tiles/2)*step
        const c=base.clone().multiplyScalar(.91+.14*cos(t*29-j*13+x))
        cube(x+s*u,top+roofH-u*Math.tan(slope)+.19,shifted,(w*.5+.34)/13/Math.cos(slope)+.028,.073,step-.009,c,-s*(slope-.08))
      }
    }
    for(let j=0;j<2;j++){
      const q=j?top-.1:y+.05
      if(!detail)cube(x,q,z,w+.2,.17,d+.2,umber)
    }
    for(let j=0;j<Math.floor(h/2.48);j++){
      for(let t=-1;t<=1;t+=2){
        windowFrame(x+t*w*.235,y+1.5+j*2.55,z+s*d/2,0,s,.74,shutter,!!detail)
        windowFrame(x+s*w/2,y+1.5+j*2.55,z+t*d*.248,s,0,.8,shutter,!!detail)
      }
    }
    cube(x,y+1.05,z+s*(d/2+.034),.94,2.1,.095,umber)
    cube(x,y+2.16,z+s*(d/2+.08),1.21,.22,.21,ash)
    for(let k=0;k<5;k++)cube(x-.38+k*.19,y+1.04,z+s*(d/2+.09),.163,2.01,.045,umber)
    for(const k of [-1,1])cube(x+k*.53,y+1.06,z+s*(d/2+.09),.16,2.17,.25,ash)
    cube(x+.31,y+1,z+s*(d/2+.14),.091,.16,.076,'#a7834a')
    // Turn at the landing. Reach the actual slope instead of stopping in air.
    const landing=z+s*(d*.5+.8)
    const direction=x<0?-1:1
    cube(x,(lo+y)/2-.08,landing,1.82,y-lo+.06,1.53,ash)
    cube(x,y-.038,landing,1.94,.136,1.59,chalk)
    for(let j=0;j<19;j++){
      const xx=x+direction*(1.09+j*.29),yy=y-.18*(j+1)
      const base=height(xx,landing)-.37
      if(base>=yy)break
      cube(xx,(base+yy)*.5,landing,.304,yy-base,1.28,ash)
      cube(xx,yy-.012,landing,.317,.095,1.31,chalk)
    }
    if(h>4.9){
      cube(x,y+2.64,z+s*(d/2+.39),w*.765,.17,.89,ash)
      cube(x,y+3.62,z+s*(d/2+.78),w*.78,.093,.109,umber)
      for(let j=0;j<=15;j++){
        const xx=x+(j/15-.5)*w*.75
        cube(xx,y+3.15,z+s*(d/2+.78),.041,.93,.042,umber)
      }
      for(const k of [-1,1]){
        cube(x+k*w*.37,y+3.62,z+s*(d/2+.39),.09,.093,.81,umber)
        cube(x+k*w*.37,y+3.15,z+s*(d/2+.78),.104,1.15,.104,umber)
      }
    }
    windowFrame(x,top+roofH*.38,z+s*d/2,0,s,.56,shutter)
    for(const k of [-1,1])cube(x+s*w/2,y+h/2,z+k*d/2,.19,h,.19,umber)
  }
  if(detail)detail.chimney(x+w*.18,top+roofH,z-d*.28,roofH,slope)
  else{
    cube(x+w*.18,top+roofH-.3,z-d*.28,.63,2.64,.77,ash)
    cube(x+w*.18,top+roofH+1,z-d*.28,.79,.22,.9,chalk)
  }
  return {x,z,w,d,y,lo}
}
function turret(x,z,radius,y){
  const cyl=(rad,base,h,c,cap=rad)=>{
    const geo=new T.CylinderGeometry(cap,rad,h,64)
    geo.translate(x,base+h*.5,z)
    add(geo,new T.MeshStandardMaterial({color:c,...surface}))
  }
  cyl(radius,-1,y+1,'#7c7263',radius)
  const sides=Math.ceil(PI*2*radius/.66)
  for(let k=0;k<y/.34;k++)for(let j=0;j<sides;j++){
    const a=PI*2*(j+.5*(k%2))/sides
    const c=color('#c9b99f').multiplyScalar(.82+.125*sin(k*29+j*11))
    cube(x+radius*sin(a),k*.34,z+radius*cos(a),Math.tan(PI/sides)*2*radius-.012,.332,.115,c,0,cut,a)
  }
  for(let j=0;j<3;j++)cyl(radius+.15,y-3.5+j*.21,.15,ash)
  for(let j=0;j<15;j++){
    const a=2*PI*j/15
    for(const yy of [y-1.58,y-6.8]){
      const arch=(offset,v,w,h,t,c,depth=.14)=>{
        cube(x+(radius+depth)*sin(a)+offset*cos(a),yy+v,z+(radius+depth)*cos(a)-offset*sin(a),w,h,t,c,0,block,a)
      }
      arch(0,0,.43,1.62,.09,'#182320',.094)
      for(const side of [-1,1])arch(.25*side,0,.085,1.82,.18,chalk)
      arch(0,.9,.62,.17,.21,chalk)
      arch(0,.31,.46,.055,.06,ash,.167)
      arch(0,0,.035,1.67,.06,ash,.167)
      cube(x+radius*sin(a)*1.028,yy-.98,z+radius*cos(a)*1.028,.73,.17,.31,ash,0,cut,a)
    }
  }
  cyl(radius+.22,y-.31,.33,ash,radius+.51)
  for(let k=0;k<28;k++){
    const t=k/28,b=radius*1.27
    cyl(b*pow(1-t,1.3)+.025,y+k*.288,.297,tint('#35465a'),b*pow(max(0,1-t-1/28),1.3))
  }
  cyl(.1,y+7.8,1.5,'#bc9553',.014)
}
export function village(detail){
  bridge()
  const lots=[[-15,-7,5,6,5.2],[-22,-7,6,7,5.3],[-16,-16,5.6,7.8,7.6],[-23,-16,5.6,6,5.4],
    [-29,-13,5,6,5.2],[-31,-22,6.7,7,7.8],[-27,-30,6,6,5.4],[-18,-32,6,7,5.3],
    [-19,7,6,6,5.3],[18,-9,6.5,8,5.3],[25,-6,5.6,5.2,5.3]]
  if(detail){
    lots[2]=[-16.65,-16.7,5.15,6.7,7.6]
    lots[3]=[-24.1,-16.65,5.35,6,5.4]
    lots[4]=[-31.9,-12.42,5.15,5.5,5.2]
    lots[10]=[25.84,-6,5.6,5.2,5.3]
  }
  const pads=lots.map(l=>dwelling(...l,detail))
  const east=detail?-10.6:-11.9
  turret(-20,-24,2.63,22);turret(east,-13,1.66,13.4)
  detail?.gallery(-20,-24,2.63,22)
  detail?.gallery(east,-13,1.66,13.4)
  return [...pads,{x:-20,z:-24,w:5.9,d:5.9},{x:east,z:-13,w:3.6,d:3.6}]
}
