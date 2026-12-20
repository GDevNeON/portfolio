import {cast,crag} from './form.js'

import {stairs} from './basin.js'

// Small scree and distant rocks share coarse, cleaved shapes. Reserve the
// subdivided silhouette for nearby boulders, independent of viewing direction.
export function stoneAt(c,p,s,angles=[],res=4,seed=0){
  const radius=Math.max(...s)
  if(p[0]>35&&p[0]<59&&p[2]>8&&p[2]<31){
    const {turn,across}=stairs(p[0],p[2])
    if(turn>-.26&&turn<1.66&&across<2.8+Math.max(s[0],s[2]))return
  }
  const density=radius/(1+Math.hypot(p[0],p[2])/120)
  const level=density<.54?0:density<2?1:density<5?2:3
  cast(crag(seed,Math.min(level,res),.43),'Rock',c,p,s,angles)
}
