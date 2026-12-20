import {shelves} from './shelves.js'
import {windsong} from './windsong.js'
import {T,scene,flush,v,PI,tau,sin,cos,abs,r,fb,tone,color,block,rod,column,torus,lathe,wire,oval,shape,loft,cast} from './form.js'
import {stoneAt} from './outcrop.js'
import {bush as shrub,tree as canopy,meadow} from './growth.js'
import {east,west,landscape,bed,banks,road} from './basin.js'
import {minaret,span,fraction,town} from './stonework.js'
import {court,cloister,spire,terraces} from './citadel.js'
const bush=(c,p,s,j,dense)=>shrub(c,p,s,j,dense,.38)
const tree=(x,y,z,h,c,lean,rich)=>canopy(x,y,z,h,c,lean,rich,.38)
const sun=v(-.58,.66,-.41).normalize(),fov=2*Math.atan(238/945)*180/PI

function peaks(){
  // Six independent outcrops, rooted in rock. Vertical fans are weathered
  // along their growth directions; the outer blades sweep over the valley.
  for(const [x,z,size,count] of [[-70,-321,.97,57],[-33,-259,.32,18],[-112,-212,.16,24],[-108,-77,.11,11],[188,-383,.841,17],[-206,-323,.41,11]]){
    for(let j=0;j<count;j++){
      const a=j*2.399,u=Math.sqrt((j+.5)/count)
      const tx=x+cos(a)*u*41*size,tz=z+sin(a)*u*31*size
      const h=size*(124-68*u*u)*r(.72,1.31)
      const w=size*r(6.5,16.34)
      const lean=x>0?.112+.28*cos(a)+.049*sin(2*a):cos(a)*(.09+u)*r(.72,1.04)+.01
      const c=x>0||x< -200?color('#b48dce'):color('#1e3050').lerp(color('#4376a2'),r(.14,.98))
      spire([tx,1,tz],[x>0?w*1.16:w,x>0?h*1.01:h,w*r(.49,1.17)],lean,(x>0?0:PI)+r(-.47,.47),j%8,c)
    }
  }
  for(let j=0;j<14;j++){
    // Stepped fan on the western slope, with long, almost horizontal ribs.
    const t=j/13
    spire([-77-18*t,0,-180+19*t],[4.4+t*4,29+t*35,8],-1.28+t*.15,PI,j%7,'#687895')
  }
  // Outward sweeping side fans, rooted in the shoulders below the city.
  for(const k of [-1,1])for(let j=0;j<15;j++){
    const t=j/14,w=r(3,8)
    spire([-68+k*(27+9*t),0,-263+r(-24,18)],[w*1.29,27+t*58,w*r(.58,1.25)],
      -(1.48-.8*t+r(-.14,.14)),k>0?0:PI,j%8,j%4?'#49789f':'#b5c4d1')
  }
  for(let j=0;j<24;j++){
    const a=j/24,w=r(2.1,5.3)
    spire([-45-a*8,r(-3,3),-46-a*21],[w,r(6,12)+a*16,w*1.17],-1.03+a*.22+r(-.14,.19),PI+r(-.31,.26),j%6,'#465578')
  }
  // The lower part of the fan comes to rest in the folded western bank.
  for(let j=0;j<13;j++){
    const u=j/12
    spire([-55-21*u,.1,-128-25*u],[3.06+u*2.44,19+u*31,4.64],-.87-.22*u,PI+.12*cos(j),j%6,'#39516b')
  }
  // Thin, sweeping wedges in front of the dark western ridge.
  for(let j=0;j<7;j++){
    const u=j/6
    spire([-47-u*4,1.45,-38-u*3],[3.09,16+9*u,3.8],-.32-.61*u,PI,j,'#566888')
  }
  for(let j=0;j<9;j++){
    const k=j/8
    spire([-84-14*k,12,-51-33*k],[3.5+1.75*k,70+38*k,4.65+2*k],-.78+k*.16,PI,j%7,'#847b8a')
  }
  for(let j=0;j<6;j++){
    spire([-99-j*2,19,-56],[6.06,123+j*5,5.17],-.97+.038*j,PI,j,'#433947')
  }
  for(let j=0;j<7;j++)spire([98+r(-8,8),0,-248],[r(4,9),r(17,35),6],.61,PI,j,'#a67d65')
  for(let j=0;j<95;j++){
    const a=j*2.399,d=r(497,752)
    stoneAt('#998ba1',[d*cos(a),-6,d*sin(a)],[r(14,69),r(5,17),r(15,44)],[.19,a,r(-.41,.39)],6,j%12)
  }
}

function palace(){
  const white='#efebd9',lapis='#3537b7',gold='#c99745'
  const x=53,z=7,y=18.1
  const front=12.8
  // Grade the forecourt towards the stairs. Keep the drum vertical.
  column('Limestone',white,[x,11.89,front],5.46,9.36,.94,72)
  flush()
  // The inlay tubes are authored in local space with identity transforms.
  // Isolate the drum before applying the same grade to every pavement piece.
  const first=scene.children.length
  for(let i=0;i<96;i++){
    const a=tau*i/96
    const place=(d,h)=>[x+d*sin(a),h,front+d*cos(a)]
    for(let j=0;j<13;j++){
      const d=2.11+j*.258
      block('Limestone',tone(white,r(.87,1.08)),place(d,y-.075),[tau*d/96-.007,.154,.251],[0,a,0])
    }
    if(a<1.78||a>4.23){
      for(let j=0;j<6;j++)block('Limestone',tone('#ab998b',r(.78,1.1)),place(5.39,y-.26-j*.39),[.348,.383,.28],[0,a,0])
      if(a>.99&&a<tau-.99){
        block('Limestone',white,place(5.377,y+.037),[.346,.5,.28],[0,a,0])
        block('Copper',gold,place(5.377,y+.312),[.351,.063,.313],[0,a,0])
        if(i%4===0)column('Limestone',white,place(5.377,y+.55),.12,1.1,.93,12)
      }
    }
  }
  column('Azure',lapis,[x,y-.008,front],2.417,.113,1,96)
  for(let j=0;j<8;j++){
    const a=j*tau/8
    const blade=Array.from({length:13},(_,i)=>{
      const u=i/12,b=a+.49*sin(PI*u)
      return [x+2.32*u*sin(b),y+.073,front+2.32*u*cos(b)]
    })
    wire('Limestone','#faf2ec',blade,.044,6)
  }
  column('Limestone','#f6ecd0',[x,y+.07,front],.19,.073,1,12)
  for(const d of [2.34,2.49,2.77,4.82])torus('Copper',gold,[x,18.155,front],d,.031,[PI/2,0,0],96)
  flush()
  const grade=new T.Matrix4().makeTranslation(x,y,8.6)
    .multiply(new T.Matrix4().makeRotationX(.155))
    .multiply(new T.Matrix4().makeTranslation(-x,-y,-8.6))
  const transform=new T.Matrix4()
  for(const mesh of scene.children.slice(first)){
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,transform)
      mesh.setMatrixAt(i,transform.premultiply(grade))
    }
  }
  for(const side of [-1,1]){
    flush()
    const startTower=scene.children.length
    minaret(x+side*4.04,y-.5,z+.69,side<0?3.41:1.72,side<0?16.31:9.28,true)
    if(side<0){
      // A small blue slate spire sits above the white lantern.
      column('Azure','#293d9b',[48.96,40.91,7.69],.84,2.74,.045,28)
      // Scalloped cornice with a needle finial under each tile.
      for(let j=0;j<56;j++){
        const a=tau*j/56
        const pt=(d,h)=>[48.96+d*sin(a),h,7.69+d*cos(a)]
        rod('Azure',lapis,pt(3.79,33.91),pt(3.61,32.61),.184,.04,6)
        rod('Copper',gold,pt(3.81,33.91),pt(3.62,32.6),.031,.62,6)
      }
      column('Azure',lapis,[48.96,29.68,7.69],3.77,.85,1,64)
      // White fluted lantern, blue dress course and tiled line at the eaves.
      column('Plaster','#bbbddd',[48.96,31.86,7.69],3.49,4.06,.97,48)
      for(let j=0;j<32;j++){
        const a=tau*j/32
        column('Limestone',white,[48.96+.829*sin(a),38.95,7.69+.829*cos(a)],.071,1.82,.82,5)
        for(const k of [-1,1]){
          const f=a+k*.083
          rod('Limestone',white,[48.96+3.79*sin(f),33.91,7.69+3.79*cos(f)],
            [48.96+3.61*sin(a),32.5,7.69+3.61*cos(a)],.067,.42,5)
        }
      }
    }
    if(side<0){
      // The seaward tower leans from its foot. Rotate the full lantern,
      // dome, dress courses and drum together, retaining circular sections.
      flush()
      const incline=new T.Matrix4().makeTranslation(48.96,17.6,7.69)
        .multiply(new T.Matrix4().makeRotationZ(-.158))
        .multiply(new T.Matrix4().makeTranslation(-48.96,-17.6,-7.69))
      for(const mesh of scene.children.slice(startTower)){
        for(let j=0;j<mesh.count;j++){
          mesh.getMatrixAt(j,transform)
          mesh.setMatrixAt(j,transform.premultiply(incline))
        }
      }
    }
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
  for(let j=0;j<6;j++){
    const px=x+2.77*cos(j*2.19),pz=front-.4+2.38*sin(j*2.19),floor=y+.055-.156*(pz-8.6)
    column('Cloth',['#886145','#4f6892','#be6239'][j%3],[px,floor+.485,pz],.151,.83,.62,10)
    oval('Shell','#b6905d',[px,floor+1.021,pz],[.11,.137,.127])
    for(const k of [-1,1])rod('Cloth','#a68054',[px+k*.11,floor+.75,pz],[px+k*.241,floor+.414,pz+.06],.057)
    for(const k of [-1,1])rod('Bark','#462e21',[px+k*.084,floor,pz],[px+k*.074,floor+.29,pz],.058)
  }
  for(const side of [-1,1]){
    const u=x+4.04*side
    const radius=side<0?3.41:1.72
    const top=y-.5+(side<0?16.31:9.28)
    // Recessed blue lancet surrounds under the ring course.
    for(let i=0;i<12;i++){
      const a=tau*i/12
      const pt=(d,h,angle=a)=>[u+radius*d*sin(angle),h,z+.69+radius*d*cos(angle)]
      const h=top-radius*2.48
      block('Azure','#426499',pt(.994,h-1.35),[radius*.288,3.96,.15],[0,a,0])
      for(const k of [-1,1])column('Limestone',white,pt(1.015,h-1.35,a+.172*k),.096,4.24,.91,12)
      for(let j=0;j<9;j++){
        const b=PI*j/8
        block('Limestone',white,pt(1.013,h+.67+.81*sin(b),a+.172*cos(b)),[.17,.37,.18],[0,a,b])
      }
    }
  }
  // Deep second arch, crowned with a lapis rosette.
  for(let j=0;j<33;j++){
    const a=PI*j/32,x=53+3.54*cos(a),y=20.9+4.18*sin(a)
    block('Azure',j%2?lapis:'#5370cb',[x,y,9.14],[.36,.43,.72],[0,0,a])
    block('Copper',gold,[x,y,9.52],[.33,.072,.119],[0,0,a])
  }
  for(let j=0;j<12;j++){
    const a=tau*j/12
    block('Azure',lapis,[53+.56*cos(a),24.2+.56*sin(a),9.85],[.74,.218,.22],[0,0,a])
  }
  torus('Copper',gold,[53,24.2,9.95],.89,.069,[0,0,0],48)
  oval('Glass','#768bdc',[53,24.2,9.98],[.41,.41,.172])
  // Stepped gable infill follows both ridges down to the wall plate.
  for(let j=0;j<20;j++){
    const d=3.61-j*.18
    block('Masonry','#555b77',[61.93,27.19+j*.19,11.26],[d*1.97,.205,5.19])
    block('Masonry','#414961',[64.32,21.45+j*.14,15.66],[d*1.97,.151,5.68])
  }
  for(const k of [-1,1]){
    rod('Timber','#29253b',[61.93+k*3.65,27.31,14.57],[61.93,31.1,14.57],.092,1)
    rod('Timber','#29253b',[64.32+k*3.65,21.48,19.06],[64.32,24.42,19.06],.092,1)
  }
  // Projecting slate eaves over a recessed east loggia.
  block('Masonry','#607183',[61.92,21.21,11.3],[5.51,12.26,4.65],[],true)
  for(let j=0;j<5;j++){
    const xx=59.46+1.22*j
    column('Limestone','#bcb8ba',[xx,22.21,13.79],.125,9.49,1,16)
    if(j===4)break
    block('Glass','#173355',[xx+.61,21.67,13.65],[.91,3.28,.17])
    block('Glass','#3b4059',[xx+.61,25.29,13.65],[.91,2.04,.15])
    for(let i=0;i<12;i++){
      const a=PI*i/11
      block('Limestone','#acb8c9',[xx+.61+.54*cos(a),26.24+.63*sin(a),13.81],[.15,.19,.16],[0,0,a])
    }
  }
  for(let i=0;i<20;i++){
    const d=3.67-i*.18
    for(const k of [-1,1]){
      block('Azure',tone('#1e3647',.64+.26*sin(i)),[61.93+k*d,27.3+i*.19,11.26],[.31,.135,6.67],[0,0,-k*.76])
      block('Azure',tone('#253b47',.75+.24*sin(i)),[64.32+k*d,21.52+i*.14,15.66],[.3,.15,6.8],[0,0,-k*.6])
    }
  }
  block('Masonry','#596374',[64.28,17.6,15.82],[5.63,7.59,5.22])
  for(let j=0;j<5;j++){
    const xx=61.83+1.17*j
    column('Limestone','#c3c6bd',[xx,19.18,18.58],.11,4.68,.88,12)
    if(j<4)block('Glass','#303e4e',[xx+.58,19.57,18.47],[.88,2.48,.13])
  }
  // Sloping east wing at the edge of the court.
  block('Plaster','#e4e7ec',[66.22,18.66,5.06],[5.1,11.5,10.81],[],true)
  for(let i=0;i<18;i++)for(const k of [-1,1]){
    const d=3.32-i*.184
    block('Azure',tone('#263a60',.72+.24*sin(5*i)),[66.22+k*d,24.34+i*.168,5.06],[.31,.121,11.73],[0,0,-k*.69])
  }
  for(let i=0;i<5;i++){
    block('Limestone',white,[64.12+1.06*i,21.43,10.52],[.16,6.13,.263])
    if(i<4)block('Glass','#2f4168',[64.65+1.06*i,22.68,10.49],[.62,1.33,.146])
  }
  // The west gallery stands on piers sunk into the rock.
  for(let j=0;j<3;j++){
    const m=37.8+j*3.32
    span(m,19.41,6.1,3.07,5.86,1.36,white,'#e7d5bb')
    for(const k of [-1,1]){
      column('Plaster',white,[m+k*1.56,9.35,6.1],.57,22.4,.7,12)
      column('Limestone',white,[m+k*1.56,24.9,6.1],.31,4.7,.61,14)
      rod('Copper',gold,[m+k*1.56,27.21,6.1],[m+k*1.56,28.2,6.1],.113,.04)
    }
  }
  lathe('Azure','#4c47c5',[42,24.1,9.2],[[.001,0],[3.13,0],[2.8,.43],[1.49,1.22],[.55,1.39],[.11,1.54]],42)
  for(let j=0;j<12;j++){
    const a=j*PI/6
    const p=[42+2.67*sin(a),20.77,9.2+2.67*cos(a)]
    column('Limestone',white,p,.128,6.81,.87,12)
    column('Copper',gold,[p[0],24.08,p[2]],.21,.16,1,12)
  }
  column('Limestone',white,[42,8.24,9.2],3.15,19.1,.94,32)
  for(const k of [-1,1]){
    column('Limestone',white,[42+k*.748,25.95,9.2],.081,1.62,1,8)
    rod('Copper',gold,[42+k*.81,26.74,9.2],[42,27.23,9.2],.078,.8)
  }
  for(let i=0;i<19;i++){
    const a=PI*i/18
    const x=53+3.32*cos(a),y=20.21+3.32*sin(a)
    block('Limestone',white,[x,y+1.01,9.4],[.47,1.5,.67],[0,0,a*.16-.21])
    block('Azure',lapis,[x,y+1.41,9.76],[.32,.34,.14],[0,0,.785])
  }
  cloister()
}
function grove(){
  const x=56.8,z=7
  for(const k of [-1,1])for(let j=0;j<20;j++){
    const u=x+k*r(5.4,13),w=z+r(-6,9),base=bed(u,w)
    if(base>8&&Math.hypot(u-54,w-12)>6.3&&!(u>46&&u<56&&w>11))bush(j%3?'#7b971d':'#cda52e',[u,base+.42,w],r(.51,2.3),j,true)
  }
  tree(59.7,16.81,13.4,6.32,'#aaca16',-.19,true)
  tree(49.64,16.31,6.84,7.76,'#b2c80d',.105,true)
  tree(70.2,12.61,13.4,18.45,'#385117',-.18,true)
  tree(58.9,15.82,20.31,9.19,'#527610',-.12,true)
  tree(50.15,16.13,7.44,4.33,'#b1b80f',.09,true)
  for(let i=0;i<145;i++){
    const x=r(54.1,63),z=r(15,22),y=bed(x,z)
    if(y>3&&x>52.4&&Math.hypot(x-54,z-12)>5.9)bush(i%5?'#496729':'#899715',[x,y+.31,z],r(.51,1.67),i,true)
  }
  for(let j=0;j<7;j++){
    const a=j*.16
    const pt=t=>[71-t*(17+j*.48)+1.9*sin(t*4+j),14+(28.3+j*.22)*Math.sin(t*1.87),16+(.43-a)*6*t]
    // The seven high boughs spring from a fork on the exposed slope.
    const base=pt(0)
    const foot=[base[0]+.32,bed(base[0]+.32,base[2])-.62,base[2]]
    rod('Bark','#36241f',foot,base,1.06,.86,8)
    for(let i=0;i<10;i++){
      const t=i/10
      rod('Bark','#36241f',pt(t),pt(t+.1),.87*(1-t)**1.4,.72)
      if(i<5)continue
      for(let n=0;n<5;n++){
        const [x,y,z]=pt(t+.02*n)
        const end=[x+r(-3,2),y+r(.17,2.39),z+r(-2.4,2.1)]
        rod('Bark','#423127',[x,y,z],end,.13,.29)
        bush(j%3?'#466a21':'#859a23',end,r(.67,2.1),j,true)
      }
    }
  }
  for(let i=0;i<42;i++){
    const x=r(43.1,52.1),z=r(12.6,19.2)
    if(x>44)continue
    const y=bed(x,z)
    if(y>8&&z<15)bush(i%7?'#889818':'#c05514',[x,y+.56,z],r(.47,1.17),i,true)
  }
  for(let j=0;j<62;j++){
    const a=j*2.399,h=r(1.08,2.68)
    const p=[67+4.9*cos(a),35+2.6*sin(a)+r(-.72,.72),9+r(-4,5)]
    rod('Bark','#412b22',[69,30,14],p,.114,.44)
    bush(j%3?'#37501e':'#61752b',p,h,j,true)
  }
  tree(51.9,16.65,2.46,6.7,'#929f24',-.11)
}

function rivers(){
  // Arches straddle a single channel. Footings sink into the submerged bed.
  for(let j=-1;j<=1;j++){
    const x=62+19*j
    span(x,5,-98,j===0?18.6:14.6,11.36,6.4,'#675766','#a79a71')
    for(const k of [-1,1]){
      const u=x+(j===0?10.5:8.5)*k
      column('Limestone','#5d4f61',[u,.86,-98],2.38,10.34,.64,16)
      if(k===1||j===-1)fraction(u,-98,4.28,j+3)
    }
  }
  for(const k of [-1,1])for(let j=0;j<9;j++){
    const x=62+k*(27.5+j*2.2),z=-98
    stoneAt('#8e725d',[x,4.6-j*.21,z],[3.64,10-j*.36,5.1],[.05,0,.018],7,j)
  }
  for(const side of [-1,1]){
    for(let j=0;j<28;j++){
      const x=62+side*(27.14+j*.45),d=17.44-.236*j
      for(let k=0;k<7;k++)block('Limestone',tone('#c4a783',.81+.14*sin(k*j)),[x,d-.152,-98+(k-3)*.96],[.452,.341,.958])
      block('Masonry','#715a54',[x,d*.5-2.24,-98],[.466,d+3.92,6.31])
    }
  }
  // Three concentric masonry ribs brace the larger central arch.
  for(let j=0;j<3;j++){
    const arch=[]
    for(let i=0;i<=48;i++){
      const t=i*PI/48
      arch.push([62+(12+j*.65)*cos(t),5.9+(11.21+j*.81)*sin(t),-94.41])
    }
    wire('Limestone',j===1?'#8a6b5f':'#d5ae69',arch,.167,8)
  }
  for(let k=0;k<9;k++){
    const a=PI*k/8
    stoneAt('#695770',[52+2.08*cos(a),4.24,-96.1+2.47*sin(a)],[1.61,6.63,1.53],[],5,k)
  }
  // Limestone outcrops exposed where the original ridge meets the piers.
  for(const x of [34.5,51.5,72.5,89.5]){
    for(let i=0;i<9;i++){
      const a=i*2.4,h=7.71+2.47*cos(a*2)+.91*sin(a)
      stoneAt(i%3?'#605063':'#574556',[x+1.96*cos(a),h*.41,-95+1.35*sin(a)],
        [1.1+.28*cos(a*2),h*.77,1.53],[.08*cos(a),a,-.085*sin(a)],5,i)
    }
  }
  for(let i=0;i<76;i++){
    const x=34+i*.74,h=.54+.21*cos(i*.29)+.23*sin(i*5.16)
    stoneAt(i%3?'#a59b22':'#cfb629',[x,18.17+h*.13,-95.11+.28*cos(i)],
      [1.21,h,.79],[.03,.23,.04*sin(i)],4,i%6)
  }
  // An eroded land bridge separates the upstream pool from the foot of the falls.
  span(-9,2.74,-27,11.73,4.66,6.31,'#574859','#887060')
  for(let j=0;j<118;j++){
    const x=r(-29,5),z=r(-30.2,-23.9),h=r(.46,1.29)
    const y=9.07-.011*(x+9)**2+.47*fb(x*.43,z*.38)
    stoneAt(tone('#a28d74',r(.58,1)),[x,y-.43*h,z],[1.57,h,1.18],[.13,0,.08],4,j%7)
    stoneAt(tone('#ddbb16',r(.77,1.2)),[x,y+h*.34,z],[1.26,h*.37,1.11],[],3,j%5)
  }
  for(const k of [-1,1]){
    for(let i=0;i<19;i++){
      const x=-9+k*r(6.91,12.4)
      stoneAt('#625564',[x,3.45,r(-29,-25)],[r(1.3,2.3),r(4.74,6.3),2.13],[],5,i%6)
    }
  }
  for(let i=0;i<148;i++){
    const x=32+i*.406,z=-98
    const d=Math.min(1,Math.abs(x-62)/30)
    const y=19.98-2.58*d*d+.42*fb(x*.45,z)
    for(const k of [-1,0,1]){
      stoneAt(tone('#d2ad1f',r(.64,1)),[x,y-1.14,z+2.09*k],[.89,1.54,1.29],[0,.1,.08],3,i%5)
      if(i%7===0)bush('#cca12c',[x,y+.23,z+2.14*k],.43,k+1)
    }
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

function cataract(x,z,height,dir,level=0){
  // Ballistic streamline. Conserve discharge as the water accelerates.
  const speed=2.62,flight=Math.sqrt(2*(height-level+.34)/9.81)
  // Short, folded sheets link the crest to the spray. The cross-section
  // thins as flow accelerates, then breaks up near the impact zone.
  const sheet=shape('veil'+height+'-'+level,()=>loft(19,14,(t,a,pole)=>{
    const time=flight*(1-t),v=Math.hypot(speed,9.81*time)
    const depth=pole?0:speed/v
    const span=pole?0:(.84+.23*sin(t*4)+.18*cos(t*10))*(1+.13*sin(5*a+10*t))
    const u=span*cos(a)+.14*sin(11*t+2*a)*(1-t)
    const y=height+.09-4.905*time*time
    const ripple=.09*cos(u*14+t*6)+.055*sin(u*11-t*5)
    return [u,y,speed*time+depth*.29*sin(a)+ripple,tone('#a6f6ff',.67+.28*cos(8*a)+.16*sin(t*21))]
  }))
  for(const k of [-1,1]){
    const u=k*.74
    cast(sheet,'Glacier',k>0?'#78c5cb':'#6891ac',[x+u*cos(dir),0,z-u*sin(dir)],[1.08,1,.96+.038*k],[0,dir,0])
  }
  const shelf=shape('fall'+height+'-'+level,()=>loft(16,6,(t,a,pole)=>{
    const time=(1-t)*flight
    const d=pole?0:Math.sqrt(speed/Math.hypot(speed,9.81*time))*(1+.097*sin(t*21))
    return [cos(a)*d+.81*sin(t*11)*(1-t)+.35*sin(t*6),height+.11-4.905*time*time,d*.32*sin(a)+speed*time,tone('#c3fbff',.88+.11*sin(17*t+a))]
  }))
  for(let j=0;j<23;j++){
    const u=(j-11)*.162,flow=1.02+.13*sin(j*2.31)+.21*cos(j*.54)
    if(j===3||j===4||j===10||j===17)continue
    cast(shelf,j%4?'Glacier':'Foam',j%3?'#7db9ce':'#e3faff',[x+cos(dir)*u,0,z-sin(dir)*u],[r(.036,.114),1,flow],[0,dir,0])
    for(let i=0;i<5;i++){
      const a=r(0,tau),d=r(.08,1.24)
      oval('Foam','#bef6ff',[x+u*cos(dir)+speed*flight*sin(dir)*flow+d*cos(a),level+r(.02,.32),z-u*sin(dir)+speed*flight*cos(dir)*flow+d*sin(a)],[.16+.14*sin(i*3.1+j),.112+.071*cos(i*4+j),.114],[],6)
    }
  }
}
export function compose(){
  const grid=landscape()
  peaks()
  windsong()
  const lots=town(-41,7.86,-211,31)
  rivers()
  court(palace)
  grove()
  for(const [z,k,side] of [[-64,west,-1],[-92,west,-1],[-109,east,1]]){
    const cx=k(z)
    let u=0
    while(u<26&&bed(cx+u*side,z)<8)u+=.16
    const x=cx+u*side,h=bed(x,z)
    if(h>7)cataract(x,z,h,-side*PI*.5)
  }
  for(let j=0;j<9;j++){
    const x=67.3+j*.55,z=-95+j*.21
    const h=8.13+.89*sin(j)
    stoneAt('#715564',[x,h*.43,z],[2.64,h*.63,3.27],[0,.37,.13],6,j)
    stoneAt('#bb9e69',[x,h-.06,z],[2.89,.86,3.18],[.11,.27,.1],5,j)
  }
  // Pale braided currents in the two pools. Break at dry shoals.
  for(const [cx,cz,length,drift] of [[3,-110,76,-.17],[42,-36,42,.06]]){
    for(let j=0;j<5;j++){
      let run=[]
      for(let k=0;k<=90;k++){
        const u=k/90, z=cz+length*(u-.5)
        const x=cx+drift*(z-cz)+(j-2)*2.68+3.4*sin(10*u+.32*j)+1.48*fb(u*9,2.3*j)
        if(banks(x,z)<-1.9&&k<90)run.push([x,.048,z])
        else{
          if(run.length>4)wire('Foam','#d3fcff',run,(cx>20?.19:1)*(.131+.095*(j%2)),5)
          run=[]
        }
      }
    }
  }
  const field=(x,z)=>{
    const y=bed(x,z)
    if(y<5||y>16||(z>8&&x>44&&x<59)||Math.hypot(x-54,z-7)<10||abs(x-road(z))<.91)return NaN
    return y
  }
  const tuftCount=meadow(field,13400,()=>[r(-34,66),r(-78,28),r(.13,.31)],['#cdad12','#fbed49'])
  for(let j=0;j<78;j++){
    const x=r(-67,111),z=r(-181,49),y=field(x,z)
    if(!Number.isFinite(y)||fb(x*.071,z*.04)<.27)continue
    tree(x,y-.19,z,r(.79,2.2),j%4?'#93982a':'#d78a25')
  }
  terraces()
  // Broken upper edges catch sunlight while the lower beds stay in shade.
  for(let j=0;j<2200;j++){
    const x=r(-47,63),z=r(-163,9),d=banks(x,z)
    if(d<-.8||d>1.9||bed(x,z)<3||Math.hypot(x-53,z-7)<19)continue
    const h=r(1.1,4.93),w=r(.88,2.63)
    const y=bed(x,z)
    stoneAt(tone('#716774',r(.51,1.11)),[x,y-h*.76,z],[w*.85,h,w*.81],[.13,r(0,tau),.08],4,j%9)
    for(let i=0;i<4;i++){
      const size=r(.24,1.02)
      stoneAt(tone(j%5?'#a79379':'#ceb63c',r(.68,1.2)),[x+r(-1,1),y+r(-.39,.36),z+r(-1,1)],[size,.44*size,size*.86],[.18,.35,.06],3,i)
    }
  }
  // Windswept turf colonising the parapet joints, broken ochre rim and scree.
  for(let i=0;i<335;i++){
    const x=r(36.6,87.37)
    const z=-98+(i%2?3:-3)+r(-.41,.41)
    const size=r(.08,.39)
    stoneAt(tone('#ccb364',r(.64,1.13)),[x,19.94-2.58*((x-62)/30)**2,z],[size*1.62,size*.81,size],[],3,i%7)
    if(i%6===0)bush('#cca620',[x,19.88-2.58*((x-62)/30)**2,z],size*1.54,i)
  }
  for(let i=0;i<91;i++){
    const x=r(42.1,55.1),z=r(11.6,19.4),y=bed(x,z)
    if(y<8||x>43||z>15)continue
    bush(i%6?'#91b527':'#c36926',[x,y+.21,z],r(.19,.89),i)
  }
  // Broken columnar basalt around the terrace and below the aqueduct.
  for(const [cx,cz,y,len,step] of [[40.7,3,16,23,.59],[39.9,14.8,14.1,8,.52],[74,-85,9,15,.86],[24,-11,8.8,12,.52]]){
    for(let j=0;j<len;j++){
      const x=cx+j*step*(cz===3?.21:1),z=cz+j*step*(cz===3?1:.16)
      const h=y+r(-4.9,.9),s=r(.42,1.61)
      stoneAt(tone('#625569',r(.53,1.24)),[x,h*.42,z],[s,h*.62,s*1.44],[.14,.41,.1],5,j%5)
      stoneAt(tone('#bd917a',r(.43,1.07)),[x,h-.42,z],[s*1.13,.66,s*1.41],[.13,.27,.1],4,j%7)
      if(j%3)bush('#9da717',[x,h+.19,z],s*.69,j)
    }
  }
  // Small scree and ochre ground cover at the feet of the piers.
  for(let i=0;i<320;i++){
    const x=r(38.24,46.3),z=r(4,12.6),y=bed(x,z)
    if(y<2.4)continue
    const s=r(.09,.54)
    stoneAt(tone('#765550',r(.55,.95)),[x,y,z],[s*1.4,s,s],[],3,i%5)
    if(i%4===0)bush(i%12?'#a5a923':'#ce5917',[x,y+.15,z],s*1.89,i)
  }
  // Extend an outcrop to the lip of the front fall.
  for(let j=0;j<9;j++){
    const x=-28+j*1.04
    stoneAt('#715954',[x,3.63,-26],[1.52,6.42,2.31],[0,.038,.016],6,j)
  }
  cataract(-17.12,-23.4,9.69,.39,3.18)
  cataract(-20.06,-22.94,9.69,-.24,3.18)
  for(let j=0;j<8;j++){
    stoneAt('#776c74',[-21.3+j*.85,3.6,-104],[1.92,2.74,2.77],[.13,0,.15],6,j)
  }
  cataract(-18.2,-101.3,6.38,.21)
  cataract(-29,-101.55,6.48,-.31)
  cataract(-16.46,-101.05,6.43,.51)
  cataract(39.87,-9.04,7.21,-.26,5.76)
  cataract(38.55,-1.7,5.76,-.24,4.32)
  cataract(37.31,5.07,4.32,-.14)
  shelves()
  for(const [x,z,h] of [[53,23,5.3],[54,24.8,5.7],[57.9,22.6,6.8],[58.5,20.3,8.6],[53,21.7,6.3],[56.4,21,7.3]]){
    const y=bed(x,z)
    tree(x,y-.18,z,h,'#47751f',-.12,true)
  }
  // Arching boughs descend behind the tower. The outer fork crosses
  // the roof, thinner stems support the leaf clusters.
  for(let i=0;i<5;i++){
    const front=i===0
    const at=t=>[68-t*(front?22:11+i*1.35),33.1+(front?14.1:6.38)*sin(2.19*t)+.65*sin(i*3+t*9),
      16-t*(front?-3:17+i*1.34)]
    for(let j=1;j<=12;j++){
      const p=at((j-1)/12),q=at(j/12)
      const radius=t=>(front?1.63:1.09)*(1-t*.067)
      rod('Bark','#462a20',p,q,radius(j-1),radius(j)/radius(j-1),12)
      if(front){
        oval('Bark','#43281e',q,[radius(j),radius(j),radius(j)],[],9)
        for(let k=0;k<6;k++){
          const ridge=(t,pt)=>{
            const angle=.4*k+.17*sin(.82*t+k)
            return [pt[0],pt[1]+radius(t)*cos(angle),pt[2]+radius(t)*sin(angle)]
          }
          rod('Bark',k%2?'#241316':'#80522d',ridge(j-1,p),ridge(j,q),.079,.91,5)
        }
      }
      if(j<4)continue
      const twig=[q[0]-2.74,q[1]+1.27*sin(j+i),q[2]+2.42*cos(j)]
      rod('Bark','#3f3025',q,twig,.21,.17,6)
      bush(i%2?'#4f7024':'#324d23',twig,front?.89:1.27,i+j,true)
    }
  }
  // The belfry rises above the western arcade.
  const bell=(cx,y,z,rise,foot)=>{
    const place=(u,h,d=0)=>[cx+.86*u-.51*d,h,z+.51*u+.86*d]
    for(const k of [-1,1]){
      block('Plaster','#fff8f2',place(k*1.04,(y+foot)/2),[.59,y-foot,.93],[0,-.534,0])
      block('Limestone',whiteStone,place(k*1.04,y),[.82,.22,1.02],[0,-.534,0])
    }
    for(let i=0;i<17;i++){
      const a=PI*(i+.5)/17
      block('Plaster','#fff7ed',place(1.04*cos(a),y+rise*sin(a)),[.59,.24,.92],[0,-.534,a])
      block('Limestone',whiteStone,place(1.04*cos(a),y+rise*sin(a),.48),[.38,.24,.073],[0,-.534,a])
    }
  }
  const whiteStone='#fee7d0'
  bell(42.08,28.32,6.22,1.09,-1.2)
  rod('Copper','#987432',[42.08,29.62,6.22],[42.08,30.7,6.22],.047,.93)
  rod('Copper','#987432',[41.76,30.36,6.22],[42.4,30.36,6.22],.05,.97)
  // Dark canopy just behind the slate roof, with a break around the finial.
  tree(68,14,-7,23.4,'#2e501e',-.31,true)
  tree(65.3,13,-5,19.4,'#7a8823',-.09,true)
  tree(54.6,14.46,19.1,9.46,'#314c0c',-.21,true)
  tree(56.3,14.41,18.2,8.91,'#4c660d',-.15,true)
  // A bent fork above the loggia, clear of the lantern.
  const limb=t=>[61-t*17,34.78+8.11*t+.94*sin(8*t),19.7+1.12*sin(t*5)]
  rod('Bark','#382720',[66,12,16],[63,28,18],1.94,.87,10)
  rod('Bark','#382720',[63,28,18],limb(0),1.77,.78,10)
  rod('Bark','#382720',[63,28,18],[68,33.18,16],1.38,.82,9)
  for(let i=0;i<12;i++){
    const u=i/12
    const p=limb(u),q=limb(u+1/12),radius=1.41-.96*u
    rod('Bark','#41281e',p,q,radius,1-.08/radius,12)
    oval('Bark','#3d241a',q,[radius-.08,radius-.08,radius-.08],[],10)
    for(let k=0;k<9;k++){
      const ridge=(pt,r,t)=>{
        const a=.24*k+.15*sin(t*13+k)
        return [pt[0]+.28*r*cos(a),pt[1]+r*cos(a),pt[2]+r*sin(a)]
      }
      const c=(i+2*k)%7===0?'#ac7230':k%3?'#281913':'#674322'
      rod('Bark',c,ridge(p,radius,u),ridge(q,radius-.08,u+1/12),.044+.026*cos(4*k+i),.81,5)
    }
    if(i>6){
      const [x,y,z]=limb(u)
      const tip=[x-1.96,y+.23*sin(i*5),z+.61*cos(i)]
      rod('Bark','#37281e',[x,y,z],tip,.23,.28,6)
      bush('#42541b',tip,.91,i,true)
    }
  }
  // A second opening at the upper end of the flagged causeway.
  // Curved approach from the western gate to the paved court.
  // Meet the landing above row zero, clear of the turning stair.
  bell(46.14,22.38,7.91,1.27,15.97)
  for(let i=0;i<18;i++){
    const u=i/17,x=46.14+2.87*u,z=7.91+2.78*u-.25*sin(u*PI)
    const yaw=-Math.atan2(2.78-.25*PI*cos(u*PI),2.87)
    block('Limestone','#eddfcb',[x,16.65+.51*u,z],[.289,.54,1.82],[0,yaw,.151])
    for(let k of [-1,1]){
      block('Masonry','#9393b1',[x+.82*k*sin(yaw),15.48+.61*u,z+.82*k*cos(yaw)],[.303,3.6,.24],[0,yaw,.151])
      block('Limestone','#ffeade',[x+.82*k*sin(yaw),17.32+.61*u,z+.82*k*cos(yaw)],[.319,.14,.31],[0,yaw,.151])
    }
  }
  return {title:'Thung lũng hoàng kim',views:[{n:0,eye:[0,31,80],target:[0,26.6,20]}],
    sail:[-21.68,32.62,54],grid,lots,foliage:{tuftCount},water:{level:0,near:125,far:880,tint:[.001,.278,.384]},fov,aspect:1920/476,
    sun:sun.toArray(),near:.18,far:1600,mist:[72,1020],haze:.32,air:[.65,.61,1.27],
    horizon:[10.6,4.24,6.64],zenith:[.29,.125,2.09],cloud:[12.6,8.43,11.83],skylight:.48,skyHeight:.123,skySign:1,cloudStrength:.296,
    // Point-light index, mist radius in metres, peak scattered radiance.
    halo:[[9,42,3.26,1.04,1.4],[10,40,3.69,1.23,1.96],[23,81,.28,.23,.68],
      [26,4.55,.69,.38,.33],[17,4.1,.54,.29,.46],[13,5.61,.93,.61,.51],[37,3.86,.91,.55,.55],[38,2.48,1.11,.82,.75],
      [2,14,.12,.14,.35],[25,16,.105,.19,.26],[5,44,.11,.08,.1]],
    lights:[[45,26,9,10600,1,.83,.56,4.1],[53,22.33,16,2280,.29,.47,1,1.7],
      [-42,29,-201,710000,.82,.77,1,12],[6,23,-23,114000,.89,1,.001,11],[-115,71,-217,327000,.56,.82,1,26],
      [83,30,-105,146000,1,.68,.38,13],[32,11,-21,1200,.95,.66,.46,10],
      [-165,92,-293,1581000,1,.59,.61,30],[-18,88,-269,426000,.86,.95,1,21],
      [-157,82,-259,1880000,1,.62,.73,20],[37,64,-240,1190000,1,.61,.73,20],
      [192,103,-339,970000,1,.73,.84,43],[-16,30,57,1250,1,.69,.55,3.4],
      [32.11,10.47,16.51,2110,1,.63,.41,4.28],[-17,12,-14,24200,.45,.83,1,7.4],
      [-60,37,-22,86200,.56,.73,1,16],[-104,51,-29,86200,1,.59,.42,15],
      [47.4,29.4,10,10050,1,.68,.42,3.2],[55,23,13,4050,.57,.68,1,3.4],
      [-183,81,-301,1730000,1,.69,.75,19],[49,71,-396,3170000,1,.72,.8,27],
      [-98,29,-39,74000,1,.83,.74,15],[41,27,4,29300,1,.77,.48,4],
      [171,64,-273,1380000,1,.72,.84,31],
      [-88,42,-79,119000,1,.7,.5,12],[-18,11,-34,29500,.79,.94,1,7],
      [-40,25.3,35,23800,1,.72,.58,6],[182,80,-299,670000,1,.64,.76,25],
      [60,31.5,20.1,16940,.69,.85,1,5.1],[-68,15,-31,24000,.57,.78,1,13],
      [65,34,8,19600,.82,.93,1,7],[46,21,18,1820,.91,1,.71,3],
      [-28,30,58,1610,1,.81,.58,4.7],[53,33,-9,30400,1,.75,.51,6.7],
      [56,25,21,4960,.67,.91,1,5.6],[45,38,16,3760,1,.91,.53,4.6],
      [36,17,14,1620,.7,1,.88,3.8],
      [35.68,12.37,15.8,610,1,.76,.63,3.14],[28.72,11.31,18.9,910,1,.77,.65,2.8]],
  }
}
