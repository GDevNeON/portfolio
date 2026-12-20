import {v,loft,cast,oval,rod,torus,wire,block,PI,abs,sin,cos,tau,tone} from './form.js'

// Back-facing hiker, with separate articulated limbs, armour and provisions.
export function pilgrim(x,y,z,h=1.86,coat='#a72f20',cape=0,hood=false){
  const k=h/1.86
  const at=(a,b,c)=>[x+a*k,y+b*k,z+c*k]
  const leather='#462716',boot='#312019',rim='#c59959',steel='#59707d'
  function line(c,a,b,s,ratio=1,kind='Cloth'){rod(kind,c,at(...a),at(...b),s*k,ratio,12)}
  function piece(kind,c,a,b,rot=[0,0,0]){oval(kind,c,at(...a),b.map(n=>n*k),rot)}
  for(const side of [-1,1]){
    const hip=[.092*side,.86,0],knee=[.118*side,.486,-.028-.058*side],heel=[.134*side,.129,-.076*side]
    line('#756048',hip,knee,.092,.79)
    line(leather,knee,heel,.082,.68)
    line(rim,knee,[knee[0],.44,knee[2]],.087,.97,'Copper')
    piece('Cloth',boot,[heel[0],.077,heel[2]-.052],[.077,.076,.14])
    for(let j=0;j<3;j++)piece('Cloth',leather,[heel[0],.16+j*.052,heel[2]],[.065,.036,.069])
    const shoulder=[.185*side,1.345,0],elbow=[.262*side,1.105,-.017],hand=[.285*side,.963,-.15]
    line(coat,shoulder,elbow,.077,.79)
    line(steel,elbow,hand,.062,.72,'Copper')
    piece('Copper',steel,shoulder,[.105,.072,.122],[0,0,-side*.3])
    piece('Cloth',leather,hand,[.057,.07,.052])
    for(let j=0;j<4;j++)line(boot,[hand[0],.955+j*.016,-.162],[hand[0]+side*.023,.934+j*.016,-.196],.009)
  }
  const mantle=loft(22,34,(t,a,pole)=>{
    const folds=.024*(1-t)*sin(10*a+4*t)
    const d=pole?0:.155+.086*(1-t)+folds+.041*cos(t*6.28)
    return [d*cos(a),.74+t*.706,(d*.71)*sin(a),tone('#fff9ed',.87+.11*cos(a*9+t))]
  })
  cast(mantle,'Cloth',coat,[x,y,z],[k,k,k])
  piece('Cloth',leather,[0,1.033,0],[.214,.065,.153])
  line('#dbb783',[0,1.34,0],[0,1.56,0],.077,.9)
  piece('Shell','#cc9463',[0,1.596,-.022],[.124,.157,.121])
  piece('Cloth',hood?coat:'#48342b',[0,1.636,.023],[.149,.167,.153])
  if(hood){
    piece('Cloth',coat,[0,1.5,.074],[.16,.121,.145])
    torus('Copper',rim,at(0,1.61,-.064),.122*k,.01*k,[0,0,0])
  }else{
    for(let i=0;i<12;i++){
      const t=i*tau/12
      piece('Copper',steel,[.136*cos(t),1.683,.143*sin(t)],[.053,.148,.043],[.13*cos(t),-t,.19*sin(t)])
    }
    line(rim,[0,1.741,0],[0,1.93,.045],.04,.11,'Copper')
  }
  for(let i=0;i<4;i++)torus('Cloth',tone(coat,1.32),at(0,1.439+i*.022,0),.154*k,.029*k,[PI/2,.01*i,.091*i])
  block('Cloth',leather,at(0,1.221,.182),[.337*k,.351*k,.169*k],[],true)
  for(const s of [-1,1]){
    block('Copper',rim,at(.086*s,1.219,.274),[.023*k,.334*k,.014*k])
    line(leather,[.086*s,1.381,.189],[.153*s,1.403,-.095],.022)
    piece('Copper',rim,[.086*s,1.23,.291],[.021,.032,.013])
  }
  line('#958062',[-.227,1.401,.205],[.227,1.401,.205],.072)
  for(const s of [-1,1])torus('Cloth',boot,at(.113*s,1.401,.205),.073*k,.013*k,[0,PI*.5,0])
  line(leather,[.409,0,-.056],[.185,1.99,-.208],.018,.77,'Bark')
  line(rim,[.19,1.922,-.2],[.164,2.161,-.224],.039,.063,'Copper')
  piece('Glow','#4fe6f0',[.17,2.02,-.206],[.029,.058,.024])
  if(cape){
    const g=loft(52,36,(t,a,pole)=>{
      const u=cos(a),d=pole?0:(.13+.34*t)*Math.pow(sin(PI*t),.17)
      const lip=t**5*d*(.67*abs(u)+.21*sin(11*u))
      return [(t+lip)*cape+.04*sin(t*6),1.4+t*.49+u*d+.079*sin(9*t),.26+t*.41+.107*sin(12*t+u*3.4)+(pole?0:.021*sin(a)),tone('#fdf2ee',.9+.16*cos(4*t+a))]
    })
    cast(g,'Cloth',coat,[x,y,z],[k,k,k])
    for(const u of [-1,1]){
      const seam=Array.from({length:53},(_,i)=>{
        const t=i/52,d=i===0||i===52?0:(.13+.34*t)*Math.pow(sin(PI*t),.17)
        const lip=t**5*d*(.67+.21*sin(11*u))
        return at((t+lip)*cape+.04*sin(t*6),1.4+t*.49+u*d+.079*sin(9*t),.26+t*.41+.107*sin(12*t+u*3.4))
      })
      wire('Copper',rim,seam,.012*k)
    }
  }
  return v(x,y+h,z)
}
