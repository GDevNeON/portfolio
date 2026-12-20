import {v,PI,tau,sin,cos,abs,r,fb,tone,color,block,rod,column,torus,lathe,wire,oval,stoneAt,shape,loft,cast} from './form.js'
import {bush,tree,meadow} from './growth.js'
import {east,west,landscape,bed,banks,road} from './basin.js'
import {minaret,span,fraction,town} from './stonework.js'
import {court,cloister,spire,terraces} from './citadel.js'
const sun=v(-.58,.66,-.41).normalize(),fov=2*Math.atan(238/945)*180/PI

function peaks(){
  // Six independent outcrops, rooted in rock. Vertical fans are weathered
  // along their growth directions; the outer blades sweep over the valley.
  for(const [x,z,size,count] of [[-68,-303,.93,92],[-36,-248,.32,28],[-120,-222,.39,24],[-119,-59,.31,17],[166,-284,.71,14],[-253,-334,.52,17]]){
    for(let j=0;j<count;j++){
      const a=j*2.399,u=Math.sqrt((j+.5)/count)
      const tx=x+cos(a)*u*41*size,tz=z+sin(a)*u*31*size
      const h=size*(121-61*u*u)*r(.76,1.42)
      const w=size*r(4.12,13.56)
      const lean=x>0?.33+cos(a)*.32:cos(a)*(.12+u)*r(.67,1.23)-.077
      const c=color('#263567').lerp(color('#77b2ea'),r(.14,.93))
      spire([tx,1,tz],[w,h,w*r(.45,1.1)],lean,PI+r(-.47,.47),j%8,c)
    }
  }
  for(let j=0;j<21;j++){
    const a=j/21,w=r(2.4,6.2)
    spire([-42-a*27,r(-2,4),-12-a*19],[w,r(11,23)+a*37,w*1.18],.94+r(-.26,.24),r(-.31,.26),j%6,'#677894')
  }
  for(let j=0;j<95;j++){
    const a=j*2.399,d=r(497,752)
    stoneAt('#998ba1',[d*cos(a),3,d*sin(a)],[r(14,69),r(9,24),r(15,44)],[.19,a,r(-.41,.39)],6,j%12)
  }
}

function palace(){
  const white='#efebd9',lapis='#3537b7',gold='#c99745'
  const x=53,z=7,y=18.1
  const front=12.8
  // Walkway on a masonry drum. Paving laid in concentric courses.
  column('Limestone',white,[x,12.89,front],5.72,10.2,.94,72)
  for(let i=0;i<96;i++){
    const a=tau*i/96
    const place=(d,h)=>[x+d*sin(a),h,front+d*cos(a)]
    for(let j=0;j<13;j++){
      const d=2.11+j*.258
      block('Limestone',tone(white,r(.87,1.08)),place(d,y-.075),[tau*d/96-.007,.154,.251],[0,a,0])
    }
    if(a<1.78||a>4.23){
      for(let j=0;j<6;j++)block('Limestone',tone('#ab998b',r(.78,1.1)),place(5.39,y-.26-j*.39),[.348,.383,.28],[0,a,0])
      if(a>.53&&a<tau-.53){
        block('Limestone',white,place(5.377,y+.16),[.346,.5,.28],[0,a,0])
        block('Copper',gold,place(5.377,y+.445),[.351,.063,.313],[0,a,0])
        if(i%4===0)column('Limestone',white,place(5.377,y+.55),.12,1.1,.93,12)
      }
    }
  }
  column('Azure',lapis,[x,y-.008,front],2.017,.074,1,96)
  for(let j=0;j<12;j++){
    const a=j*tau/12
    wire('Copper',gold,[[x,y+.046,front],[x+.89*sin(a+.22),y+.051,front+.89*cos(a+.22)],
      [x+1.82*sin(a),y+.055,front+1.82*cos(a)],[x+.89*sin(a-.22),y+.05,front+.89*cos(a-.22)],[x,y+.046,front]],.026,5)
  }
  for(const d of [1.92,2.08,2.63,4.82])torus('Copper',gold,[x,18.114,front],d,.031,[PI/2,0,0],96)
  for(const side of [-1,1]){
    minaret(x+side*4.44,y-.5,z+.69,side<0?2.33:1.6,side<0?15.62:9.22,true)
    for(let i=0;i<4;i++){
      const u=x+side*(4.2+i*1.41),w=z-6.7-i*2.48
      minaret(u,5.6,w,1.37,17.2+i*.74)
      block('Limestone',white,[u,11.6,w],[4.1,17,4.32],[],true)
      for(const k of [-1,0,1])block('Glass','#423d65',[u+k*.81,18.27,w+2.18],[.35,1.44,.11])
    }
  }
  for(const k of [-1,1])block('Plaster',white,[x+3.44*k,20.92,z-4.12],[2.43,6.31,8.04],[],true)
  block('Plaster',white,[x,23.82,z-4.12],[4.52,.51,8.04])
  block('Timber','#4f3531',[x,20.8,z-7.79],[4.41,5.62,.15])
  for(let i=0;i<16;i++){
    const dx=(i-7.5)*.269
    block('Timber',tone('#743e24',.93+.13*sin(i)),[x+dx,20.77,z-7.63],[.256,5.46,.145])
  }
  for(let i=0;i<3;i++)block('Copper',gold,[x,18.9+i*1.84,z-7.541],[4.38,.081,.057])
  lathe('Azure',lapis,[x,24.01,z-4.12],[[.013,0],[5.88,.01],[5.57,.32],[4.76,1.08],[3.58,2.22],[1.76,2.93],[.05,3.28]],72)
  for(let i=0;i<44;i++){
    const a=tau*i/44
    const at=(s,h)=>[x+s*sin(a),h,z-4.12+s*cos(a)]
    wire('Copper',gold,[at(5.88,24.05),at(5.57,24.36),at(3.58,26.27),at(.12,27.34)],.039)
  }
  span(x,y+2.1,z+.76,4.26,2.06,1.95,white,'#c9c3ee')
  for(const k of [-1,1])for(let i=0;i<3;i++){
    const px=x+k*(2.31+i*.36)
    column('Limestone',white,[px,y+1.34,z+2.12],.165,2.91,.85,16)
    for(const h of [0,.22,2.62])column('Copper',gold,[px,y+h,z+2.12],.233,.114,1,16)
  }
  for(let i=0;i<=36;i++){
    const a=PI*i/36,d=2.84
    const pt=(s,h)=>[x+s*cos(a),y+2.11+s*sin(a),z+h]
    block('Azure',i%2?lapis:'#5495e0',pt(d,1.831),[.51,.224,.226],[0,0,a])
    block('Copper',gold,pt(d,1.961),[.31,.042,.061],[0,0,a])
    if(i%3===0)oval('Glow','#82c9ff',pt(d,1.996),[.068,.064,.054],[],10)
  }
  for(let j=0;j<3;j++){
    const px=x-1.42+1.16*j,pz=front-.4+sin(j*5)
    column('Cloth',['#886145','#4f6892','#be6239'][j],[px,y+.485,pz],.204,.83,.62,10)
    oval('Shell','#b6905d',[px,y+1.021,pz],[.12,.157,.127])
    for(const k of [-1,1])rod('Bark','#462e21',[px+k*.084,y,pz],[px+k*.074,y+.29,pz],.058)
  }
  cloister()
}
function grove(){
  const x=56.8,z=7
  for(const k of [-1,1])for(let j=0;j<20;j++){
    const u=x+k*r(5.4,13),w=z+r(-6,9),base=bed(u,w)
    if(base>8)bush(j%3?'#7b971d':'#cda52e',[u,base+.42,w],r(.51,2.3),j,true)
  }
  tree(63.8,17.41,12.4,8.1,'#aaca16',-.19,true)
  tree(46.72,16.95,8.41,5.64,'#e18b2c',-.26,true)
  tree(66.4,16.84,16.54,25.66,'#435d1e',-.404,true)
  tree(51.9,17.18,2.46,6.7,'#929f24',-.58)
}

function rivers(){
  // Arches straddle a single channel. Footings sink into the submerged bed.
  for(let j=-1;j<=1;j++){
    const x=62+17*j
    span(x,5,-98,14.6,10.63,6.4,'#927563','#ccad83')
    for(const k of [-1,1]){
      const u=x+8.5*k
      column('Limestone','#968372',[u,.86,-98],2.01,10.34,.64,16)
      if(k===1||j===-1)fraction(u,-98,4.28,j+3)
    }
  }
  for(const k of [-1,1])for(let j=0;j<9;j++){
    const x=62+k*(25.5+j*2.2),z=-98
    stoneAt('#8e725d',[x,4.6-j*.21,z],[3.64,10-j*.36,5.1],[.05,0,.018],7,j)
  }
  for(const side of [-1,1]){
    for(let j=0;j<28;j++){
      const x=62+side*(25.14+j*.45),d=17.44-.236*j
      for(let k=0;k<7;k++)block('Limestone',tone('#c4a783',.81+.14*sin(k*j)),[x,d-.152,-98+(k-3)*.96],[.452,.341,.958])
      block('Masonry','#715a54',[x,d*.5-2.24,-98],[.466,d+3.92,6.31])
    }
  }
  span(-16,3.29,-14.8,10.44,5.36,3.86,'#976852','#c8a06b')
  for(const k of [-1,1]){
    column('Limestone','#83584b',[-16+k*6.14,.13,-14.8],1.27,7.96,.97,18)
    fraction(-16+k*6.7,-14.8,4.89,2)
  }
  for(let j=0;j<1204;j++){
    const z=r(-184,51),inner=j%2===0?east(z):west(z)
    const side=j%4<2?1:-1
    const x=inner+side*r(5.6,18.3)
    const d=banks(x,z),y=bed(x,z)
    if(abs(d-.35)>2.71||y<-.98||Math.hypot(x-54,z-7)<9)continue
    const h=r(.42,3.61)
    const c=color('#8f786c').lerp(color('#d3b285'),r())
    stoneAt(c,[x,y-.68*h,z],[h*.51,h,h*r(.3,.72)],[.04,r(0,PI),r(-.19,.19)],5,j%13)
    for(let i=0;i<4;i++){
      const a=x+r(-1.1,1.1)*h,b=z+r(-1,1)*h
      const s=r(.071,.43)
      stoneAt(tone(c,r(.63,1.13)),[a,bed(a,b)-s*.22,b],[s,s*.76,s*r(.72,1.6)],[.27,r(0,tau),.14],2,i)
    }
  }
}

function cataract(x,z,height,dir){
  const shelf=shape('fall',()=>loft(17,12,(t,a,pole)=>{
    const d=pole?0:.55+.42*t+.083*sin(t*52)
    return [cos(a)*d,t,d*sin(a)+2.4*(1-t)**2+.08*sin(t*24),tone('#bdf9fb',.87+.11*sin(17*t+a))]
  }))
  for(let j=0;j<23;j++){
    const u=(j-11)*.134
    cast(shelf,j%5?'Glacier':'Foam','#b3f5ff',[x+cos(dir)*u,-.23,z-sin(dir)*u],[r(.09,.27),height+.34,r(.29,.64)],[0,dir,0])
    for(let i=0;i<14;i++){
      const a=r(0,tau),d=r(.11,1.69)
      oval('Foam','#bef6ff',[x+u*cos(dir)+sin(dir)+d*cos(a),r(.02,.42),z-u*sin(dir)+cos(dir)+d*sin(a)],[.17,.07,.211],[],6)
    }
  }
}
export function compose(){
  const grid=landscape()
  peaks()
  const lots=town(-44,11,-211,58)
  rivers()
  court(palace)
  grove()
  for(const [z,k,side] of [[-9,west,-1],[-43,west,-1],[-72,east,1]]){
    const cx=k(z)
    let u=0
    while(u<26&&bed(cx+u*side,z)<8)u+=.16
    const x=cx+u*side,h=bed(x,z)
    if(h>7)cataract(x,z,h,-side*PI*.5)
  }
  const field=(x,z)=>{
    const y=bed(x,z)
    if(y<5||y>16||Math.hypot(x-54,z-7)<10||abs(x-road(z))<.91)return NaN
    return y
  }
  const tuftCount=meadow(field,31100,()=>[r(-34,66),r(-78,28),r(.18,.49)],['#be9825','#fbed49'])
  for(let j=0;j<113;j++){
    const x=r(-67,111),z=r(-181,49),y=field(x,z)
    if(!Number.isFinite(y)||fb(x*.071,z*.04)<.27)continue
    tree(x,y-.19,z,r(1.39,4.86),j%4?'#93982a':'#d78a25')
  }
  terraces()
  // Extend an outcrop to the lip of the front fall.
  for(let j=0;j<9;j++){
    const x=-30+j*.81
    stoneAt('#715954',[x,3.63,-9],[1.52,5.52,2.31],[0,.038,.016],6,j)
  }
  cataract(-22.55,-9,8.91,PI*.5)
  return {title:'Thung lũng hoàng kim',views:[{n:0,eye:[0,31,80],target:[0,26.6,20]}],
    grid,lots,foliage:{tuftCount},water:{near:125,far:880,tint:[.021,.65,.76]},fov,aspect:1920/476,
    sun:sun.toArray(),near:.18,far:1600,mist:[124,868],haze:.49,air:[1.07,.81,1.61],
    horizon:[7.6,3.9,6.72],zenith:[.17,.11,.83],cloud:[12.6,8.43,11.83],skylight:.48,skyHeight:.19,skySign:1,cloudStrength:.91,
    lights:[[44,25,11,14630,1,.82,.46,4.4],[53,20.33,11,962,.33,.59,1,1.7],
      [-43,27,-205,73181,.69,.7,1,10],[6,28,-17,47218,1,.86,.44,11],[-115,71,-217,153740,.32,.69,1,15]],
    bloom:.41,energy:10.81,exposure:-.16}
}
