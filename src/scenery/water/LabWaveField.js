// Recovered Water Lab wave generator. Spectrum and evolution retained from archive.
import * as THREE from 'three';
import {createRasterFft} from './summer/raster-fft.js';

// Short fjord chop, not ocean swell. Keep slope energy while halving the
// physical wavelengths (and therefore the implied wave heights).
export const SPECTRAL_DOMAINS=[16,60];
export function fftStageIndices(index,span,size){
 const half=span/2,local=index%span,j=local%half;
 let a=index-local+j,b=a+half;
 if(span===2){
  const reverse=value=>{let r=0;for(let n=size;n>1;n/=2){r=r*2+value%2;value=Math.floor(value/2);}return r;};
  a=reverse(a);b=reverse(b);
 }
 return {a,b,angle:2*Math.PI*j/span,sign:local<half?1:-1};
}

// Seeded, fetch-limited Phillips-style spectrum. Thousands of independent
// complex amplitudes, not a small set of hand-picked wave carriers.
export function createFjordSpectrum(size,domain,seed=7139,{directionSpread=0,scaleVariation=0}={}){
 if(size<8||size>256||(size&(size-1)))throw new Error('FFT size must be a power of two from 8 to 256');
 let state=seed>>>0;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
 const raw=new Float64Array(size*size*2);let energy=0;
 const fine=domain===SPECTRAL_DOMAINS[0],knee=2*Math.PI/(fine?3:12),cutoff=2*Math.PI/(fine?.375:1.5);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const kx=2*Math.PI*(x<size/2?x:x-size)/domain,ky=2*Math.PI*(y<size/2?y:y-size)/domain;
  const k2=kx*kx+ky*ky;if(!k2||x===size/2||y===size/2)continue;
  const spread=THREE.MathUtils.clamp(directionSpread,0,1),variation=THREE.MathUtils.clamp(scaleVariation,0,1);
  const direction=(1-spread)*(.12+.88*kx*kx/k2)+spread*.56;
  // Broaden the spectral band, with continuous radial weighting. Keep the
  // same RMS slope energy below, rather than making the surface stronger.
  const localKnee=knee/(1+variation*.8),localCutoff=cutoff*(1+variation*.35);
  const power=Math.exp(-localKnee*localKnee/k2-k2/(localCutoff*localCutoff))*direction/(k2*k2)*(kx>=0?1:.08);
  const radius=Math.sqrt(-2*Math.log(random())*power),phase=random()*2*Math.PI;
  const i=(y*size+x)*2;raw[i]=radius*Math.cos(phase);raw[i+1]=radius*Math.sin(phase);
  energy+=2*k2*(raw[i]*raw[i]+raw[i+1]*raw[i+1]);
 }
 const scale=(fine?.085:.045)/Math.sqrt(energy),data=new Float32Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4,j=((size-y)%size*size+(size-x)%size)*2;
  data[i]=raw[i/2]*scale;data[i+1]=raw[i/2+1]*scale;
  data[i+2]=raw[j]*scale;data[i+3]=-raw[j+1]*scale;
 }
 return data;
}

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
