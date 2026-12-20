import {T,shape,cast,color,v,tau,r,sin,cos,fb,noise,max,min,clamp} from './form.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

// Domain-warped cumulus lobes. All edges, including the underside, have
// geometry. Directional light, contact shadows and atmospheric perspective
// remain view-dependent. No quad sprites or pictures.
export function tuft(index,level){
  return shape('vapor'+index+'_'+level,()=>{
    const raw=new T.IcosahedronGeometry(1,level)
    raw.deleteAttribute('uv')
    raw.deleteAttribute('normal')
    const g=mergeVertices(raw)
    const pos=g.attributes.position,cols=[]
    for(let i=0;i<pos.count;i++){
      const {x,y,z}=v().fromBufferAttribute(pos,i),k=index*17
      const a=fb(x*1.76+k+.42*z,z*2.36+1.4*y),b=fb(y*4.67+k+.51*x,z*5.19-1.27*x)
      const m=fb(x*13.8+y*5+k,z*19.4-y*4.1)
      const s=1+.141*a+.083*b+.037*m+.028*noise(k+x*45,z*43+y*22)
      const yy=y<-.37?-.37+(y+.37)*.53:y
      pos.setXYZ(i,s*x+.24*yy,s*yy+.073*a,s*z)
      const c=color('#7698c3').lerp(color('#fcfcff'),clamp(.56+.64*y+.09*a+.04*b))
      cols.push(...c)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(cols,3))
    g.computeVertexNormals()
    return g
  })
}
export function billow(p,scale,j=0,hue='#ffffff',level=11){
  cast(tuft(j%7,level),'Cloud',hue,p,scale,[.08*sin(j),.19*cos(j),.066*sin(j*7)])
}
export function cumulus(x,y,z,s,hue='#ffffff',rich=false){
  const count=rich?53:19
  billow([x,y,z],[s*1.17,s,s],2,hue,rich?29:13)
  for(let j=0;j<count;j++){
    const f=j/count,a=tau*2.4*j,d=r(.71,1.07)
    const w=s*(.44-.31*f)*r(.61,1.19)
    const dy=r(-.69,.91),horizontal=Math.sqrt(1-dy*dy)
    const u=x+cos(a)*d*s*horizontal*1.11,m=y+dy*s,k=z+sin(a)*d*s*horizontal
    billow([u,m,k],[w*r(.77,1.34),w*r(.71,1.21),w],j,hue,rich&&f<.46?16:7)
    if(rich&&j%2===0)for(let l=0;l<4;l++){
      const b=l*1.571+r(-.24,.31),q=w*r(.15,.41)
      billow([u+w*.94*cos(b),m+r(-.44,.61)*w,k+w*.91*sin(b)],[q,q*r(.68,1.35),q],l,hue,5)
    }
  }
}
export function bank(x,y,z,rx,rz,count,s,base='#daeaff'){
  for(let i=0;i<count;i++){
    const a=i*2.399,b=r(.46,1.31),q=s*r(.34,1.23)
    billow([x+rx*cos(a)*b,y+r(-.41,.49)*s,z+rz*sin(a)*b],[q*r(1.27,2.11),q,q*1.12],i,base,min(10,max(4,Math.round(q/s*9))))
  }
}
