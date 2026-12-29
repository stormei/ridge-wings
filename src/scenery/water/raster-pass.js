// The archived GLSL water experiments and their half-float equivalence
// diagnostic run on Babylon's WebGL2 backend. Flight uses fjord-spectrum.js.
import {EffectRenderer,EffectWrapper} from '@babylonjs/core/Materials/effectRenderer.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

export function waveTarget(scene,size,mips=false){
 const texture=new RenderTargetTexture('Spectrum '+size,size,scene,{
  type:Constants.TEXTURETYPE_HALF_FLOAT,generateDepthBuffer:false,generateMipMaps:mips,
  samplingMode:mips?Constants.TEXTURE_TRILINEAR_SAMPLINGMODE:Constants.TEXTURE_NEAREST_SAMPLINGMODE
 });
 texture.wrapU=texture.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;
 texture.gammaSpace=false;
 return texture;
}
export function waveSeed(scene,size,data){
 return RawTexture.CreateRGBATexture(data,size,size,scene,false,false,Constants.TEXTURE_NEAREST_SAMPLINGMODE,Constants.TEXTURETYPE_FLOAT);
}
export function rasterPass({uniforms,fragmentShader}){
 return {uniforms,fragmentShader,dispose(){this.wrapper?.dispose();}};
}
export function drawWaterPass(engine,draw){
 const saved=engine._currentRenderTarget,viewport=engine.currentViewport;
 try{draw();}
 finally{
  if(saved)engine.bindFramebuffer(saved);
  else if(engine._currentRenderTarget)engine.restoreDefaultFramebuffer();
  if(viewport)engine.setViewport(viewport);
 }
}
export function createWaveRaster(scene){
 const engine=scene.getEngine(),renderer=new EffectRenderer(engine);
 const integer=new Set(['axis','span','testMode']);
 function prepare(pass){
  const samplers=[],uniforms=[];
  for(const [k,{value}] of Object.entries(pass.uniforms)){
   if(typeof value==='number')uniforms.push(k);else samplers.push(k);
  }
  const wrapper=new EffectWrapper({engine,samplers,uniforms,
   vertexShader:'attribute vec2 position;varying vec2 v;void main(){v=position*.5+.5;gl_Position=vec4(position,0.,1.);}',
   fragmentShader:pass.fragmentShader});
  wrapper.onApplyObservable.add(()=>{
   const effect=wrapper.effect;
   for(const name of uniforms){
    const {value}=pass.uniforms[name];
    if(integer.has(name))effect.setInt(name,value);else effect.setFloat(name,value);
   }
   for(const name of samplers)effect.setTexture(name,pass.uniforms[name].value);
  });
  return wrapper;
 }
 return {scene,calls:0,
  draw(pass,target){
   const wrapper=pass.wrapper??=prepare(pass);
   if(!wrapper.isReady())throw Error(wrapper.effect?.getCompilationError()||'Water shader pending');
   drawWaterPass(engine,()=>renderer.render(wrapper,target));
   this.calls++;
  },
  read(target){
   const size=target.getSize().width;
   const gl=engine.getRenderingCanvas().getContext('webgl2');
   const data=new Uint16Array(size*size*4),saved=engine._currentRenderTarget;
   engine.bindFramebuffer(target.renderTarget);
   try{gl.readPixels(0,0,size,size,gl.RGBA,gl.HALF_FLOAT,data);}
   finally{engine.unBindFramebuffer(target.renderTarget,true);if(saved)engine.bindFramebuffer(saved);}
   return data;
  },
  dispose(){renderer.dispose();}
 };
}
