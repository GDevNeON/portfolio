import {ShaderChunk,DoubleSide} from 'three'

// Dampen frequencies smaller than a pixel to keep close detail stable when orbiting.
// Each noise field lives in world metres. Its origin never follows the camera.
const field=`
  varying vec3 worldPigment;
  float poreHash(vec3 p){
    p=fract(p*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
  }
  float pore(vec3 p){
    vec3 i=floor(p),q=fract(p);
    q=q*q*(3.-2.*q);
    vec3 d=vec3(1.,0.,1.);
    return mix(mix(mix(poreHash(i),poreHash(i+d.xyy),q.x),mix(poreHash(i+d.yxy),poreHash(i+d.xxy),q.x),q.y),
      mix(mix(poreHash(i+d.yyx),poreHash(i+d.xyx),q.x),mix(poreHash(i+d.yxx),poreHash(i+d.xxx),q.x),q.y),q.z)-.5;
  }
  // A tapered mark in the tangent plane. Random offset, length, curvature
  // and value share a cell seed. Integrate its edges over the pixel width.
  float dash(vec2 p,float seed){
    vec2 bw=fwidth(p);
    float support=1.-smoothstep(.29,1.18,max(bw.x,bw.y));
    vec2 cell=floor(p),q=fract(p)-.5;
    float s=poreHash(vec3(cell,seed));
    float h=poreHash(vec3(cell,seed+4.11));
    q.y+=.37*(h-.5)+q.x*(s-.5)*.53+q.x*q.x*.3;
    float w=clamp(.033+.062*h-.48*q.x*q.x,.001,.14);
    float aa=clamp(.47*bw.y+.19*bw.x,.014,.31);
    float coverage=(1.-smoothstep(w-aa,w+aa,abs(q.y)))*
      (1.-smoothstep(.21+.093*s,.45,abs(q.x)));
    return (s-.41)*coverage*support;
  }
  float grainAt(vec3 p){
    return pore(p)*(1.-smoothstep(.42,1.7,length(fwidth(p))));
  }
`

// Point lights in the GLB carry the radius used by Blender. Keep their falloff
// finite on the nearby wall and on the crystal tips. These lights cast no shadows.
export function areaFalloff(shader,lights,diffuseOnly=false,compact=false){
  if(!lights?.length)return
  const begin=ShaderChunk.lights_fragment_begin
  const hook='getPointLightInfo( pointLight, geometryPosition, directLight );'
  if(!begin.includes(hook))throw Error('Unexpected Three point-light shader')
  // The streamed valley has no point-light shadow samplers. Its lamps
  // share one dynamic loop so the WebGL compiler need not instantiate an
  // entire copy of the specular BRDF for every light on every material.
  // The directional shadow and all other light types retain Three's code.
  if(compact){
    const first=begin.indexOf('PointLight pointLight;')
    const last=begin.indexOf('#pragma unroll_loop_end',first)
    if(first<0||last<first)throw Error('Unexpected Three light loop')
    shader.uniforms.valeLamps={value:lights.length}
    shader.uniforms.radiusSquared={value:lights.map(l=>l[7]*l[7])}
    const body=diffuseOnly?`
      vec3 delta=pointLights[i].position-geometryPosition;
      float d2=max(.0001,dot(delta,delta));
      float facing=max(0.,dot(geometryNormal,delta))*inversesqrt(d2);
      fillLight+=pointLights[i].color*(facing/(d2+radiusSquared[i]));`:`
      PointLight lamp=pointLights[i];
      getPointLightInfo(lamp,geometryPosition,directLight);
      vec3 delta=lamp.position-geometryPosition;
      float d2=dot(delta,delta);
      directLight.color*=d2/max(.01,d2+radiusSquared[i]);
      RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);`
    const fill=begin.slice(0,first)+`
      #if NUM_POINT_LIGHT_SHADOWS > 0
        #error Streamed valley requires unshadowed local lights
      #endif
      vec3 fillLight=vec3(0.);
      for(int i=0;i<valeLamps;i++){
        ${body}
      }
      ${diffuseOnly?'reflectedLight.directDiffuse+=fillLight*BRDF_Lambert(material.diffuseColor);':''}
    `+begin.slice(last+'#pragma unroll_loop_end'.length)
    shader.fragmentShader=`uniform int valeLamps;\nuniform float radiusSquared[${lights.length}];\n`+
      shader.fragmentShader.replace('#include <lights_fragment_begin>',fill)
    return
  }
  // The valley has many local lights. On matte surfaces accumulate
  // Lambert irradiance once, retaining the full BRDF for the sun and
  // polished metals. This path only covers unshadowed point lights.
  if(diffuseOnly){
    const first=begin.indexOf('PointLight pointLight;')
    const last=begin.indexOf('#pragma unroll_loop_end',first)
    if(first<0||last<first)throw Error('Unexpected Three light loop')
    shader.uniforms.radiusSquared={value:lights.map(l=>l[7]*l[7])}
    const fill=begin.slice(0,first)+`
      vec3 fillLight=vec3(0.);
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
        {
          vec3 delta=pointLights[ i ].position-geometryPosition;
          float d2=max(.0001,dot(delta,delta));
          float facing=max(0.,dot(geometryNormal,delta))*inversesqrt(d2);
          fillLight+=pointLights[ i ].color*(facing/(d2+radiusSquared[ i ]));
        }
      }
      #pragma unroll_loop_end
      reflectedLight.directDiffuse+=fillLight*BRDF_Lambert(material.diffuseColor);
    `+begin.slice(last+'#pragma unroll_loop_end'.length)
    shader.fragmentShader=`uniform float radiusSquared[${lights.length}];\n`+
      shader.fragmentShader.replace('#include <lights_fragment_begin>',fill)
    return
  }
  const injected=begin.replace(hook,hook+`
    directLight.color *= lampAttenuation(pointLight.position-geometryPosition,lampRadii[ i ]);`)
  shader.uniforms.lampRadii={value:lights.map(l=>l[7])}
  shader.fragmentShader=`
    uniform float lampRadii[${lights.length}];
    float lampAttenuation(vec3 ray,float radius){
      float d=dot(ray,ray);
      return d/max(.01,d+radius*radius);
    }
  `+shader.fragmentShader.replace('#include <lights_fragment_begin>',injected)
}

// The same rest-space mapping and range test as BrushUVQ in Cycles.
// Orbit, mirror and shadow cameras never determine which texels are read.
const brushGLSL=`
  uniform sampler2D paintMap;
  vec3 pigmentAt(vec3 p){
    const float slope=4.4/60.;
    float c=inversesqrt(1.+slope*slope);
    float y=p.y-31.,z=80.-p.z,d=(z-slope*y)*c;
    vec2 offset=vec2(p.x,-(y+slope*z)*c)*1890./max(.1,d);
    if(d<16.||abs(offset.x)>=1920.||abs(offset.y)>=476.)return vec3(1.);
    vec2 uv=offset+vec2(1984.,512.);
    if(offset.x>=0.)uv+=vec2(-1920.,1024.);
    vec4 pigment=texture2D(paintMap,uv/2048.)*255.;
    float delta=abs(48.*log2(d)-191.-pigment.a);
    float strength=clamp((1.28-delta)/.74,0.,1.)*step(.5,pigment.a);
    return mix(vec3(1.),exp2((pigment.rgb-128.)/42.),strength);
  }
`
// Filter individual colour corrections *after* testing each sample's depth.
// Filtering packed depth first would introduce false contours across leaves.
const pageGLSL=`
  uniform sampler2D paintMap;
  uniform highp sampler2DArray nearMap;
  uniform float layerId[12];
  vec4 brushTap(ivec2 uv,int layer,float z){
    vec4 s=layer<0?texelFetch(paintMap,uv,0):texelFetch(nearMap,ivec3(uv,layer),0);
    vec4 raw=s*255.;
    float w=step(.5,raw.a)*(1.-smoothstep(.55,1.74,abs(z-raw.a)));
    return vec4((raw.rgb-128.)*w,w);
  }
  // Positive cubic B-spline. Only for magnified texels. Depth filtering
  // happens inside each tap, so a thin rope cannot tint the sail behind it.
  vec4 basis(float t){
    float s=1.-t;
    return vec4(s*s*s,4.+t*t*(3.*t-6.),4.+s*s*(3.*s-6.),t*t*t)/6.;
  }
  vec3 sampleBrush(vec2 coord,int layer,float z,float softness){
    vec2 f=fract(coord-.5);
    ivec2 a=ivec2(floor(coord-.5));
    if(layer>=0)a=clamp(a,ivec2(0),ivec2(1278,950));
    vec4 filtered=vec4(0.);
    if(softness>.001){
      vec4 wx=basis(f.x),wy=basis(f.y);
      vec4 linearX=vec4(0.,1.-f.x,f.x,0.);
      vec4 linearY=vec4(0.,1.-f.y,f.y,0.);
      for(int j=0;j<4;j++)for(int i=0;i<4;i++){
        ivec2 k=a+ivec2(i-1,j-1);
        if(layer>=0)k=clamp(k,ivec2(0),ivec2(1279,951));
        filtered+=brushTap(k,layer,z)*mix(linearX[i]*linearY[j],wx[i]*wy[j],softness);
      }
    }else{
      vec4 x=mix(brushTap(a,layer,z),brushTap(a+ivec2(1,0),layer,z),f.x);
      vec4 y=mix(brushTap(a+ivec2(0,1),layer,z),brushTap(a+ivec2(1,1),layer,z),f.x);
      filtered=mix(x,y,f.y);
    }
    // Feather a missing neighbour without turning alpha into a dark halo.
    return filtered.rgb/max(.72,filtered.a);
  }
  vec3 pigmentAt(vec3 p){
    const float slope=4.4/60.;
    float c=inversesqrt(1.+slope*slope);
    float y=p.y-31.,z=80.-p.z,d=(z-slope*y)*c;
    vec2 xy=vec2(p.x,-(y+slope*z)*c)*945./max(.1,d)+vec2(960.,238.);
    vec2 extent=fwidth(xy);
    float texels=max(extent.x,extent.y);
    if(d<16.||any(lessThan(xy,vec2(0.)))||any(greaterThanEqual(xy,vec2(1920.,476.))))return vec3(0.);
    vec2 uv=xy+vec2(32.,18.);
    if(xy.x>=960.)uv+=vec2(-960.,512.);
    float code=48.*log2(d)-191.;
    vec2 tile=xy/vec2(320.,238.);
    int layer=int(layerId[int(tile.x)+6*int(tile.y)]);
    vec2 edge=min(fract(tile),1.-fract(tile))*vec2(320.,238.);
    float fade=layer<0?0.:smoothstep(0.,5.,min(edge.x,edge.y));
    // A fully covered point samples a single layer, even at maximum zoom.
    vec3 ev=vec3(0.);
    if(fade<1.)ev=sampleBrush(uv,-1,code,1.-smoothstep(.21,.59,texels));
    if(fade>0.){
      vec3 fine=sampleBrush(fract(tile)*vec2(1280.,952.),layer,code,1.-smoothstep(.21,.59,texels*4.));
      ev=mix(ev,fine,fade);
    }
    return ev/42.;
  }
`
export function surfaceFinish(mat,kind,info,paint){
  const foldedLeaf=!!paint?.pages&&kind==='Leaves'
  const chalk=!!paint?.pages&&kind==='Limestone'
  const painted=paint&&!['Cloud','River','Glow','Foam','Copper'].includes(kind)
  const {variation,specular}=mat.userData
  if(!Number.isFinite(variation+specular))throw Error('Missing surface profile for '+kind)
  if(kind==='Land')mat.shadowSide=DoubleSide
  const stone=['Rock','Land','Masonry','Limestone','Plaster','Ridge'].includes(kind)
  const wood=kind==='Timber'||kind==='Bark'
  const foliage=['Petal','Leaves','Grass','Fin'].includes(kind)
  const ice=kind==='Glacier'||kind==='Crystal'
  const wet=stone&&info.water&&kind!=='Plaster'
  const level=(info.water?.level??0).toFixed(3)
  const cloud=kind==='Cloud'
  const glow=kind==='Glow' ? 1.39 : kind==='Foam' ? .095 : 0
  const scale=cloud ? .18 : foliage ? 3.9 : kind==='Cloth' ? 7.3 : wood ? 1.15 : .57
  const relief=stone ? .39 : wood ? .34 : ice ? .065 : cloud ? .17 : foliage ? .09 : .16
  if(mat.normalMap)mat.normalScale.multiplyScalar(.57)
  if(glow)mat.emissive.setRGB(glow,glow,glow)
  mat.customProgramCacheKey=()=>kind+(painted?(paint.pages?'-paged':'-painted'):'-mineral')
  mat.onBeforeCompile=shader=>{
    const pools=paint?.pages&&kind==='Glacier'&&info.springWater
    const chart=foldedLeaf||chalk||pools||(paint?.pages&&kind==='Rock')
    const leafUV=chart?'varying vec2 veinUV;\n':''
    shader.vertexShader=leafUV+'varying vec3 worldPigment;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
        ${chart?'veinUV=uv;':''}
        vec4 pointPigment=vec4(position,1.);
        #ifdef USE_INSTANCING
          pointPigment=instanceMatrix*pointPigment;
        #endif
        worldPigment=(modelMatrix*pointPigment).xyz;
      `)
    if(painted)shader.uniforms.paintMap={value:paint}
    if(painted&&paint.pages){
      shader.uniforms.nearMap={value:paint.pages.texture}
      shader.uniforms.layerId={value:paint.pages.indices}
    }
    shader.fragmentShader=leafUV+(painted?(paint.pages?pageGLSL:brushGLSL):'')+field+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      ${painted&&paint.pages?`
        // Grazing faces receive too few study samples per metre. Fall back
        // to the intrinsic grain where the footprint becomes elongated.
        vec3 fromStudy=normalize(vec3(0.,31.,80.)-worldPigment);
        vec3 worldFacing=inverseTransformDirection(normalize(vNormal),viewMatrix);
        float footprint=smoothstep(.09,.48,abs(dot(fromStudy,worldFacing)));
        float ratio=distance(cameraPosition,worldPigment)/max(1.,distance(vec3(0.,31.,80.),worldPigment));
        // Near, grazing views expose a very small footprint in the original
        // study. Let the local brush relief take over from stretched marks.
        float broadInk=mix(${kind==='Land'||kind==='Rock'?'.28':'.49'},1.,smoothstep(.065,.48,ratio));
        // Keep the base surface visible from the side. The measured hue
        // loses confidence as the view diverges from the reference ray.
        float agreement=dot(fromStudy,normalize(cameraPosition-worldPigment));
        float oblique=mix(.23,1.,smoothstep(.36,.96,agreement));
        float visibility=mix(.14,1.,footprint)*broadInk*oblique*${kind==='Cloth'?'.79':kind==='Azure'?'1.09':'1.'};
        vec3 ev=pigmentAt(worldPigment)*visibility;
        ${kind==='Rock'?`
          // Damp coloured spill at raised joints in shadow.
          vec3 grey=vec3(dot(ev,vec3(.2126,.7152,.0722)));
          ev=mix(grey,ev,mix(.59,.88,smoothstep(.14,.81,ratio)));
        `:''}
        diffuseColor.rgb*=exp2(ev);
      `:painted?'diffuseColor.rgb*=pigmentAt(worldPigment);':''}
      vec3 pigmentP=worldPigment*${scale.toFixed(3)};
      ${wood?'pigmentP*=vec3(2.12,.21,2.12);':''}
      ${info.id==='A01'&&kind==='Land'?'pigmentP*=vec3(.61,1.46,3.17);':''}
      ${info.id==='A01'&&(kind==='Rock'||ice)?'pigmentP*=vec3(1.63,.37,1.71);':''}
      float broad=grainAt(pigmentP);
      float grain=grainAt(pigmentP*5.43+vec3(11.,7.,19.));
      float fleck=grainAt(pigmentP*25.6);
      float roughPattern=clamp(2.15*broad+1.13*grain+.48*fleck,-1.,1.);
      float wetBand=${wet?'1.-smoothstep(.16,1.25,worldPigment.y-('+level+')+.66*grain)':'0.'};
      float surfaceHeight=.68*broad+.47*grain+.27*fleck;
      ${paint?.pages&&kind==='Cloth'?`
        // Thread pairs are continuous in world units and fade below a pixel.
        vec2 yarn=vec2(worldPigment.y+.046*worldPigment.z,worldPigment.x-.23*worldPigment.y)*345.;
        vec2 thread=sin(yarn)*(1.-smoothstep(vec2(1.1),vec2(3.),fwidth(yarn)));
        diffuseColor.rgb*=1.+.038*thread.x+.023*thread.y+.014*thread.x*thread.y;
      `:''}
      ${foldedLeaf?`
        // Veins travel with the crease, taper before the margin and disappear
        // when a blade is smaller than a few pixels in the current view.
        float t=veinUV.y;
        float x=abs(veinUV.x-3.);
        float blade=step(1.8,veinUV.x);
        float scaleUV=length(fwidth(veinUV));
        float resolve=blade*(1.-smoothstep(.035,.18,scaleUV));
        // Keep the original crease and tip. For well-resolved blades only,
        // cut the two angular shoulders into a continuous curved margin.
        // Its width and midrib follow the original five-vertex UV chart.
        float distanceToEye=length(cameraPosition-worldPigment);
        float nearBlade=resolve*(1.-smoothstep(4.,16.,distanceToEye));
        float shoulder=clamp(t/.51,0.,1.)*clamp((1.-t)/.49,0.,1.);
        float margin=shoulder*(.984-.304*shoulder*shoulder);
        float tooth=.011*sin(76.*t+.54)*smoothstep(.15,.64,shoulder)*
            (1.-smoothstep(.009,.047,scaleUV));
        float profile=mix(shoulder+.02,margin+tooth,nearBlade);
        if(nearBlade>.01&&x>profile)discard;
        float rim=nearBlade*(1.-smoothstep(.009,.052+scaleUV,profile-x));
        diffuseColor.rgb*=1.+.22*rim+.21*nearBlade*t;
        diffuseColor.rgb+=vec3(.012,.026,.003)*nearBlade*clamp(.78+grain,0.,1.);
        float midrib=(1.-smoothstep(.005,.043+scaleUV,x))*(1.-.67*t);
        float arch=t-.23*x+.057*x*x;
        float lateral=(1.-smoothstep(.016,.078+scaleUV,abs(fract(arch*7.2)-.5)))*
          (1.-smoothstep(.4,.92,x));
        float vein=resolve*(midrib+.45*lateral);
        surfaceHeight+=vein*.25;
        diffuseColor.rgb*=1.+.16*vein+.072*resolve*(1.-t);
        diffuseColor.rgb+=vec3(.067,.088,.017)*vein;
      `:''}
      ${paint?.pages&&kind==='Bark'?`
        // Along-grain channels curve around the elbows of the big oak.
        // Use a low-frequency field to bend both early and late wood.
        vec3 p=worldPigment;
        float axis=smoothstep(29.,36.,p.y);
        vec2 cut=mix(p.xz,vec2(p.y+.198*p.x,p.z+.072*p.x),axis);
        float line=dot(cut,vec2(43.,21.))+4.8*grain+9.3*broad;
        float groove=(1.-smoothstep(.14,.54,abs(sin(line))))*
            (1.-smoothstep(.49,1.44,fwidth(line)));
        surfaceHeight+=.24*grain-.24*groove;
        diffuseColor.rgb*=vec3(1.04,.98,.93)*(.99-.21*groove+.21*fleck);
        if(p.y>33.)diffuseColor.rgb*=mix(vec3(1.),vec3(1.55,1.39,.95),smoothstep(.17,.42,grain+.34*broad));
      `:''}
      ${paint?.pages&&(ice||kind==='Rock')?`
        // Striae in the inclined fans, broken beds on the lower cliffs.
        // Derivatives fade each frequency separately as the camera recedes.
        vec3 p=worldPigment;
        float fan=smoothstep(15.,29.,p.y);
        float skew=clamp((p.x+42.)*.008,-.81,.79)*fan;
        float joint=p.x-skew*p.y+.38*p.z+.14*grain+1.17*broad;
        float seam=joint*17.;
        float line=(1.-smoothstep(.0,.28,abs(sin(seam))))*
          (1.-smoothstep(.38,1.48,fwidth(seam)));
        float crease=line*clamp(.36+grain*2.9,0.,1.);
        surfaceHeight+=.19*fleck-.18*crease;
        diffuseColor.rgb*=1.-.24*crease+.17*fleck;
        diffuseColor.rgb+=vec3(.024,.04,.062)*max(0.,grain)*fan;
        ${kind==='Rock'?`
        // Follow the chart down each folded blade. The ramp crosses the
        // spine twice, so neither side has a longitudinal seam. Fade the
        // individual fibres before a screen pixel spans their whole width.
        float mineral=1.-step(.55,abs(veinUV.x-64.5));
        float moor=1.-step(.55,abs(veinUV.x-72.5));
        float tufa=1.-step(.56,abs(veinUV.x-84.5));
        // Tall flutes grow in gravity direction below the horizontal lip.
        vec2 cracks=vec2(p.x*.74+p.z+.015*grain,p.y+.109*broad);
        float flute=dash(cracks*vec2(11.3,.68),2.17)+.59*dash(cracks*vec2(25.7,2.4),.61);
        float erosion=grainAt(vec3(cracks.x*3.8,cracks.y*.36,p.z*.36));
        float wear=tufa*(flute+.64*erosion);
        float cutRock=tufa*max(0.,-.08-erosion)*(1.-smoothstep(.48,.9,abs(normalize(cross(dFdx(p),dFdy(p))).y)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.021,.031),.62*cutRock);
        surfaceHeight+=.26*wear;
        diffuseColor.rgb*=1.+.78*wear;
        vec2 ridge=vec2(veinUV.x-64.,veinUV.y);
        ridge.y+=.032*broad+.006*grain;
        vec2 across=vec2(p.x-.31*p.z,p.z+.23*p.x+.09*broad);
        vec2 strokeUV=mix(ridge*vec2(15.,76.),across*vec2(2.7,10.4),moor);
        float flake=dash(strokeUV,.84)+.71*dash(strokeUV*vec2(3.4,2.3)+.29,4.06);
        float track=(mineral+moor)*flake;
        diffuseColor.rgb*=1.+.68*track;
        diffuseColor.rgb+=max(0.,track)*mix(vec3(.079,.137,.201),vec3(.075,.066,.022),moor);
        surfaceHeight+=.29*track;
        // Mica seams crossing the vertical joints in the bedded stone.
        // Select layers by height, with an inclination common to adjacent
        // blocks. Truncate each stroke at a local fracture.
        float plane=p.y+.081*p.x-.173*p.z+.14*broad+.033*grain;
        float slip=grainAt(vec3(p.x*.87,p.z*.81,plane*8.3));
        vec2 face=vec2(p.x+.54*p.z,plane+.08*slip);
        float edge=dash(face*vec2(1.68,6.9),3.14)+.72*dash(face*vec2(4.3,19.3)+.6,8.2);
        float exposure=smoothstep(-.27,.23,slip+.31*grain)*(1.-fan)*(1.-mineral-moor);
        float light=max(0.,edge);
        surfaceHeight+=.22*edge*exposure+.18*slip*(1.-mineral-moor);
        diffuseColor.rgb*=1.+.21*slip*(1.-mineral-moor)+.74*edge*exposure;
        diffuseColor.rgb+=vec3(.026,.018,.014)*light*exposure;`:''}
      `:''}
      ${paint?.pages&&(kind==='Azure'||kind==='Plaster'||kind==='Limestone')?`
        // Hand-laid glaze and small plaster chips on all sides of the drum.
        vec3 pt=worldPigment;
        float band=pt.y*112.+pt.x*4.1+pt.z*3.9+grain*9.+fleck*3.;
        float stroke=sin(band)*(1.-smoothstep(.71,2.43,fwidth(band)));
        surfaceHeight+=.056*stroke+.08*fleck;
        diffuseColor.rgb*=1.+.039*stroke+.1*fleck;
      `:''}
      ${stone?`
        float beds=sin(worldPigment.y*4.7+worldPigment.x*.6+worldPigment.z*.43+broad*3.7);
        float wall=1.-abs(inverseTransformDirection(normalize(vNormal),viewMatrix).y);
        float banding=wall*beds*(1.-smoothstep(.13,.76,fwidth(worldPigment.y)));
        surfaceHeight+=.115*banding;
        diffuseColor.rgb*=vec3(.93,.92,.9)+.09*banding;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.44,.56,.48),wetBand);
      `:''}
      diffuseColor.rgb*=clamp(${ice?'.88':cloud?'.81':foliage?'.78':'.77'}+
          surfaceHeight*${stone||wood?'.61':ice||foliage?'.29':'.41'},.36,1.12);
      ${info.id==='A09'&&foliage?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.38,.23),.061);':''}
      ${kind==='Copper'?`
        float patina=.65*smoothstep(.06,.42,broad+.19*grain);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.073,.129,.097),patina);
      `:''}
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      // Apply the diffuse bounce after vertex colour. Otherwise the bark
      // darkens the projected sunlight a second time.
      ${info.canopyHeight&&['Azure','Limestone','Plaster','Bark','Masonry'].includes(kind)?`
        // Sun projection in world space matches the canopy plane in Cycles.
        vec3 sunshine=normalize(vec3(${info.sun.map(n=>n.toFixed(5)).join(',')}));
        vec3 canopyP=worldPigment+sunshine*((${info.canopyHeight.toFixed(3)}-worldPigment.y)/sunshine.y);
        float oakZone=smoothstep(43.,48.,worldPigment.x)*smoothstep(21.,29.,worldPigment.y)*
                      smoothstep(-17.,-6.,worldPigment.z);
        // Near tangent surfaces stretch each hole into a long band. Weight
        // the incoming light by incidence and break it at tile boundaries.
        vec3 litNormal=inverseTransformDirection(normalize(vNormal),viewMatrix);
        float incidence=max(0.,dot(litNormal,sunshine));
        float facet=grainAt(5.85*worldPigment+vec3(4.,6.,-3.));
        float cap=grainAt(3.48*canopyP)+.54*grainAt(7.9*canopyP)+.64*facet;
        float dapple=smoothstep(.204,.373,cap)*smoothstep(-.19,.13,grainAt(.68*canopyP));
        dapple*=mix(.09,1.,smoothstep(.054,.62,incidence));
        diffuseColor.rgb+=oakZone*dapple*vec3(${kind==='Bark'?'.398,.198,.027':'.231,.193,.192'});
      `:''}
      ${paint?.pages&&kind==='Land'?`
        float meadow=smoothstep(6.,10.,worldPigment.y)*(1.-smoothstep(19.,34.,worldPigment.y))*
            (1.-smoothstep(24.,44.,abs(worldPigment.x)))*smoothstep(-111.,-66.,worldPigment.z);
        float ochre=smoothstep(.018,.129,diffuseColor.g-diffuseColor.b);
        // Stagger the short strokes downwind. Cover turf only and let
        // each octave vanish as soon as it falls below a pixel.
        vec3 turf=worldPigment;
        float across=turf.z-.18*turf.x+.275*broad+.015*grain;
        float stem=grainAt(vec3(turf.x*4.8,across*29.,turf.y*5.1));
        float tip=grainAt(vec3(turf.x*13.5,across*65.,turf.y*12.4));
        vec2 slopeUV=vec2(turf.x+.31*turf.z,across);
        float stroke=dash(slopeUV*vec2(2.91,8.6),.83)+dash(slopeUV*vec2(4.4,13.3)+.39,6.6);
        stroke+=.79*dash(slopeUV*vec2(6.7,23.1)+.178,1.64);
        float blade=.68*stem+.46*tip+1.46*stroke;
        float grassZone=meadow*ochre;
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.11,1.15,.39)*max(.28,.94+.39*grain+.89*blade),grassZone);
        diffuseColor.rgb+=grassZone*vec3(.156,.104,.012)*max(0.,blade);
        surfaceHeight+=grassZone*.29*blade;
      `:''}
      ${chalk?`
        // Split chalk, a broken dark border and grass growing into the
        // shoulder. The path UV records chainage and signed lateral offset.
        vec3 track=worldPigment;
        float way=step(-102.,track.z)*step(track.z,-.6)*step(-2.,track.x)*step(track.x,24.)*
          step(7.,track.y)*step(track.y,13.);
        vec2 chalkUV=veinUV.yx*vec2(1.83,1.);
        float chips=grainAt(vec3(16.*chalkUV.x,29.*chalkUV.y,track.y));
        float scratch=dash(chalkUV*vec2(3.5,14.),1.58)+dash(chalkUV*vec2(7.3,26.),4.23);
        float lateral=abs(veinUV.x)+.078*grain+.146*chips+.086*scratch;
        float margin=smoothstep(.317,.491,lateral);
        float roadside=way*margin;
        diffuseColor.rgb*=1.+way*clamp(chips*.61+scratch*.89+grain*.23,-.45,.51);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.295,.213,.004)*max(.21,.96+grain*.49+chips*.62+scratch*.91),roadside);
        surfaceHeight+=way*(.19*chips+.33*scratch);
      `:''}
      #ifdef USE_ROUGHNESSMAP
        roughnessFactor=mix(roughness,roughnessFactor,.23);
      #endif
      roughnessFactor=clamp(roughnessFactor+roughPattern*${variation.toFixed(4)}-.2*wetBand,.13,1.);
      ${pools?`
        float springPool=1.-step(.55,abs(veinUV.x-80.5));
        vec2 ripples=vec2(worldPigment.x+.043*grain,worldPigment.z+.22*broad);
        // Broad turquoise pools break into short glints at grazing angles.
        float flow=grainAt(vec3(1.31*ripples.x,4.9*ripples.y,.21));
        float wavelet=springPool*(dash(ripples*vec2(1.86,8.1),.69)+
          .83*dash(ripples*vec2(3.91,17.5),8.2)+.73*flow);
        float glint=smoothstep(.09,.485,wavelet);
        diffuseColor.rgb*=1.+.88*wavelet;
        diffuseColor.rgb+=glint*vec3(.136,.216,.225);
        surfaceHeight+=.39*wavelet;
        roughnessFactor=min(1.,roughnessFactor+.137*springPool);
      `:''}
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      ${kind==='Copper'?'metalnessFactor*=1.-patina;':''}
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      ${chalk?`
        vec3 shoulder=normalize(mat3(viewMatrix)*vec3(-.09*grain,1.,.29*broad));
        normal=normalize(mix(normal,shoulder,.82*roadside));
      `:''}
      vec3 tangX=dFdx(-vViewPosition),tangY=dFdy(-vViewPosition);
      vec3 slopeX=cross(tangY,normal),slopeY=cross(normal,tangX);
      float orient=dot(tangX,slopeX);
      vec2 rise=vec2(dFdx(surfaceHeight)*length(tangX),dFdy(surfaceHeight)*length(tangY));
      vec3 slope=sign(orient)*(slopeX*rise.x+slopeY*rise.y)/max(1.e-10,abs(orient));
      ${paint?.pages&&kind==='Rock'?`
        // Let fractured planes read through the interpolated normals while
        // keeping the softened shoulders of vein and mineral deposits.
        vec3 facet=cross(tangX,tangY);
        float area=dot(facet,facet);
        if(area>1.e-20){
          facet*=inversesqrt(area);
          float d=dot(facet,normal);
          normal=normalize(mix(normal,facet*sign(d),.29*smoothstep(.15,.84,abs(d))));
        }
      `:''}
      normal=normalize(normal-clamp(slope,vec3(-.75),vec3(.75))*${(paint?.pages?relief*.64:relief).toFixed(4)});
    `).replace('#include <lights_physical_fragment>',`
      #include <lights_physical_fragment>
      material.specularColor*=${(2*specular).toFixed(4)};
      ${pools?'material.specularColor*=1.-.91*springPool;':''}
      material.specularColorBlended=mix(material.specularColor,diffuseColor.rgb,metalnessFactor);
    `).replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=diffuseColor.rgb;')
  }
}
