// Recovered Water Lab wave generator. Spectrum and evolution retained from archive.
import * as THREE from 'three';
import {createRasterFft} from './summer/raster-fft.js';

import {SPECTRAL_DOMAINS,createFjordSpectrum} from './wave-spectrum.js';
export {SPECTRAL_DOMAINS,createFjordSpectrum,fftStageIndices} from './wave-spectrum.js';

export function createSpectralFjordField(size=128,{anisotropicMoments=false,fusedFft=false}={}){
 const seeds=SPECTRAL_DOMAINS.map((domain,i)=>{
  const t=new THREE.DataTexture(createFjordSpectrum(size,domain,7139+i*931),size,size,THREE.RGBAFormat,THREE.FloatType);
  t.needsUpdate=true;return t;
 });
 const makeTarget=mips=>new THREE.WebGLRenderTarget(size,size,{type:THREE.HalfFloatType,
  depthBuffer:false,generateMipmaps:mips,minFilter:mips?THREE.LinearMipmapLinearFilter:THREE.NearestFilter,
  magFilter:mips?THREE.LinearFilter:THREE.NearestFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping});
 const ping=[makeTarget(false),makeTarget(false)],output=SPECTRAL_DOMAINS.map(()=>makeTarget(true));
 const base={depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}'};
 const evolve=new THREE.ShaderMaterial({...base,uniforms:{seed:{value:null},seconds:{value:0},domain:{value:64}},
  fragmentShader:`uniform sampler2D seed;uniform float seconds,domain;
   vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
   void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec2 q=vec2(p);
    q-=step(vec2(${size/2}.),q)*${size}.;vec2 k=q*6.283185307/domain;
    float w=sqrt(9.81*length(k));vec2 phase=vec2(cos(w*seconds),sin(w*seconds));
    vec4 h0=texelFetch(seed,p,0);vec2 h=mul(h0.xy,phase)+mul(h0.zw,vec2(phase.x,-phase.y));
    gl_FragColor=vec4(vec2(-h.y,h.x)*k.x,vec2(-h.y,h.x)*k.y);
   }`});
 const butterfly=new THREE.ShaderMaterial({...base,uniforms:{source:{value:null},span:{value:2},axis:{value:0}},
  fragmentShader:`uniform sampler2D source;uniform int span,axis;
   int reverseBits(int x){int r=0;for(int i=0;i<${Math.log2(size)};i++){r=r*2+x%2;x/=2;}return r;}
   vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
   void main(){ivec2 p=ivec2(gl_FragCoord.xy);int index=axis==0?p.x:p.y;
    int halfSpan=span/2,local=index%span,j=local%halfSpan;
    int ia=index-local+j,ib=ia+halfSpan;
    if(span==2){ia=reverseBits(ia);ib=reverseBits(ib);}
    ivec2 pa=axis==0?ivec2(ia,p.y):ivec2(p.x,ia),pb=axis==0?ivec2(ib,p.y):ivec2(p.x,ib);
    vec4 a=texelFetch(source,pa,0),b=texelFetch(source,pb,0);
    float angle=6.283185307*float(j)/float(span);vec2 w=vec2(cos(angle),sin(angle));
    gl_FragColor=a+(local<halfSpan?1.:-1.)*vec4(mul(b.xy,w),mul(b.zw,w));
   }`});
 const moments=new THREE.ShaderMaterial({...base,uniforms:{source:{value:null}},fragmentShader:`uniform sampler2D source;
  void main(){vec4 s=texelFetch(source,ivec2(gl_FragCoord.xy),0);vec2 slope=s.xz;
   gl_FragColor=vec4(slope,dot(slope,slope),1.);}`});
 if(anisotropicMoments)moments.fragmentShader=moments.fragmentShader.replace('dot(slope,slope),1.','dot(slope,slope),slope.x*slope.x-slope.y*slope.y');
 const scene=new THREE.Scene(),camera=new THREE.Camera(),geometry=new THREE.PlaneGeometry(2,2),quad=new THREE.Mesh(geometry,evolve);
 quad.frustumCulled=false;scene.add(quad);let previous=null,nextCascade=0;
 const draw=(renderer,material,target)=>{quad.material=material;renderer.setRenderTarget(target);renderer.render(scene,camera);};
 const fusedTransform=fusedFft?createRasterFft(size,{fused:true}):null;
 return {textures:output.map(t=>t.texture),targets:output,scales:SPECTRAL_DOMAINS,
  setSpectrum(options={}){
   const seed=Math.round(options.waveSeed??0);
   seeds.forEach((texture,i)=>{texture.image.data=createFjordSpectrum(size,SPECTRAL_DOMAINS[i],7139+i*931+seed*65537,options);texture.needsUpdate=true;});
   previous=null;
  },
  update(renderer,seconds,allCascades=false){
   if(previous===seconds)return;const destination=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
   try{
    // Prime both fields, then stagger them: at 60 FPS each evolves at 30 Hz.
    // The comparison opts into both fields at a shared, quantized 30 Hz time,
    // keeping the result independent of either viewer's rendering cadence.
    const indices=allCascades||previous===null||seconds<previous?[0,1]:[nextCascade];
    indices.forEach(i=>{const domain=SPECTRAL_DOMAINS[i];
     evolve.uniforms.seed.value=seeds[i];evolve.uniforms.seconds.value=seconds;evolve.uniforms.domain.value=domain;
     draw(renderer,evolve,ping[0]);let current=0;
     if(fusedTransform){current=ping.indexOf(fusedTransform.transform(renderer,ping));}else for(let axis=0;axis<2;axis++)for(let span=2;span<=size;span*=2){
      butterfly.uniforms.source.value=ping[current].texture;butterfly.uniforms.axis.value=axis;butterfly.uniforms.span.value=span;
      current=1-current;draw(renderer,butterfly,ping[current]);
     }
     moments.uniforms.source.value=ping[current].texture;draw(renderer,moments,output[i]);
    });nextCascade=1-nextCascade;previous=seconds;
   }finally{renderer.setRenderTarget(destination,face,mip);}
  },dispose(){seeds.forEach(t=>t.dispose());[...ping,...output].forEach(t=>t.dispose());
   fusedTransform?.dispose();evolve.dispose();butterfly.dispose();moments.dispose();geometry.dispose();}
 };
}
