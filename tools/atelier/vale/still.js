import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

// Rotated grid supersampling after an idle zoom. Only the pixel resolve is
// repeated. The original camera controls, selection and mesh LOD stay fixed.
// Publish a complete image once, never accumulate across camera poses.
export function stillFrame(renderer,camera,composer,stream){
  const points=[[-.375,-.125],[.125,-.375],[.375,.125],[-.125,.375]]
  const material=new T.ShaderMaterial({
    uniforms:{inputMap:{value:null},weight:{value:1}},
    depthTest:false,depthWrite:false,transparent:true,toneMapped:false,
    vertexShader:`varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D inputMap;
      uniform float weight;
      varying vec2 coord;
      void main(){gl_FragColor=vec4(texture2D(inputMap,coord).rgb,weight);}`
  })
  const quad=new FullScreenQuad(material)
  const metrics={busy:false,completed:0,cancelled:0,samples:0,bytes:0,lastMs:0}
  let timer,frame,buffer,started
  function cancel(){
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    if(metrics.busy&&metrics.samples)metrics.cancelled++
    metrics.busy=false
    metrics.samples=0
  }
  function release(){
    buffer?.dispose()
    buffer=undefined
    metrics.bytes=0
  }
  function draw(src,dst,weight){
    const clear=renderer.autoClear
    try{
      renderer.autoClear=false
      renderer.setRenderTarget(dst)
      material.uniforms.inputMap.value=src.texture
      material.uniforms.weight.value=weight
      material.blending=weight===1?T.NoBlending:T.NormalBlending
      quad.render(renderer)
    }finally{
      material.uniforms.inputMap.value=null
      renderer.autoClear=clear
      renderer.setRenderTarget(null)
    }
  }
  function refine(){
    const {busy,resident}=stream.stats
    if(busy){
      // The last chunk schedules another normal frame. Retry as well if the
      // choice settled with no changes or if a request used its fallback.
      if(metrics.samples)cancel()
      else timer=setTimeout(refine,120)
      return
    }
    if(!resident.some(key=>key.startsWith('paint-'))){
      release()
      cancel()
      return
    }
    const {width,height}=renderer.domElement
    if(!metrics.samples)started=performance.now()
    if(!buffer)buffer=new T.WebGLRenderTarget(width,height,{depthBuffer:false,stencilBuffer:false})
    buffer.setSize(width,height)
    metrics.bytes=width*height*4
    const [x,y]=points[metrics.samples]
    const projection=camera.projectionMatrix.clone()
    const inverse=camera.projectionMatrixInverse.clone()
    const screen=composer.renderToScreen
    try{
      camera.projectionMatrix.elements[8]+=2*x/width
      camera.projectionMatrix.elements[9]+=2*y/height
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      composer.renderToScreen=false
      composer.render()
    }finally{
      composer.renderToScreen=screen
      camera.projectionMatrix.copy(projection)
      camera.projectionMatrixInverse.copy(inverse)
    }
    // readBuffer contains display RGB after OutputPass and FXAA.
    draw(composer.readBuffer,buffer,1/++metrics.samples)
    if(metrics.samples===points.length){
      draw(buffer,null,1)
      metrics.completed++
      metrics.lastMs=Math.round(performance.now()-started)
      metrics.busy=false
    }else frame=requestAnimationFrame(refine)
  }
  function schedule(clay){
    cancel()
    if(clay||renderer.getContext().isContextLost())return
    metrics.busy=true
    timer=setTimeout(()=>{frame=requestAnimationFrame(refine)},320)
  }
  return {cancel,schedule,metrics,reset(){cancel();release()}}
}
