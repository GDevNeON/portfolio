import {T,v,loft,cast,tone,sin,cos,fb,wire,oval} from './form.js'

// Parallel transport around each crotch keeps the furrows running along
// the wood even as a limb changes its plane of curvature.
function limb(knots,steps,segments){
  const spine=new T.CatmullRomCurve3(knots.map(([x,y,z])=>v(x,y,z)))
  const frames=spine.computeFrenetFrames(steps,false)
  const lengths=spine.getLengths(knots.length-1)
  const rings=[]
  for(let i=0;i<=steps;i++){
    const u=i/steps,length=u*lengths.at(-1)
    let k=1
    while(k<lengths.length-1&&lengths[k]<length)k++
    const t=(length-lengths[k-1])/(lengths[k]-lengths[k-1])
    const r=(knots[k-1][3]*(1-t)+knots[k][3]*t)*(segments>30?.73:1)
    rings.push({o:spine.getPointAt(u),x:frames.normals[i],z:frames.binormals[i].negate(),r})
  }
  function wood(i,a){
    const {o,x,z,r}=rings[i]
    const w=a+.013*i+.091*sin(i*.19+a*2)
    const fold=.061*sin(w*5)+.053*cos(w*9-1)+.031*cos(16*w)
    const grain=fb(7*cos(w)+4*sin(w),i*.29)
    const d=r*(1+fold+.036*grain+.018*cos(24*w+i*.11))
    const p=o.clone().addScaledVector(x,d*cos(a)).addScaledVector(z,d*sin(a))
    const light=.77+2.05*fold+.19*grain+.07*sin(17*a-.1*i)
    return [p,light]
  }
  cast(loft(steps,segments,(u,a,pole,i)=>{
    const [p,b]=wood(i,a)
    return [...(pole?rings[i].o:p),tone('#fff0cb',b)]
  }),'Bark','#452823',[0,0,0])
  if(segments<16)return
  for(let j=0;j<24;j++){
    const start=1+(7*j)%Math.ceil(steps*.28),count=Math.round(.33*steps*(1+.38*sin(4*j)))
    const path=[]
    for(let i=start;i<=start+count;i++){
      const a=j*2.399-.012*i+.065*sin(i*.25+j)
      const [point]=wood(i,a)
      path.push(point.toArray())
      if(j%3===1&&i%6===1&&point.y>rings[i].o.y+.36*rings[i].r){
        const q=new T.Quaternion().setFromUnitVectors(v(1,0,0),frames.tangents[i])
        oval('Bark','#af7638',point.toArray(),[.215,.043,.081],q,6)
      }
    }
    wire('Bark',j%3===1?'#76502c':'#28191b',path,.022+.012*cos(4*j),4)
  }
}
export function oak(){
  limb([[66,10.76,16,2.42],[68,24.93,16,2.38],[69.33,29.72,16.92,2.3],[66.27,34.7,16.56,2.08],
    [63.67,37.1,16.38,2.02],[60.79,37.8,17.23,1.83],[56.22,37.99,18.29,1.29],[52.51,38.56,19.26,1.49],
    [49.9,39.66,19.2,.99],[47.96,41.22,18.09,.73],[44.94,43.09,16.95,.44],[40.38,44.1,15,.14]],62,38)
  limb([[63.07,37.63,16.34,1.35],[62.51,39.69,15.19,1.27],[60.61,42.61,13.92,1.74],[59.55,46.62,11.67,1.32],[66,58,7,.14]],27,21)
  limb([[63.87,36.9,16.4,.55],[63.83,37.6,13.34,.41],[62.32,38.59,11.26,.38],[59.36,40.88,10.09,.47],
    [56.89,43.46,8.9,.34],[55.37,44.54,7.82,.17]],20,13)
  limb([[66.57,34.29,15.59,.68],[65.3,35.57,12.48,.59],[69.52,36.52,4.39,.49],[72.46,37.55,-2.7,.5],
    [70.67,39.84,-4.87,.3],[66.66,39.65,-3.86,.23],[60.78,38.24,-3.75,.1]],34,13)
  limb([[70.3,36.49,4.44,.48],[72.21,36.83,-1.62,.42],[73.74,36.2,-5.4,.32],
    [71,37.17,-6.14,.22],[67.47,37.5,-5.92,.18],[63.7,36.69,-4.48,.11],[58.14,36,-2.76,.04]],27,11)
  limb([[73.65,36.17,-5.48,.31],[72.21,35.24,-7.1,.22],[68.89,34.84,-7.2,.12],[66.43,35.59,-6.21,.064],
    [61.12,36.1,-5.72,.017]],20,8)
}
