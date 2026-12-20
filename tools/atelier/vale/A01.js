import {windsong} from './windsong.js'
import {v,PI,tau,sin,cos,abs,r,fb,tone,color,block,rod,column,torus,lathe,wire,oval,stoneAt,shape,loft,cast} from './form.js'
import {bush,tree,meadow} from './growth.js'
import {east,west,landscape,bed,banks,road} from './basin.js'
import {minaret,span,fraction,town} from './stonework.js'
import {court,cloister,spire,terraces} from './citadel.js'
const sun=v(-.58,.66,-.41).normalize(),fov=2*Math.atan(238/945)*180/PI

function peaks(){
  // Six independent outcrops, rooted in rock. Vertical fans are weathered
  // along their growth directions; the outer blades sweep over the valley.
  for(const [x,z,size,count] of [[-70,-321,.94,70],[-33,-259,.34,24],[-112,-212,.16,24],[-108,-77,.11,11],[184,-375,.72,23],[-206,-323,.41,11]]){
    for(let j=0;j<count;j++){
      const a=j*2.399,u=Math.sqrt((j+.5)/count)
      const tx=x+cos(a)*u*41*size,tz=z+sin(a)*u*31*size
      const h=size*(124-68*u*u)*r(.71,1.36)
      const w=size*r(5.12,15.36)
      const lean=x>0?.36+cos(a)*.17:cos(a)*(.09+u)*r(.68,1.16)+.06
      const c=x>0||x< -200?color('#d9bbdf'):color('#243260').lerp(color('#7d98b9'),r(.14,.98))
      spire([tx,1,tz],[w,h,w*r(.49,1.17)],lean,PI+r(-.47,.47),j%8,c)
    }
  }
  for(let j=0;j<14;j++){
    // Stepped fan on the western slope, with long, almost horizontal ribs.
    const t=j/13
    spire([-77-18*t,0,-180+19*t],[4.4+t*4,35+t*38,8],-1.28+t*.15,PI,j%7,'#687895')
  }
  // Outward sweeping side fans, rooted in the shoulders below the city.
  for(const k of [-1,1])for(let j=0;j<19;j++){
    const t=j/18,w=r(3,8)
    spire([-68+k*(27+9*t),0,-263+r(-24,18)],[w*1.17,32+t*68,w*r(.58,1.25)],
      -(1.32-.75*t+r(-.14,.14)),k>0?0:PI,j%8,j%4?'#8db2e2':'#dde7ff')
  }
  for(let j=0;j<24;j++){
    const a=j/24,w=r(2.1,5.3)
    spire([-51-a*8,r(-3,3),-46-a*21],[w,r(9,17)+a*29,w*1.41],-1.21+a*.39+r(-.26,.24),PI+r(-.31,.26),j%6,'#52628a')
  }
  for(let j=0;j<9;j++){
    const k=j/8
    spire([-74-14*k,1,-51-33*k],[3.8+2*k,70+38*k,5+2*k],-.78+k*.16,PI,j%7,'#ad8978')
  }
  for(let j=0;j<6;j++){
    spire([-74-j*2,5,-56],[7.8,123+j*5,6],-.97+.038*j,PI,j,'#745d5c')
  }
  for(let j=0;j<7;j++)spire([98+r(-8,8),0,-248],[r(4,9),r(21,41),6],.61,PI,j,'#a67d65')
  for(let j=0;j<95;j++){
    const a=j*2.399,d=r(497,752)
    stoneAt('#998ba1',[d*cos(a),-6,d*sin(a)],[r(14,69),r(5,17),r(15,44)],[.19,a,r(-.41,.39)],6,j%12)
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
  column('Azure',lapis,[x,y-.008,front],2.017,.101,1,96)
  for(let j=0;j<12;j++){
    const a=j*tau/12
    wire('Copper',gold,[[x,y+.094,front],[x+.89*sin(a+.22),y+.099,front+.89*cos(a+.22)],
      [x+1.82*sin(a),y+.103,front+1.82*cos(a)],[x+.89*sin(a-.22),y+.11,front+.89*cos(a-.22)],[x,y+.094,front]],.045,5)
  }
  for(const d of [1.92,2.08,2.63,4.82])torus('Copper',gold,[x,18.114,front],d,.031,[PI/2,0,0],96)
  for(const side of [-1,1]){
    minaret(x+side*4.04,y-.5,z+.69,side<0?3.41:1.72,side<0?16.31:12.42,true)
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
    column('Cloth',['#886145','#4f6892','#be6239'][j],[px,y+.485,pz],.151,.83,.62,10)
    oval('Shell','#b6905d',[px,y+1.021,pz],[.11,.137,.127])
    for(const k of [-1,1])rod('Cloth','#a68054',[px+k*.11,y+.75,pz],[px+k*.241,y+.414,pz+.06],.057)
    for(const k of [-1,1])rod('Bark','#462e21',[px+k*.084,y,pz],[px+k*.074,y+.29,pz],.058)
  }
  for(const side of [-1,1]){
    const u=x+4.04*side
    const radius=side<0?3.41:1.72
    const top=y-.5+(side<0?16.31:12.42)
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
  // Scalloped cornice with a needle finial under each tile.
  for(let j=0;j<56;j++){
    const a=tau*j/56
    const pt=(d,h)=>[48.96+d*sin(a),h,7.69+d*cos(a)]
    rod('Azure',lapis,pt(3.79,33.91),pt(3.61,32.61),.184,.04,6)
    rod('Copper',gold,pt(3.81,33.91),pt(3.62,32.6),.031,.62,6)
  }
  column('Azure',lapis,[48.96,29.68,7.69],3.72,.55,1,64)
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
  tree(63.8,17.41,12.4,4.32,'#aaca16',-.19,true)
  tree(47.51,16.31,8.41,8.62,'#c6a619',-.26,true)
  tree(70.2,15.84,13.4,15.34,'#385117',-.18,true)
  tree(60.4,15.42,19.31,7.19,'#527610',-.12,true)
  tree(47.21,16.13,10.14,5.19,'#b1b80f',-.25,true)
  for(let i=0;i<145;i++){
    const x=r(54.1,63),z=r(15,22),y=bed(x,z)
    if(y>3&&x>55.4&&Math.hypot(x-54,z-12)>5.9)bush(i%5?'#496729':'#899715',[x,y+.31,z],r(.41,1.24),i,true)
  }
  for(let j=0;j<7;j++){
    const a=j*.16
    const pt=t=>[71-t*(24+j*.48)+1.9*sin(t*4+j),14+(25.1+j*.26)*Math.sin(t*1.87),16+(.43-a)*6*t]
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
    if(x>47)continue
    const y=bed(x,z)
    if(y>8)bush(i%7?'#889818':'#c05514',[x,y+.56,z],r(.47,1.17),i,true)
  }
  for(let j=0;j<62;j++){
    const a=j*2.399,h=r(1.08,2.68)
    const p=[67+4.9*cos(a),35+2.6*sin(a)+r(-.72,.72),9+r(-4,5)]
    rod('Bark','#412b22',[69,30,14],p,.114,.44)
    bush(j%3?'#37501e':'#61752b',p,h,j,true)
  }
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
  // Three concentric masonry ribs brace the larger central arch.
  for(let j=0;j<3;j++){
    const arch=[]
    for(let i=0;i<=48;i++){
      const t=i*PI/48
      arch.push([62+(10+j*.54)*cos(t),5.7+(10.39+j*.76)*sin(t),-94.41])
    }
    wire('Limestone',j===1?'#8a6b5f':'#d5ae69',arch,.167,8)
  }
  for(let k=0;k<9;k++){
    const a=PI*k/8
    stoneAt('#695770',[54.5+2.84*cos(a),4.24,-96.1+2.47*sin(a)],[1.39,6.63,1.53],[],5,k)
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
      stoneAt(tone('#d2ad1f',r(.64,1)),[x,y-1.31,z+2.09*k],[.89,1.54,1.29],[0,.1,.08],3,i%5)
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

function cataract(x,z,height,dir){
  // Ballistic streamline. Conserve discharge as the water accelerates.
  const speed=1.56,flight=Math.sqrt(2*(height+.34)/9.81)
  const shelf=shape('fall'+height,()=>loft(32,10,(t,a,pole)=>{
    const time=(1-t)*flight
    const d=pole?0:Math.sqrt(speed/Math.hypot(speed,9.81*time))*(1+.097*sin(t*52))
    return [cos(a)*d,height+.11-4.905*time*time,d*.32*sin(a)+speed*time,tone('#c3fbff',.88+.11*sin(17*t+a))]
  }))
  for(let j=0;j<23;j++){
    const u=(j-11)*.119,flow=.79+.25*sin(j*2.31)
    cast(shelf,j%5?'Glacier':'Foam','#b3f5ff',[x+cos(dir)*u,0,z-sin(dir)*u],[r(.082,.218),1,flow],[0,dir,0])
    for(let i=0;i<14;i++){
      const a=r(0,tau),d=r(.11,1.69)
      oval('Foam','#bef6ff',[x+u*cos(dir)+speed*flight*sin(dir)*flow+d*cos(a),r(.02,.42),z-u*sin(dir)+speed*flight*cos(dir)*flow+d*sin(a)],[.17,.07,.211],[],6)
    }
  }
}
export function compose(){
  const grid=landscape()
  peaks()
  windsong()
  const lots=town(-45,9.72,-211,36)
  rivers()
  court(palace)
  grove()
  for(const [z,k,side] of [[-64,west,-1],[-92,west,-1],[-71,east,1]]){
    const cx=k(z)
    let u=0
    while(u<26&&bed(cx+u*side,z)<8)u+=.16
    const x=cx+u*side,h=bed(x,z)
    if(h>7)cataract(x,z,h,-side*PI*.5)
  }
  for(let j=0;j<9;j++){
    const x=67.3+j*.55,z=-91+j*.42
    const h=12.3+2.4*sin(j)
    stoneAt('#715564',[x,h*.43,z],[2.64,h*.63,3.27],[0,.37,.13],6,j)
    stoneAt('#bb9e69',[x,h-.06,z],[2.89,.86,3.18],[.11,.27,.1],5,j)
  }
  // Pale braided currents in the two pools. Break at dry shoals.
  for(const [cx,cz,length,drift] of [[2,-115,59,-.15],[41,-20,33,-.21]]){
    for(let j=0;j<5;j++){
      let run=[]
      for(let k=0;k<=90;k++){
        const u=k/90, z=cz+length*(u-.5)
        const x=cx+drift*(z-cz)+(j-2)*2.68+3.4*sin(10*u+.32*j)+1.48*fb(u*9,2.3*j)
        if(banks(x,z)<-1.9&&k<90)run.push([x,.048,z])
        else{
          if(run.length>4)wire('Foam','#d3fcff',run,.087+.083*(j%2),5)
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
  const tuftCount=meadow(field,31100,()=>[r(-34,66),r(-78,28),r(.09,.24)],['#cdad12','#fbed49'])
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
    stoneAt(tone('#ccb364',r(.64,1.13)),[x,19.42,z],[size*1.62,size*.81,size],[],3,i%7)
    if(i%6===0)bush('#cca620',[x,19.12,z],size*1.54,i)
  }
  for(let i=0;i<91;i++){
    const x=r(42.1,55.1),z=r(11.6,19.4),y=bed(x,z)
    if(y<8||x>47)continue
    bush(i%6?'#91b527':'#c36926',[x,y+.21,z],r(.19,.89),i)
  }
  // Broken columnar basalt around the terrace and below the aqueduct.
  for(const [cx,cz,y,len,step] of [[39.8,3,16,23,.59],[42.1,15.8,15.9,11,.52],[74,-85,11,15,.86],[26,-9,8.8,12,.59]]){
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
    const x=r(38.24,46.3),z=r(4,15),y=bed(x,z)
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
  cataract(-19.3,-23,9.69,0)
  cataract(-8.14,-24,9.53,0)
  for(let j=0;j<8;j++){
    stoneAt('#776c74',[-21.3+j*.85,3.6,-104],[1.92,5.81,2.77],[.13,0,.15],6,j)
  }
  cataract(-18.2,-101.3,9.22,0)
  return {title:'Thung lũng hoàng kim',views:[{n:0,eye:[0,31,80],target:[0,26.6,20]}],
    sail:[-21.68,32.62,54],grid,lots,foliage:{tuftCount},water:{level:0,near:125,far:880,tint:[.001,.29,.42]},fov,aspect:1920/476,
    sun:sun.toArray(),near:.18,far:1600,mist:[72,1020],haze:.32,air:[.8,.66,1.17],
    horizon:[11.3,5.47,9.74],zenith:[.55,.2,2.1],cloud:[12.6,8.43,11.83],skylight:.48,skyHeight:.137,skySign:1,cloudStrength:.09,
    // Point-light index, mist radius in metres, peak scattered radiance.
    halo:[[9,47,2.02,.86,.87],[10,46,1.84,.86,1.38],[23,69,.54,.33,.71],
      [26,5.4,1.03,.58,.4],[17,4.6,1.36,.61,.52],[13,10,1.21,.53,.46],
      [2,28,.27,.16,.43],[25,20,.16,.19,.26],[5,49,.19,.11,.12]],
    lights:[[45,26,9,10600,1,.83,.56,4.1],[55,20.33,10,1130,.33,.59,1,1.7],
      [-42,29,-201,579000,.82,.77,1,12],[6,28,-17,28100,1,1,.028,11],[-115,71,-217,501000,.56,.82,1,26],
      [83,30,-105,211000,1,.68,.38,13],[32,11,-21,12910,.95,.66,.46,10],
      [-165,92,-293,1581000,1,.59,.61,30],[-18,88,-269,426000,.86,.95,1,21],
      [-157,82,-259,1880000,1,.62,.73,20],[37,64,-240,1280000,1,.61,.73,20],
      [206,103,-339,4730000,1,.73,.84,43],[-13,31,59,1750,1,.68,.46,3.4],
      [40,8,5,43200,1,.58,.36,6.1],[-13,13,-27,34000,.67,.87,1,8.2],
      [-60,37,-22,161900,.56,.73,1,16],[-104,51,-29,174000,1,.59,.42,15],
      [46.4,31.4,10,17400,1,.68,.42,3.2],[55,23,13,860,.57,.68,1,3.4],
      [-183,81,-301,5310000,1,.69,.75,19],[49,71,-396,6560000,1,.72,.8,27],
      [-98,29,-39,225500,1,.83,.74,15],[41,27,4,20700,1,.77,.48,4],
      [171,64,-273,1610000,1,.72,.84,31],
      [-88,42,-79,357000,1,.7,.5,12],[-18,11,-34,29500,.79,.94,1,7],
      [-40,25.3,35,18600,1,.72,.58,6],[182,80,-299,1350000,1,.64,.76,25],
      [59,27,19,767,.7,.82,1,4.8],[-68,15,-31,82000,.57,.78,1,13]],
  }
}
