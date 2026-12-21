import {T,shape,scene,flush,r,fb,noise,color,sin,cos,tau,PI,abs,loft,cast,wire,torus,block,column,oval,tone} from './form.js'
import {escarpment} from './faults.js'
import {stoneAt} from './outcrop.js'
import {cumulus,billow} from './clouds.js'
import {bed,banks} from './basin.js'

// Model the whole entry court on its own axis. Bake a rigid transform into
// each instance so physics, reflections and Blender all see the same doorway.
export function court(build){
  flush()
  const begin=scene.children.length
  build()
  flush()
  const turn=new T.Matrix4().makeTranslation(57.15,.43,6.7)
    .multiply(new T.Matrix4().makeRotationY(-1.035))
    .multiply(new T.Matrix4().makeTranslation(-53,0,-7))
  const matrix=new T.Matrix4()
  for(const mesh of scene.children.slice(begin)){
    if(!mesh.isInstancedMesh)throw Error('Expected court instances')
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      mesh.setMatrixAt(i,matrix.premultiply(turn))
    }
    mesh.computeBoundingSphere()
  }
}

export function cloister(){
  const chalk='#ebedf2',cobalt='#30429b',brass='#d7994d'
  // Transverse ambulatory, stepped cornices and slate tiles on both slopes.
  for(const k of [-1,1]){
    const cx=53+k*8.42
    block('Plaster',chalk,[cx,18.39,2.05],[8.7,9.37,6.18],[],true)
    for(let j=0;j<6;j++){
      const x=cx-3.68+j*1.47
      column('Limestone',chalk,[x,20.05,6.27],.174,4.13,.84,20)
      for(const y of [18.24,21.75,22])column('Copper',brass,[x,y,6.27],.253,.112,1,20)
      block('Glass','#193a61',[x+.46,20.47,5.19],[.67,2.64,.127])
      if(j<5)for(let m=0;m<=13;m++){
        const a=(m+.5)*PI/14
        block('Limestone',tone(chalk,.78+.12*cos(9*a)),[x+.735+.729*cos(a),21.49+.72*sin(a),6.27],
          [.265,.182,.39],[0,0,a])
      }
    }
    for(let i=0;i<5;i++)block(i===2?'Azure':'Limestone',i===2?cobalt:chalk,[cx,22.23+i*.16,5.76],[9.23,.165,2.17+i*.16])
    for(const f of [-1,1])for(let j=0;j<11;j++){
      for(let n=0;n<20;n++){
        const x=cx-4.62+n*.48+(j%2)*.152
        block('Azure',tone(cobalt,.61+.32*noise(n*.35,j*.65)),[x,23+j*.247,2.1+f*(4.92-.458*j)],
          [.471,.11,.68],[-.505*f,0,0])
      }
    }
    if(k===1)for(let i=0;i<7;i++){
      const a=i*PI/6
      const p=[53+3.09*cos(a),20.17+3.09*sin(a),9.21]
      oval('Copper',brass,p,[.137,.154,.15])
      torus('Copper',brass,p,.229,.025,[0,0,0],24)
    }
  }
  for(let i=0;i<2;i++){
    const a=i*PI
    const points=Array.from({length:41},(_,n)=>{
      const t=a+n*PI/40,d=1.49+.26*cos(6*t)
      return [53+sin(t)*d,18.187-.156*(4.2+cos(t)*d),12.8+cos(t)*d]
    })
    wire('Copper','#ebce79',points,.026,6)
  }
  for(const side of [-1,1])for(let i=0;i<3;i++){
    const x=53+side*(6.89+i*1.64)
    block('Plaster',chalk,[x,20.55,5.17],[1.51,5.1,1.61],[],true)
    block('Glass','#274372',[x,20.86,6.02],[.96,2.33,.144])
    for(const k of [-1,0,1])column('Limestone',chalk,[x+k*.485,20.93,6.11],.051,2.68,1,10)
    for(let n=0;n<=12;n++){
      const a=PI*n/12
      block('Limestone',chalk,[x+.497*cos(a),22+.528*sin(a),6.12],[.113,.152,.24],[0,0,a])
    }
  }
  // Curving parapet and flight of stairs descending from the gate.
  for(let j=0;j<36;j++){
    const a=j*.037,t=j*.35
    const x=53+9.46*(1-cos(a)),y=16.74-.128*j,z=17.67+9.46*sin(a)
    block('Masonry','#777485',[x,y*.5-1.6,z],[5.05,y+2.54,.529],[0,a,0])
    for(let i=0;i<8;i++){
      const u=(i-3.5)*.623
      block('Limestone',tone('#a9a8b5',(.69-.016*j)+.21*noise(i,t)),[x+u*cos(a),y-.116,z-u*sin(a)],
        [.607,.25,.36-.039*u],[.334,a,0])
    }
    for(const k of [-1,1]){
      const px=x+2.53*k*cos(a),pz=z-2.53*k*sin(a)
      block('Masonry','#383649',[px,y-5.12,pz],[.37,10.64,.51],[0,a,0])
      block('Limestone',tone('#5565a7',.86-.019*j),[px,y+.28,pz],[.516,.121,.459],[.3,a,0])
      if(j%7===0)column('Copper',brass,[px,y+.47,pz],.117,.32,.6,12)
    }
  }
}

export function spire(p,s,lean,spin,j,base){
  const section=(t,a,pole)=>{
    const q=a+.24*sin(t*4.24+j)+.34*t
    const grain=fb(cos(a)*6.4+j*7+t,sin(a)*5.4+t*3)
    const planes=abs(sin(5*q+.15*cos(8*q)))**.46
    const split=.19*abs(sin(6*q))+.25*planes
    const width=pole?0:sin(t*PI)**.73*(1.29-.28*t)
    const d=width*(.58+split+.157*grain+.047*noise(t*16,13*q))
    const h=t+width*(.031*grain+.038*cos(4*q+.31*sin(t*8)))
    const blade=sin(q*10.3+t*3.1+j)
    const edge=abs(blade)**18
    const tint=color('#64637a').lerp(color('#d8e0ff'),.27+.34*t+.26*grain)
    tint.lerp(color('#73faff'),.72*edge)
    return [d*cos(q)+1.88*t*t+.29*sin(7*t+j)+.096*sin(17*t+j)+.035*sin(23*t+j),h,d*sin(q)+.22*sin(9*t),tint.multiplyScalar(.47+.57*planes+.43*grain)]
  }
  const angle=[.072*sin(j),spin,lean]
  const g=shape('kyanite'+j,()=>loft(34,24,section))
  cast(g,p[2]>-115||j%3?'Rock':'Glacier',base,p,s,angle)
}

export function terraces(){
  // Horizontal beds of fractured limestone expose different rock at each
  // height. Probe the bank in world units to find plate edges on both arms.
  for(let i=0;i<2250;i++){
    const x=r(-54,78),z=r(-151,22)
    const d=banks(x,z)
    if(d<-.7||d>2.14||bed(x,z)<2.1)continue
    if(abs(z+14.8)<4&&abs(x+16)<8)continue
    const angle=Math.atan2(banks(x+.31,z)-banks(x-.31,z),banks(x,z+.31)-banks(x,z-.31))
    const step=r(.44,1.16),length=r(.74,3.1)
    const cap=bed(x,z)
    escarpment(x,z,cap,angle,length,i)
    // Advance the same seeded stream as the old high-frequency rubble.
    for(let k=0;k<10;k++){
      const h=step*k-.17
      if(h>cap+.8)break
      r();r()
    }
  }
  for(const [x,y,z,s] of [[-245,71,-419,19],[-174,69,-354,22],[31,98,-461,19],[90,71,-422,14],[154,64,-453,11],[-41,23,-353,16]]){
    cumulus(x,y,z,s,'#fff1f7')
  }
  for(let j=0;j<164;j++){
    const a=j*tau/164
    const x=56+15.31*cos(a),z=3+16.67*sin(a),y=bed(x,z)
    if(y<2.1||z>13&&x>41&&x<54)continue
    const s=r(1.41,3.19),c=tone('#776276',r(.71,1.19))
    // Spring beds extend beneath the cliff. Keep the water surface clear.
    if(x<46.4&&z<-.37)continue
    stoneAt(c,[x,y*.38-1.21,z],[s,y*.58,s*.93],[.16,a,.22],6,j%7)
  }
  cumulus(34,7.22,9,1.92,'#fff6ed')
  cumulus(32.74,7.46,13.1,1.67,'#fff1ee')
  cumulus(-110,17,-37,3.75,'#fbf6ff')
  cumulus(-123,20,-55,4.3,'#fbf6ff')
  for(let k=0;k<54;k++){
    billow([r(-406,427),r(32,64),r(-610,-535)],[r(17,53),r(1.44,3.72),r(6,15)],k,'#fff1f9',6)
  }
  cumulus(-188,72,-282,13,'#fff1ef')
  cumulus(62,52,-332,13,'#fff1ef')
  for(let j=0;j<82;j++){
    const x=j%2?-198:61, z=j%2?-307:-375
    const s=r(1.8,7.4),a=j*2.399
    billow([x+sin(a)*r(20,47),r(40,83),z+cos(a)*27],[s*1.48,s,s],j,'#fffbff',5)
  }
  // Nested lobes on the sunlit rims of the two cloud towers. The wind
  // shears the high vapour towards the east and frays the lower shelf.
  for(const [cx,cy,cz,width,height] of [[29,64,-370,31,26],[68,52,-394,26,17],
    [-211,69,-329,26,24],[-167,53,-289,20,18],[115,46,-369,22,8]]){
    for(let j=0;j<57;j++){
      const a=j*2.399,u=Math.sqrt((j+.15)/57)
      const h=height*sin(a)*u
      const x=cx+cos(a)*u*width-.36*h
      const stem=5.9-2.86*u+.93*cos(14*j)
      const z=cz+19.1*sin(6.13*j)
      billow([x,cy+h,z],[1.22*stem,stem,.97*stem],j,'#ffdbda',3)
      if(j%2===0)billow([x-stem*.42,cy+h+stem*.91,z+.66*stem],
        [stem*.63,stem*.52,stem*.65],j+1,'#ffe2e4',2)
    }
  }
  // The spray drifts up the ravine in narrow streaks.
  for(let i=0;i<35;i++){
    const f=i/34,y=7.62+3.84*f+1.44*cos(i*4.59)
    billow([27.62+8.12*f,y,15.22+2.32*sin(i*2.4)],
      [1.14+.51*sin(i),.42+.29*cos(i*3.2),1.08],i,'#ffe3de',2)
  }
  // Small edge lobes on the two backlit crowns.
  for(let j=0;j<150;j++){
    const east=j%2,a=j*2.399,d=15+8*sin(.42*j),h=2.74+1.42*cos(j*1.54)
    const x=(east?57:-193)+d*cos(a)*1.92,y=(east?63:68)+d*sin(a)
    billow([x,y,-289-44*east+4*sin(j*2.67)],[h*1.38,h,h*.97],j,'#ffe6ed',2)
  }
  // Thin trailing cloud streets break up the gap between distant cumuli.
  for(let j=0;j<21;j++){
    const x=-232+21.7*j,y=49+14*sin(j*.88)
    billow([x,y,-503+sin(4*j)*33],[22+6*cos(j),1.1+.64*sin(3*j),4],j,'#fff0fe',3)
  }
  // Wind carries a handful of copper leaves from the grove across the stream.
  const leaf=loft(8,6,(t,a,pole)=>{
    const s=pole?0:sin(t*PI)**.79
    return [.46*s*cos(a),t,.046*s*sin(a)+.28*t*t+.2*s*abs(cos(a)),tone('#fcca47',.54+.46*t)]
  })
  for(let i=0;i<66;i++){
    const a=r(0,tau),s=r(.054,.321)
    cast(leaf,'Leaves',i%3?'#ff8631':'#ffcd4c',[r(-12,3),r(20.2,21.61)+.22*cos(a),r(40,48)],[s,s,s],[a,r(0,tau),r(-2,1.1)])
  }
}
