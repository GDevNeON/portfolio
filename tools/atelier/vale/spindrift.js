import {Vector4} from 'three'

// Local spray in the eastern gorge. Stop the ray at the first solid.
// The volume uses the same noise texture as the sky, in world space.
export function spindrift(m,halo,{lamps,web}){
  const plumes=halo.flatMap(([j],i)=>lamps.includes(j)?[i]:[])
  if(plumes.length!==lamps.length||!m.uniforms.turbulence)throw Error('Incomplete A01 spray field')
  // Replace only the three smooth spots in the gorge. Leave the other
  // haloes intact. This pass runs once after the opaque reflection.
  for(const i of plumes)m.uniforms.tint.value[i].setScalar(0)
  m.uniforms.spray={value:new Vector4(...web)}
  const air=`
    uniform vec4 spray;
    vec4 spindrift(vec3 eye,vec3 dir,float reach){

      // Compress the integration volume around the sloping ledges.
      vec3 origin=vec3(31.8,8.35+spray.z,14.5);
      vec3 a=eye-origin;
      vec3 rd=vec3(dir.x,dir.y-.284*dir.x,dir.z+.18*dir.x);
      vec3 ro=vec3(a.x,a.y-.284*a.x,a.z+.18*a.x);
      vec3 sz=vec3(11.81,7.98,11.18);
      vec3 u=rd/sz,v=ro/sz;
      float A=dot(u,u),B=dot(v,u),C=dot(v,v)-1.;
      float det=B*B-A*C;
      if(det<=0.)return vec4(0.);
      float d=sqrt(det);
      float enter=max(0.,(-B-d)/A),leave=min(reach,(-B+d)/A);
      if(leave<=enter)return vec4(0.);
      float stepSize=(leave-enter)/20.;
      vec4 accum=vec4(0.);
      for(int i=0;i<20;++i){
        float t=enter+(float(i)+.5)*stepSize;
        vec3 p=ro+rd*t;
        vec3 q=p*vec3(.0081,.0149,.0038);
        q.y+=.22*q.z-.31*q.x;
        float n=textureLod(turbulence,q+vec3(.41,.36,.764),0.).r;
        float f=textureLod(turbulence,q.yzx*2.79+vec3(.28,.63,.135),0.).r;
        float s=textureLod(turbulence,q.zxy*6.39,0.).r;
        float grain=.52*(n-.46)+.324*(f-.51)+.154*(s-.5);
        vec3 loc=p/sz;
        float falloff=1.-smoothstep(.57,1.,dot(loc,loc));
        // Three crests become a single plume as spray moves downwind.
        vec3 v1=(p-vec3(4.81,4.04,-1.11))/vec3(1.12,1.68,1.98);
        v1.x-=.625*v1.y;
        vec3 v2=(p-vec3(.72,3.28,1.73))/vec3(1.89,1.41,2.63);
        v2.y-=.37*v2.x;
        vec3 v3=(p-vec3(-3.87,.81,2.96))/vec3(4.32,1.64,3.15);
        vec3 v4=(p-vec3(-.81,.24,1.36))/vec3(9.11,2.14,6.51);
        float shell=min(min(dot(v1,v1),dot(v2,v2)),min(dot(v3,v3),dot(v4,v4)));
        vec3 v5=(p-vec3(4.42,.64,1.27))/vec3(6.98,2.01,3.68);
        vec3 v6=(p-vec3(3.57,2.47,1.67))/vec3(1.62,1.22,2.13);
        v6.y-=.32*v6.x;
        shell=min(shell,min(dot(v5,v5),dot(v6,v6)));
        float opacity=falloff*(smoothstep(-.69,.95,1.-shell+spray.y*3.51*grain)+.057);
        float broadGlow=exp(-2.17*(p.y-1.1)*(p.y-1.1)/8.)*falloff;
        float depth=1.-exp(-spray.x*opacity*stepSize);
        float lift=smoothstep(.31,4.15,p.y+grain*6.12+.43*f);
        vec3 glow=mix(vec3(.97,.52,.431),vec3(1.84,1.18,1.07),lift);
        float edge=smoothstep(.13,.87,shell-.94*grain);
        float fleck=.97+.71*(s-.5)+2.19*(f-.5)+1.38*(n-.5);
        glow*=max(.19,fleck)*(.64+.63*edge);
        glow+=vec3(.47,.29,.26)*edge*lift*(.59+.75*grain);
        glow=mix(vec3(.836,.357,.28),glow,smoothstep(.051,.431,opacity));
        glow+=broadGlow*vec3(.18,.062,.036);
        float light=textureLod(turbulence,vec3(.011*(p.y-.3*p.x),.019*p.x,.002*p.z),0.).r;
        glow*=.21+1.95*smoothstep(.29,.755,light);
        glow*=.64+.76*smoothstep(.19,.73,textureLod(turbulence,vec3(p.x*.016,p.y*.037-.011*p.x,.15),0.).r);
        glow+=vec3(.47,.315,.296)*smoothstep(.3,1.,opacity);
        float occlusion=(1.-accum.a)*depth;
        accum.rgb+=glow*spray.w*occlusion;
        accum.a+=occlusion;
        if(accum.a>.995)break;
      }
      return accum;
    }`
  m.fragmentShader=m.fragmentShader.replace('void main(){',air+'\nvoid main(){')
    .replace('gl_FragColor=scatterCloud(eye,dir,limit,.56);',`
      vec4 steam=spindrift(eye,dir,limit);
      gl_FragColor=steam+scatterCloud(eye,dir,limit,.56)*(1.-steam.a);`)
  if(!m.fragmentShader.includes('vec4 steam=spindrift('))throw Error('Missing A01 depth integration')
  return {lamps:plumes.length,samples:20,parameters:m.uniforms.spray.value.toArray()}
}
