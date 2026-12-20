import {cast,shape,loft,cos,sin,fb,tone,PI,abs} from './form.js'

// Rock beds wrap a vertical spine. Successive rings share their fault planes,
// instead of independent pillow-shaped boulders piled in vertical stacks.
function keyStone(seed){
  return shape('dyke'+seed,()=>loft(10,10,(t,a,pole,i)=>{
    const h=[0,.026,.19,.46,.51,.78,.84,.93,.974,.994,1][i]
    const width=[0,.91,1.05,.91,.939,.846,.887,.92,.84,.62,0][i]
    const f=fb(seed*5+cos(a)*3.4+h,sin(a)*4.3+h*.79)
    const r=width*(.93+.096*f+.13*cos(5*a+seed)+.063*sin(3*a-.9*seed))
    const u=.31*h+.068*sin(seed+t*4.71)
    const top=i>7
    const y=h+width*(.036*f+.048*sin(a+seed)*(.42+.73*h))
    const c=tone(top?'#f9ebd1':i===5?'#6b657c':'#948394',.74+.19*h+.29*f+.17*sin(a*3-seed))
    return [u+r*cos(a),y,r*sin(a)+.065*sin(12*t+seed),c]
  }))
}
export function escarpment(x,z,level,angle,extent,i){
  const h=level+2.07+.57*cos(4*i)
  const anchor=(d,s)=>[x+d*sin(angle)+s*cos(angle),-2.76,z+d*cos(angle)-s*sin(angle)]
  for(let j=0;j<3;j++){
    const a=.49*sin(j*1.72+i)
    const p=anchor(j===0?.47:-.43-.69*j,(j-1)*.49*extent)
    const top=h*(1-j*.163)+1.3*a
    cast(keyStone((i+j*3)%8),'Rock',j%2?'#978f91':'#9d8a82',
      p,[extent*(.72+.16*cos(i+j)),top,1.53+.32*sin(i*3+j)],[a*.11,angle+.17*j,.069*cos(i)])
  }
}
export function buttress(x,y,z,w,d,j,col){
  cast(keyStone(j%8),'Rock',col,[x,-2.43,z],[w,y+2.43,d],[.021*sin(j),j*2.399,.05*cos(5*j)])
}
export function foamingPool(){
  // A low crown forms around each impact. Inner troughs and a corrugated
  // down-current rim provide different silhouettes from either side.
  for(let j=0;j<18;j++){
    const n=j%4,x=-19.86+.148*j,z=-21.54+.41*sin(j*2.39)
    const g=shape('breaker'+n,()=>loft(7,10,(t,a,pole,i)=>{
      const h=[0,.05,.22,.34,.92,.97,.19,.09][i]
      const s=[0,.64,.95,1,.89,.78,.49,0][i]
      const crest=abs(sin(3*a+n)*cos(5*a+2*n))**.69
      const d=s*(1+.29*cos(4*a+3.82*n)+.13*sin(a*7))
      return [cos(a)*d,h*(.37+.79*crest),sin(a)*d+.28*t,tone('#cbffff',.71+.31*crest+.17*sin(a))]
    }))
    cast(g,'Foam',j%2?'#bbf6ff':'#d6faff',[x,3.985,z],[.242+.13*cos(j),.46+.3*cos(3*j),.32+.14*sin(j)],[0,j*PI/6,0])
  }
}
