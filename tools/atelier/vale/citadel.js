import {T,shape,scene,flush,r,fb,noise,color,sin,cos,tau,PI,abs,loft,cast,wire,torus,block,stoneAt,column,oval,tone} from './form.js'
import {cumulus,billow} from './clouds.js'
import {bed,banks} from './basin.js'

// Model the whole entry court on its own axis. Bake a rigid transform into
// each instance so physics, reflections and Blender all see the same doorway.
export function court(build){
  flush()
  const begin=scene.children.length
  build()
  flush()
  const turn=new T.Matrix4().makeTranslation(56.8,0,7)
    .multiply(new T.Matrix4().makeRotationY(-.66))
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
      return [53+sin(t)*d,18.187,12.8+cos(t)*d]
    })
    wire('Copper','#ebce79',points,.026,6)
  }
  // Curving parapet and flight of stairs descending from the gate.
  for(let j=0;j<36;j++){
    const a=j*.037,t=j*.35
    const x=53+9.46*(1-cos(a)),y=18.08-.167*j,z=17.67+9.46*sin(a)
    block('Masonry','#777485',[x,y*.5-1.6,z],[4.21,y+2.6,.529],[0,a,0])
    for(let i=0;i<8;i++){
      const u=(i-3.5)*.52
      block('Limestone',tone(chalk,.7+.16*noise(i,t)),[x+u*cos(a),y-.153,z-u*sin(a)],
        [.518,.31,.419-.034*u],[0,a,0])
    }
    for(const k of [-1,1]){
      const px=x+2.14*k*cos(a),pz=z-2.14*k*sin(a)
      block('Masonry','#8e8998',[px,y-5.12,pz],[.44,11.54,.51],[0,a,0])
      block('Limestone',chalk,[px,y+.71,pz],[.516,.191,.473],[0,a,0])
      if(j%7===0)column('Copper',brass,[px,y+.93,pz],.117,.32,.6,12)
    }
  }
}

export function spire(p,s,lean,spin,j,base){
  const g=shape('kyanite'+j,()=>loft(57,39,(t,a,pole)=>{
    const q=a+.24*sin(t*4.24+j)+.21*t
    const grain=fb(cos(a)*6.4+j*7+t,sin(a)*5.4+t*3)
    const planes=abs(sin(5*q+.15*cos(8*q)))**.46
    const split=.27*abs(sin(11*q))+.2*planes
    const width=pole?0:sin(t*PI)**.58*(1.19-.32*t)
    const d=width*(.73+split+.11*grain+.054*noise(t*16,13*q))
    const h=t+width*(.09*grain+.04*cos(4*q))
    const blade=sin(q*10.3+t*3.1+j)
    const edge=abs(blade)**18
    const tint=color('#345792').lerp(color('#bad2ed'),.37+.37*t+.18*grain)
    tint.lerp(color('#73faff'),.71*edge)
    return [d*cos(q)+.62*t*t+.31*sin(7*t+j),h,d*sin(q)+.22*sin(9*t),tint.multiplyScalar(.68+.43*planes+.19*grain)]
  }))
  cast(g,'Glacier',base,p,s,[.072*sin(j),spin,lean])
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
    for(let k=0;k<10;k++){
      const h=step*k-.17
      if(h>bed(x,z)+.8)break
      const tint=color('#544b61').lerp(color('#c49e83'),Math.min(.92,.17+h*.066+.18*noise(x,h)))
      const d=r(.37,1.5)
      stoneAt(tint,[x-d*sin(angle),h,z-d*cos(angle)],[length,.71*step,r(.8,1.74)],[.054,angle,.041*noise(z,x)],4,k%5)
    }
  }
  for(const [x,y,z,s] of [[-245,71,-419,43],[-174,69,-354,26],[49,82,-461,32],[89,63,-437,26],[168,48,-481,22],[-41,23,-353,16]]){
    cumulus(x,y,z,s,'#fff1f7')
  }
  for(let j=0;j<164;j++){
    const a=j*tau/164
    const x=56+18.16*cos(a),z=3+20.17*sin(a),y=bed(x,z)
    if(y<2.1||z>13&&x>46&&x<54)continue
    const s=r(.81,2.59)
    stoneAt(tone('#776276',r(.71,1.19)),[x,y*.38-1.21,z],[s,y*.58,s*.93],[.16,a,.22],6,j%7)
  }
  for(let k=0;k<76;k++){
    billow([r(-406,427),r(32,64),r(-610,-535)],[r(21,60),r(2.11,7.77),r(6,16)],k,'#fff1f9',6)
  }
  // Wind carries a handful of copper leaves from the grove across the stream.
  const leaf=loft(13,10,(t,a,pole)=>{
    const s=pole?0:sin(t*PI)**.79
    return [.46*s*cos(a),t,.046*s*sin(a)+.28*t*t+.2*s*abs(cos(a)),tone('#fcca47',.54+.46*t)]
  })
  for(let i=0;i<66;i++){
    const a=r(0,tau),s=r(.054,.321)
    cast(leaf,'Leaves',i%3?'#ff8631':'#ffcd4c',[r(-12,1),r(21.4,23.91)+.22*cos(a),r(40,48)],[s,s,s],[a,r(0,tau),r(-2,1.1)])
  }
}
