// WebGL raster FFT port of the accepted WebGPU short-wave glitter field.
import {waveSeed,waveTarget,rasterPass} from '../raster-pass.js';
import {createRasterFft} from './raster-fft.js';

import {SHORT_SPECTRUM,createShortSpectrumSeed} from '../wave-spectrum.js';
export {SHORT_SPECTRUM,createShortSpectrumSeed,spectrumVariance} from '../wave-spectrum.js';

export function createSpectralGlitterField(scene,{fused=true}={}){
 const {size,domainM,exposureS}=SHORT_SPECTRUM,seedData=createShortSpectrumSeed();
 const seed=waveSeed(scene,size,seedData.data);
 const ping=[waveTarget(scene,size),waveTarget(scene,size)],output=waveTarget(scene,size,true);
 output.anisotropicFilteringLevel=4;
 const evolve=rasterPass({uniforms:{seed:{value:seed},seconds:{value:0}},fragmentShader:`uniform sampler2D seed;uniform float seconds;
 vec2 complexMul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
 void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec2 q=vec2(p);q-=step(vec2(${size/2}.),q)*${size}.;vec2 k=q*6.283185307/${domainM};float km=length(k);
 float omega=sqrt(9.81*km+.000074*km*km*km);vec2 phase=vec2(cos(omega*seconds),sin(omega*seconds));vec4 h0=texelFetch(seed,p,0);
 float halfExposure=omega*${exposureS*.5};float shutter=abs(halfExposure)<.00001?1.:sin(halfExposure)/halfExposure;
 vec2 h=(complexMul(h0.xy,phase)+complexMul(h0.zw,vec2(phase.x,-phase.y)))*shutter;
 gl_FragColor=vec4(vec2(-h.y,h.x)*k.x,vec2(-h.y,h.x)*k.y);}`});
 const moments=rasterPass({uniforms:{source:{value:ping[0]}},fragmentShader:'uniform sampler2D source;void main(){vec2 slope=texelFetch(source,ivec2(gl_FragCoord.xy),0).xz;gl_FragColor=vec4(slope,slope*slope);}'});
 const fft=createRasterFft(size,{fused});let previous=null;
 return {texture:output,target:output,variance:seedData.full,temporalLost:seedData.full.map((v,i)=>v-seedData.filtered[i]),update(renderer,time){
  time=Math.floor(time*30)/30;if(previous===time)return;
  evolve.uniforms.seconds.value=time;renderer.draw(evolve,ping[0]);
  moments.uniforms.source.value=fft.transform(renderer,ping);
  renderer.draw(moments,output);previous=time;
 },dispose(){fft.dispose();seed.dispose();ping.forEach(t=>t.dispose());output.dispose();evolve.dispose();moments.dispose();}};
}
