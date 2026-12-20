import {T,add,faces,mat,stoneAt,ground,tone,color,fb,noise,r,cos,sin,tau,abs,max,PI,v} from './form.js'
import {prism,cluster} from './mineral.js'
import {pilgrim} from './figures.js'

const floor=(x,z)=>.066*fb(.84*x,.84*z)+.019*noise(x*5,z*4)+.032*max(0,-z-2)+.014*x*x
const arch=(z,u)=>9.82+.74*sin(.25*z)+.52*fb(.25*z,.37*u)+.46*sin(u*3.45+.18*z)-.2*u
function cave(){
  // Concave walls of the same gallery, a jagged skylight over the path.
  // Each shell has a rugged outside return, end caps and underside.
  for(const side of [-1,1]){
    const p=[],colors=[],indices=[],uv=[]
    const w=208,h=143
    const ring=(w+1)*(h+1)
    for(let k=0;k<2;k++)for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const z=26-i*51/w,a=j/h,y=30*a-4
      const protrusion=fb(.26*z,.37*y)+.296*noise(z*1.48,y*1.7)
      const width=arch(z,y*.15)+.98*sin(y*.26)+1.2*sin(z*.22)
      const x=side*(width+protrusion+k*11+max(0,-z-9)*.34)
      const top=y+fb(z*.18,x*.32)*a*2.15
      p.push(x,top,z);uv.push(z/3,y/3)
      const c=color('#844125').lerp(color('#e89642'),.37+.27*protrusion)
      colors.push(...c.multiplyScalar(.78+.22*sin(.47*y+.13*z)))
      const q=p.length/3-1
      if(i&&j){
        if(k)indices.push(q,q-w-1,q-w-2,q-1,q,q-w-2)
        else indices.push(q-w-2,q-w-1,q,q-w-2,q,q-1)
      }
      if(k){
        if(i===0&&j)indices.push(q-w-1-ring,q-w-1,q,q-w-1-ring,q,q-ring)
        if(i===w&&j)indices.push(q-ring,q,q-w-1,q-ring,q-w-1,q-w-1-ring)
        if(j===0&&i)indices.push(q-ring,q,q-1,q-ring,q-1,q-1-ring)
        if(j===h&&i)indices.push(q-1-ring,q-1,q,q-1-ring,q,q-ring)
        // Adjacent strips reuse their boundary vertices.
      }
    }
    // increasing i is -Z, increasing j is up, normal +X on the left wall
    if(side===1)indices.reverse()
    const g=faces(p,colors,indices)
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    add(g,mat('Rock'))
    for(let j=0;j<310;j++){
      const z=r(-19,21),y=r(-.8,23.41),s=r(.52,2.81)
      const x=side*(arch(z,y*.15)+.98*sin(y*.26)+1.2*sin(z*.22)+max(0,-z-9)*.34+.45)
      const c=color('#a14c21').lerp(color('#e79b49'),r(.06,.91))
      stoneAt(tone(c,r(.63,1.14)),[x,y,z],[s,s*r(.76,1.56),s*r(.63,1.2)],[r(-.32,.32),r(-.57,.62),side*r(.19,.72)],6,j%13)
      for(let l=0;l<3;l++){
        const w=r(.17,.52)*s
        stoneAt(tone(c,r(.55,1.15)),[x-side*s*.68,y+r(-s,s),z+r(-s,s)],[w,w*r(.58,1.42),w],[.15,r(-1,1),.41*side],3,l)
      }
    }
  }
}
export function compose(){
  ground('Land',-38,-86,38,38,393,557,(x,z)=>[floor(x,z),color('#ba7340').lerp(color('#f9de9d'),.69+.24*fb(x*.6,z*.64))])
  cave()
  for(let i=0;i<5600;i++){
    const z=r(-29,17),side=i%2?1:-1,x=side*r(.04,10.8)
    const s=abs(x-1.1)<1.62?r(.014,.076):r(.05,.63)*r(.18,1.06)
    const c=color('#be6e35').lerp(color('#ffe3a0'),r())
    stoneAt(c,[x,floor(x,z)-s*.14,z],[s,s*r(.32,.87),s*r(.55,1.46)],[r(-.55,.35),r(0,tau),r(-.26,.26)],i%9===0?4:1,i%11)
  }
  for(const side of [-1,1])for(let j=0;j<67;j++){
    const z=r(-27,17),x=side*r(3.42,9.86),s=r(.34,1.91)
    stoneAt(tone('#efd4a2',r(.54,1.18)),[x,floor(x,z)+s*.18,z],[s,s*r(.43,1.8),s*.96],[.31,r(0,tau),side*r(.16,.73)],6,j%9)
  }
  for(const [x,z,w,h,d] of [[-7.47,-34,4.38,46,-.181],[-12,-31,4.72,36,-.19],[10.9,-53,4.6,37,.07],[16.5,-47,5.6,45,.023],[-9,-44,4.8,34,.07]]){
    prism([x,-.9,z],[w,h,w*.95],[0,0,d],x>8?'#c4f9f4':'#4cb0be',2)
    for(let j=0;j<34;j++){
      const a=tau*j/34,t=r(.77,1.42),size=w*r(.12,.38)
      const c=color('#3d8d9d').lerp(color('#c7f9ee'),r())
      prism([x+cos(a)*t*w,-.54,z+sin(a)*t*w],[size,h*r(.33,.91),size],[r(-.061,.09),0,d+r(-.07,.072)],c,j%7,j%4?'Crystal':'Glacier')
    }
  }
  for(let j=0;j<29;j++){
    const x=r(-15,16),z=r(-31,-17)
    if(abs(x-1)<3.41)continue
    cluster(x,floor(x,z),z,r(2.55,12.13),j%2?'#b9f1ec':'#e0ede2',15)
  }
  for(let j=0;j<22;j++)stoneAt('#564c4a',[r(-23,21),4,r(-74,-62)],[7,r(16,37),10],[.27,r(0,PI),.17],8,j%7)
  // Interlocking roof ledges leave a broken slot over the salt spires.
  for(const side of [-1,1])for(let i=0;i<95;i++){
    const z=r(-11,5),y=r(11.2,26.2),h=r(1.1,3.46)
    const taper=.158*max(0,y-13.3)
    const x=side*(10.78-taper+fb(y*.34,z*.29)+.087*z)
    const rock=side<0?'#c4551e':'#71432a'
    stoneAt(tone(rock,r(.41,1.09)),[x,y,z],[h*1.04,h,h*1.18],[.17,.16,.51*side],6,i%9)
    if(i%4===0){
      for(let n=0;n<6;n++){
        const u=x-side*(h*.62+r(.073,.39)),b=y-h*.55
        prism([u,b,z+r(-.68,.68)],[.17,r(.48,1.74),.19],[.21,.1,PI+side*.16],'#ffdfad',n)
      }
    }
  }
  for(let j=0;j<84;j++){
    const x=r(-4.42,.74),z=r(9.5,14.1),s=r(.21,.86)
    stoneAt(tone('#695045',r(.47,1.16)),[x,floor(x,z)-.29*s,z],[s,r(.41,1.12)*s,1.26*s],[.39,.43,-.33],4,j%7)
  }
  for(let i=0;i<120;i++){
    const x=r(-4.19,6),z=r(-18,-10)
    if(abs(x-.53)<1.91)continue
    const s=r(.07,.33)
    prism([x,floor(x,z)-.11,z],[s,s*r(2.11,7.52),s],[.063,.17,r(-.44,.44)],'#baf7ff',i%5)
  }
  pilgrim(1.39,floor(1.39,-3),-3,1.82,'#ac2111')
  return {title:'Hang tinh thể',aspect:.5,fov:68,views:[{n:0,eye:[0,3.26,18],target:[0,6.94,-1]}],
    near:.085,far:260,sun:v(.26,.94,-.34).normalize().toArray(),skylight:.31,energy:12.9,exposure:.47,
    mist:[16,121],air:[.61,1.14,1.29],haze:.19,bloom:.21,
    horizon:[2.1,3.21,3.52],zenith:[.77,1.64,2.39],
    lights:[[0,13,-7,6820,1,.49,.13,3.4],[-1,6,-26,2600,.4,.93,1,2.12],[1,4,2,978,1,.59,.24,1.47],
      [2,31,-24,22738,.39,.92,1,4.1],[-5,24,-2,7300,1,.54,.13,3.8]],
    grid:{galleryShells:2},lots:[],foliage:{}}
}
