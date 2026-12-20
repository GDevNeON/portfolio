import {T,faces,shape,cast,tau,cos,sin,abs,r,tone,color,noise} from './form.js'

// Stepped growth around the prism, narrow bevel faces between distinct facets.
// Use separate normals per crystal face. The top termination has its own slope.
function habit(seed,n=6){
  return shape('prism'+seed+'_'+n,()=>{
    const pts=[],ink=[],uv=[]
    function face(a,b,c,tint){
      const dir=b.clone().sub(a).cross(c.clone().sub(a))
      if(dir.lengthSq()<1e-17)return
      for(const p of [a,b,c]){
        pts.push(...p);ink.push(...tint);uv.push(p.x+p.z,p.y)
      }
    }
    const lower=new T.Vector3(0,0,0),tip=new T.Vector3(.22*cos(seed),1,.15*sin(seed))
    let prev
    for(let k=0;k<9;k++){
      const t=[0,.018,.31,.312,.32,.68,.682,.84,.86][k]
      const radius=[.82,.964,1.01,.998,.947,.94,.91,.896,.827][k]
      const ring=[]
      const v=i=>{
        const a=tau*i/n
        const d=radius*(1+.051*noise(cos(a)*2+seed,sin(a)*2))
        return new T.Vector3(d*cos(a)+t*.09,t+(k===0?0:.043*d*cos(a+.67*seed)),d*sin(a))
      }
      for(let i=0;i<n;i++){
        const p=v(i)
        for(const s of [-1,1])ring.push(p.clone().lerp(v(i+s),.032))
      }
      for(let i=0;i<n*2;i++){
        const j=(i+1)%(n*2)
        const c=color(i%2?'#b4e2ed':'#fbffff').lerp(color('#fffcea'),.13+.27*abs(sin(i*9+seed)))
        c.multiplyScalar((.76+.23*sin(i*29+seed))*(.82+t*.33))
        if(k===0)face(lower,ring[i],ring[j],c)
        else{
          face(prev[i],ring[i],ring[j],c)
          face(prev[i],ring[j],prev[j],c)
        }
        if(k===8)face(ring[i],tip,ring[j],tone('#edffff',r(.63,1)))
      }
      prev=ring
    }
    const g=faces(pts,ink)
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    return g
  })
}
export function prism(p,s,angles,c,seed=0,kind='Crystal'){
  cast(habit(seed),kind,c,p,s,angles)
}
export function cluster(x,y,z,s,c,number=23){
  for(let i=0;i<number;i++){
    const a=i*2.399,t=Math.sqrt(i/number),h=s*(1-.71*t)*r(.74,1.23)
    const w=h*r(.061,.17)
    prism([x+.36*s*t*cos(a),y-.079*s,z+.36*s*t*sin(a)],[w,h,w*r(.62,1.08)],
      [r(-.159,.11),-a,-t*.63],tone(c,r(.68,1.13)),i%7)
  }
}
