import {Vector3} from 'three'

// Check a closed indexed solid. Signed volume must be positive.
export function inspect(g,ix){
  const points=g.length/3,edges=new Map()
  function edge(x,y){
    const k=Math.min(x,y)*points+Math.max(x,y),e=edges.get(k)??[0,0]
    e[0]++
    e[1]+=x<y?1:-1
    edges.set(k,e)
  }
  const a=new Vector3(),b=a.clone(),c=a.clone(),normal=a.clone()
  let sixVolume=0,zeroArea=0,area=0
  for(let i=0;i<ix.length;i+=3){
    const x=ix[i],y=ix[i+1],z=ix[i+2]
    edge(x,y);edge(y,z);edge(z,x)
    a.fromArray(g,x*3);b.fromArray(g,y*3);c.fromArray(g,z*3)
    normal.crossVectors(b.sub(a),c.sub(a))
    const s=normal.length()
    if(s<1e-8)zeroArea++
    area+=s*.5
    sixVolume+=a.dot(normal)
  }
  const open=[...edges.values()].filter(([n,w])=>n!==2||w!==0).length
  const round=x=>+x.toFixed(6)
  return {points,faces:ix.length/3,open,zeroArea,volume:round(sixVolume/6),area:round(area)}
}
