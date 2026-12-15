// WebGL raster FFT port of the accepted WebGPU short-wave glitter field.
import * as T from 'three';
import {createFjordSpectrum} from '../LabWaveField.js';
import {createRasterFft} from './raster-fft.js';

export const SHORT_SPECTRUM=Object.freeze({size:64,domainM:.75,gravity:9.81,tensionOverDensity:.000074,exposureS:1/60,budget:.8});
export function spectrumVariance(data,size,domain,exposureS=0){
 const full=[0,0],filtered=[0,0];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const kx=2*Math.PI*(x<size/2?x:x-size)/domain,ky=2*Math.PI*(y<size/2?y:y-size)/domain,k=Math.hypot(kx,ky),i=(y*size+x)*4;
  const power=2*(data[i]**2+data[i+1]**2),omega=Math.sqrt(9.81*k+.000074*k**3),phase=omega*exposureS*.5,sinc=phase?Math.sin(phase)/phase:1;
  for(let axis=0;axis<2;axis++){const v=power*[kx*kx,ky*ky][axis];full[axis]+=v;filtered[axis]+=v*sinc*sinc;}
 }
 return {full,filtered};
}
export function createShortSpectrumSeed(){
 const {size,domainM,exposureS}=SHORT_SPECTRUM;
 // The same seeded Phillips construction as the existing fjord, with its
 // physical wavelength band shifted into short gravity/capillary ripples.
 const data=createFjordSpectrum(size,16,14291,{directionSpread:.75});
 const initial=spectrumVariance(data,size,domainM),scale=1/Math.sqrt(initial.full[0]+initial.full[1]);
 for(let i=0;i<data.length;i++)data[i]*=scale;
 return {data,...spectrumVariance(data,size,domainM,exposureS)};
}
export function createSpectralGlitterField({fused=true}={}){
 const {size,domainM,exposureS}=SHORT_SPECTRUM,seedData=createShortSpectrumSeed();
 const seed=new T.DataTexture(seedData.data,size,size,T.RGBAFormat,T.FloatType);seed.needsUpdate=true;
 const target=mips=>new T.WebGLRenderTarget(size,size,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:mips,minFilter:mips?T.LinearMipmapLinearFilter:T.NearestFilter,magFilter:mips?T.LinearFilter:T.NearestFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping});
 const ping=[target(false),target(false)],output=target(true);output.texture.anisotropy=4;
 const base={depthTest:false,depthWrite:false,toneMapped:false,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}'};
 const evolve=new T.ShaderMaterial({...base,uniforms:{seed:{value:seed},seconds:{value:0}},fragmentShader:`uniform sampler2D seed;uniform float seconds;
 vec2 complexMul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
 void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec2 q=vec2(p);q-=step(vec2(${size/2}.),q)*${size}.;vec2 k=q*6.283185307/${domainM};float km=length(k);
 float omega=sqrt(9.81*km+.000074*km*km*km);vec2 phase=vec2(cos(omega*seconds),sin(omega*seconds));vec4 h0=texelFetch(seed,p,0);
 float halfExposure=omega*${exposureS*.5};float shutter=abs(halfExposure)<.00001?1.:sin(halfExposure)/halfExposure;
 vec2 h=(complexMul(h0.xy,phase)+complexMul(h0.zw,vec2(phase.x,-phase.y)))*shutter;
 gl_FragColor=vec4(vec2(-h.y,h.x)*k.x,vec2(-h.y,h.x)*k.y);}`});
 const moments=new T.ShaderMaterial({...base,uniforms:{source:{value:ping[0].texture}},fragmentShader:'uniform sampler2D source;void main(){vec2 slope=texelFetch(source,ivec2(gl_FragCoord.xy),0).xz;gl_FragColor=vec4(slope,slope*slope);}'});
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,-1,1),quad=new T.Mesh(new T.PlaneGeometry(2,2),evolve);quad.frustumCulled=false;scene.add(quad);const fft=createRasterFft(size,{fused});let previous=null;
 return {texture:output.texture,target:output,variance:seedData.full,temporalLost:seedData.full.map((v,i)=>v-seedData.filtered[i]),update(renderer,time){
  time=Math.floor(time*30)/30;if(previous===time)return;const destination=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();try{
   evolve.uniforms.seconds.value=time;quad.material=evolve;renderer.setRenderTarget(ping[0]);renderer.render(scene,camera);moments.uniforms.source.value=fft.transform(renderer,ping).texture;
   quad.material=moments;renderer.setRenderTarget(output);renderer.render(scene,camera);previous=time;
  }finally{renderer.setRenderTarget(destination,face,mip);}
 },dispose(){fft.dispose();seed.dispose();ping.forEach(t=>t.dispose());output.dispose();evolve.dispose();moments.dispose();quad.geometry.dispose();}};
}
