// Extra detailing built in local dimensions, independently of the camera.
import * as T from 'three'
import {batch,transform,color,surface,PI,sin,cos} from '../realism/site.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const plaster=new T.BoxGeometry(),oak=new T.BoxGeometry(),glass=new T.BoxGeometry()
const bronze=new T.BoxGeometry(),metal=new T.CylinderGeometry(1,1,1,12)
const cornice=new RoundedBoxGeometry(1,1,1,1,.06)
const whitewash=new T.MeshStandardMaterial({roughness:.92,...surface,name:'Plaster'})
const timber=new T.MeshStandardMaterial({roughness:.66,...surface,name:'Timber'})
const copper=new T.MeshStandardMaterial({roughness:.37,metalness:.68,name:'Copper'})
const reflection=new T.MeshStandardMaterial({roughness:.11,metalness:.42,name:'Glass'})
const lime=new T.MeshStandardMaterial({roughness:.82,...surface,name:'Limestone'})
const colours=new Map([[plaster,whitewash],[oak,timber],[glass,reflection],[bronze,copper],[metal,copper],[cornice,lime]])
function detail(shape,x,y,z,w,h,d,c,ax=0,ay=0,az=0){
  if(Math.min(w,h,d)<.00001)return
  batch(shape,colours.get(shape),transform(x,y,z,w,h,d,ax,ay,az),color(c))
}
const wood='#513325',dark='#291c15',light='#c9b293',brass='#a27d46'
export function envelope(x,y,z,w,d,h,hue){
  const levels=Math.floor(h/2.48)
  // Individual lintels, reveals and piers leave actual gaps in the plaster.
  for(const s of [-1,1]){
    for(const side of [false,true]){
      const span=side?d:w,face=side?w:d,half=span/2,offset=span*(side?.248:.235),win=side?.8:.74
      const place=(shape,u,t,b,a,v,f,c)=>detail(shape,x+(side?s*(face/2+b):u),
        y+t,z+(side?u:s*(face/2+b)),side?f:a,v,side?a:f,c)
      const wall=(start,end,l,r)=>{
        place(plaster,(start+end)/2,(l+r)/2,-.14,end-start,r-l,.28,hue)
      }
      const edge=half-(side?.28:0)
      for(const k of [-1,1]){
        const a=k*offset
        for(let j=0;j<levels;j++){
          const cy=1.5+j*2.55
          wall(a-win/2,a+win/2,j?cy-1.925:0,cy-.625)
          if(j===levels-1)wall(a-win/2,a+win/2,cy+.625,h)
          const tint=cos(x*z+j*3+k+s)>.54?'#664532':'#1d2a34'
          // Glass and inner divider sit inside each opening.
          place(glass,a,cy,-.169,win,1.26,.018,tint)
          place(oak,a,cy,-.13,.041,1.26,.055,wood)
          for(let q=-1;q<=1;q++)place(oak,a,cy+q*.306,-.13,win,.033,.051,dark)
          for(const sign of [-1,1]){
            place(oak,a+sign*win*.479,cy,-.104,.043,1.27,.12,wood)
            place(cornice,a+sign*win*.56,cy-.54,.125,.16,.16,.142,light)
            for(let q=0;q<2;q++)
              place(bronze,a+sign*(win/2+.146),cy-.45+q*.9,.157,.194,.034,.018,brass)
          }
          place(cornice,a,cy+.746,.12,win+.48,.088,.26,light)
          place(cornice,a,cy+.778,.12,.145,.25,.24,'#ad9477')
        }
      }
      wall(-edge,-offset-win/2,0,h)
      wall(offset+win/2,edge,0,h)
      wall(-offset+win/2,offset-win/2,0,h)
      for(let j=1;j<levels;j++){
        place(oak,0,j*2.55+.094,.054,span,.134,.128,wood)
        place(oak,0,j*2.55-.02,.063,span,.059,.17,dark)
      }
      for(const k of [-1,1]){
        place(oak,k*(half-.14),h/2,.028,.123,h,.098,dark)
        const end=h-(side?.24:.04)
        for(let j=0;j<Math.floor(end/.33);j++){
          const breadth=.32+.125*(j%2===0?1:0)
          place(cornice,k*(half-breadth*.5),j*.33+.16,.061,breadth,.305,.141,light)
        }
      }
      if(side){
        for(let j=0;j<=13;j++){
          const u=(j/13-.5)*span
          place(oak,u,h-.36,.127,.108,.15,.44,wood)
          place(oak,u,h-.34,.087,.086,.16,.21,dark)
        }
        place(oak,0,h-.39,.264,span+.6,.14,.17,dark)
      }else{
        for(const k of [-1,1]){
          place(metal,k*(half-.37),h*.49,.239,.054,h+.2,.054,'#3f574c')
          for(let j=1;j<h;j+=1.24)place(bronze,k*(half-.37),j,.151,.15,.064,.261,brass)
          place(oak,k*.64,1.1,.077,.117,2.26,.141,dark)
          place(oak,k*.633,2.5,.32,.146,.149,.69,wood)
        }
        place(cornice,0,2.38,.21,1.68,.147,.51,'#bca480')
        for(let j=0;j<3;j++)place(bronze,0,.4+.626*j,.141,.875,.044,.044,brass)
      }
    }
  }
  // Floor divisions stop the viewer seeing daylight through the whole house.
  for(let level=0;level<=levels;level++)detail(oak,x,y+level*2.55,z,w-.53,.117,d-.53,wood)
  detail(oak,x,y+h*.5,z,.164,h-.04,d-.48,dark)
}
export function roofTrim(x,top,z,w,d,roofH,slope){
  const length=Math.hypot(w/2,roofH)
  for(const s of [-1,1]){
    detail(oak,x+s*(w/2+.28),top-.32,z,.14,.23,d+1.26,'#32251f')
    detail(bronze,x+s*(w/2+.37),top-.27,z,.106,.124,d+1.3,'#53645b')
    for(let j=-1;j<=1;j+=2){
      const cap=z+j*(d/2+.59)
      const u=w*.25+.21*cos(slope),mid=top+roofH-u*Math.tan(slope)
      detail(oak,x+s*u,mid-.029,cap,length+.49,.23,.112,wood,0,0,-s*slope)
      detail(bronze,x+s*u,mid+.138,cap,length+.46,.05,.12,brass,0,0,-s*slope)
      for(let k=0;k<6;k++){
        const u=(.08+.079*k)*w
        detail(oak,x+s*u,top+roofH-u*Math.tan(slope)-.16,cap-j*.28,.12,.14,.54,dark,0,0,-s*slope)
      }
    }
  }
  for(const j of [-1,1]){
    const front=z+j*(d/2+.069)
    detail(oak,x,top+roofH*.79,front,.108,roofH*.42,.11,wood)
    detail(oak,x,top+roofH*.694,front,w*.32,.108,.122,wood)
    for(const k of [-1,1]){
      const rise=roofH*.34,span=w*.26
      detail(oak,x+k*w*.253,top+rise*.5,front,Math.hypot(span,rise),.109,.11,wood,0,0,-k*Math.atan2(rise,span))
      detail(oak,x+k*w*.263,top+roofH*.229,front,.105,roofH*.455,.099,dark)
    }
  }
}
const clay=new T.MeshStandardMaterial({roughness:.9,...surface,name:'Masonry'})
const flue=new T.LatheGeometry([[.117,0],[.125,.075],[.102,.118],[.107,.34],[.13,.365],[.13,.405],[.082,.405],[.082,.38],[.076,.012]].map(p=>new T.Vector2(...p)),24)
colours.set(flue,clay)
export function chimney(x,ridge,z,h,slope){
  const level=ridge-.36*h,top=ridge+.79+.24*cos(x*7)
  // Bedded stone, brick courses and lead flashing cut to the pitch of each roof.
  const bottom=level-.68
  detail(plaster,x,(bottom+top)/2,z,.57,top-bottom,.69,'#594838')
  const count=Math.ceil((top-bottom)/.137),step=(top-bottom)/count
  for(let j=0;j<count;j++){
    const y=bottom+(j+.5)*step
    for(const s of [-1,1]){
      const along=j%2===0
      for(const k of [-1,0,1]){
        const tint=color('#9f7458').lerp(color('#574437'),.39+.38*sin(x*19+j*77+k*11+s))
        if(along)detail(plaster,x+s*.16,y,z+k*.26,.312,step-.009,.251,tint)
        else detail(plaster,x+k*.213,y,z+s*.195,.205,step-.009,.381,tint)
      }
    }
  }
  detail(cornice,x,top-.23,z,.703,.084,.842,'#896a53')
  detail(cornice,x,top-.048,z,.77,.11,.89,'#886a4f')
  detail(cornice,x,top+.068,z,.84,.14,.96,'#b09e82')
  detail(bronze,x,level+.212,z,.91/cos(slope),.058,1.054,'#565652',0,0,-slope)
  for(const k of [-1,1]){
    const s=.97+.17*cos(x+k)
    detail(flue,x,top+.138,z+k*.19,1.19,s,1.19,'#854933')
    detail(metal,x,top+.163,z+k*.19,.084,.018,.084,'#171413')
  }
}
export function gallery(x,z,rad,top){
  for(let i=0;i<30;i++){
    const a=i*2*PI/30
    const polar=(shape,s,y,w,h,d,c)=>detail(shape,x+sin(a)*s,y,z+cos(a)*s,w,h,d,c,0,a)
    polar(oak,rad+.147,top-.396,.107,.34,.539,wood)
    polar(oak,rad+.142,top-.677,.08,.241,.25,dark)
    for(const y of [top-1.58,top-6.8]){
      if(i%2===0){
        polar(glass,rad+.149,y,.416,1.589,.012,'#283540')
        for(const rise of [-.42,-.08,.37,.72])polar(bronze,rad+.18,y+rise,.469,.024,.023,brass)
        polar(cornice,rad+.224,y+.945,.634,.18,.231,light)
        polar(bronze,rad+.18,y+.03,.031,1.58,.017,brass)
      }else{
        polar(cornice,rad+.077,y,.123,1.873,.186,'#b19672')
        polar(cornice,rad+.117,y+.932,.235,.165,.275,light)
        polar(cornice,rad+.119,y-.929,.235,.17,.244,light)
      }
    }
    for(let j=0;j<14;j++){
      const t=(j+.5)/14,aw=rad*1.27*Math.pow(1-t,1.3)+.03
      const angle=-Math.atan2(rad*1.27*1.3*Math.pow(1-t,.3),8.064)
      detail(bronze,x+aw*sin(a),top+8.064*t,z+aw*cos(a),.024,.63,.036,'#806438',angle,a,0)
    }
  }
  for(let j=0;j<12;j++){
    const d=.14+.088*sin(j*PI/11)**2
    detail(metal,x,top+8.124+j*.055,z,d,.057,d,brass)
  }
}
