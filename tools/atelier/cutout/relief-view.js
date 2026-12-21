// Source coordinates plus depth encode the same perspective grid as A01.blend.
// No slideshow. Even at rest every fragment comes from a registered cutout.
async function createView(canvas, model) {
  const textures = await Promise.all(model.atlas.map(async payload => {
    const pic = new Image()
    pic.src = 'data:image/png;base64,' + payload
    await pic.decode()
    return pic
  }))
  const gl = canvas.getContext('webgl2', {alpha:true,antialias:false,depth:false,premultipliedAlpha:true})
  if (!gl) {
    const ctx=canvas.getContext('2d')
    canvas.dataset.engine='planes'
    return (center, extent, movement) => {
      ctx.setTransform(canvas.width/extent[0],0,0,canvas.height/extent[1],0,0)
      ctx.clearRect(0,0,extent[0],extent[1])
      ctx.imageSmoothingQuality='high'
      model.layers.forEach((a,i)=>{
        const scale=2*model.focal/(a.near+a.far)
        ctx.drawImage(textures[i], a.left-center[0]+extent[0]/2-movement[0]*scale,
          a.top-center[1]+extent[1]/2+movement[1]*scale)
      })
    }
  }
  function shader(kind, text) {
    const s=gl.createShader(kind)
    gl.shaderSource(s,text)
    gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }
  const program=gl.createProgram()
  gl.attachShader(program, shader(gl.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec3 site;
    layout(location=1) in vec2 uv;
    uniform vec2 center, extent, offset;
    out highp vec2 paint;
    void main() {
      vec2 pixel=site.xy+offset/site.z;
      gl_Position=vec4((pixel-center)*vec2(2.,-2.)/extent,0.,1.);
      paint=uv;
    }`))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    uniform highp sampler2D ink;
    uniform float sharp;
    in highp vec2 paint;
    out vec4 color;
    void main() {
      vec2 size=vec2(textureSize(ink,0));
      vec2 sampleAt=paint*size-.5;
      vec2 f=fract(sampleAt);
      // Retain fine strokes as the viewer zooms in. Native-size texel centres
      // and minification still use the hardware mip chain.
      vec2 uv=paint+sharp*(smoothstep(0.,1.,f)-f)/size;
      vec2 dx=dFdx(paint),dy=dFdy(paint);
      vec2 closest=round(sampleAt);
      bool centre=all(lessThan(abs(sampleAt-closest),vec2(.01)));
      bool resolved=max(length(dx*size),length(dy*size))<1.025;
      if(centre && resolved)
        color=texelFetch(ink,ivec2(closest),0);
      else
        color=textureGrad(ink,uv,dx,dy);
    }`))
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
  gl.disable(gl.DITHER)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  const surfaces=model.layers.map((l,i)=>{
    const vao=gl.createVertexArray()
    gl.bindVertexArray(vao)
    const verts=[], faces=[]
    for(let y=0;y<=l.rows;y++) for(let x=0;x<=l.cols;x++){
      const k=y*(l.cols+1)+x, u=x/l.cols,v=y/l.rows
      verts.push(l.left+u*l.width,l.top+v*l.height,l.values[k],u,v)
      if(x<l.cols&&y<l.rows)faces.push(k,k+l.cols+1,k+l.cols+2,k,k+l.cols+2,k+1)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(faces),gl.STATIC_DRAW)
    const tex=gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,tex)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,textures[i])
    gl.generateMipmap(gl.TEXTURE_2D)
    return {vao,tex,count:faces.length,left:l.left,top:l.top,right:l.left+l.width,bottom:l.top+l.height}
  })
  const location=name=>gl.getUniformLocation(program,name)
  const center=location('center'),extent=location('extent'),offset=location('offset'),sharp=location('sharp')
  canvas.dataset.engine='webgl2'
  return ([x,y],[w,h],[dx,dy])=>{
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(center,x,y)
    gl.uniform2f(extent,w,h)
    gl.uniform2f(offset,-dx*model.focal,dy*model.focal)
    gl.uniform1f(sharp,.48*Math.min(1,Math.max(0,canvas.width/w-1)))
    let drawn=0
    for(const l of surfaces) {
      if(l.left>x+w/2+32||l.right<x-w/2-32||l.top>y+h/2+13||l.bottom<y-h/2-13)continue
      gl.bindVertexArray(l.vao)
      gl.bindTexture(gl.TEXTURE_2D,l.tex)
      gl.drawElements(gl.TRIANGLES,l.count,gl.UNSIGNED_SHORT,0)
      drawn++
    }
    canvas.dataset.drawn=drawn
  }
}
