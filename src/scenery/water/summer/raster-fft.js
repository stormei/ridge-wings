import * as T from 'three';
const rendererHalfRounding=new WeakMap();
function truncatesHalf(renderer){
 if(rendererHalfRounding.has(renderer))return rendererHalfRounding.get(renderer);
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}),bits=new Uint16Array(4),geometry=new T.PlaneGeometry(2,2);
 const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'void main(){gl_FragColor=vec4(.3334);}'});
 const scene=new T.Scene();scene.add(new T.Mesh(geometry,material));renderer.setRenderTarget(target);renderer.render(scene,new T.Camera());renderer.readRenderTargetPixels(target,0,0,1,1,bits);
 target.dispose();geometry.dispose();material.dispose();rendererHalfRounding.set(renderer,bits[0]===0x3555);return rendererHalfRounding.get(renderer);
}
// WebGL equivalent of the WebGPU row/column FFT. The same inverse-transform
// sign, bit reversal and half-float intermediate storage retain the spectrum.
export function createRasterFft(size,{fused=false}={}){
 if(size<8||size>256||(size&(size-1)))throw Error('Unsupported FFT size');
 const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
  uniforms:{source:{value:null},span:{value:2},axis:{value:0}},
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D source;uniform int span,axis;
  int reverseBits(int x){int r=0;for(int i=0;i<${Math.log2(size)};i++){r=r*2+x%2;x/=2;}return r;}
  vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
  void main(){ivec2 p=ivec2(gl_FragCoord.xy);int index=axis==0?p.x:p.y;
   int halfSpan=span/2,local=index%span,j=local%halfSpan;
   int ia=index-local+j,ib=ia+halfSpan;if(span==2){ia=reverseBits(ia);ib=reverseBits(ib);}
   ivec2 pa=axis==0?ivec2(ia,p.y):ivec2(p.x,ia),pb=axis==0?ivec2(ib,p.y):ivec2(p.x,ib);
   vec4 a=texelFetch(source,pa,0),b=texelFetch(source,pb,0);
   float angle=6.283185307*float(j)/float(span);vec2 w=vec2(cos(angle),sin(angle));
   gl_FragColor=a+(local<halfSpan?1.:-1.)*vec4(mul(b.xy,w),mul(b.zw,w));
  }`});
 if(fused)material.fragmentShader=`uniform sampler2D source;uniform int span,axis;
  int reverseBits(int x){int r=0;for(int i=0;i<${Math.log2(size)};i++){r=r*2+x%2;x/=2;}return r;}
  vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
  vec4 firstStage(ivec2 p){int index=axis==0?p.x:p.y;
   int halfSpan=span/2,local=index%span,j=local%halfSpan;
   int ia=index-local+j,ib=ia+halfSpan;if(span==2){ia=reverseBits(ia);ib=reverseBits(ib);}
   ivec2 pa=axis==0?ivec2(ia,p.y):ivec2(p.x,ia),pb=axis==0?ivec2(ib,p.y):ivec2(p.x,ib);
   vec4 a=texelFetch(source,pa,0),b=texelFetch(source,pb,0);
   float angle=6.283185307*float(j)/float(span);vec2 w=vec2(cos(angle),sin(angle));
   return a+(local<halfSpan?1.:-1.)*vec4(mul(b.xy,w),mul(b.zw,w));
  }
  vec2 halfPair(vec2 value){uint packed=packHalf2x16(value);vec2 rounded=unpackHalf2x16(packed);
   #ifndef HALF_TRUNCATE
   return rounded;
   #else
   uint lo=packed&65535u,hi=packed>>16u;
   if(abs(rounded.x)>abs(value.x))lo-=1u;if(abs(rounded.y)>abs(value.y))hi-=1u;
   return unpackHalf2x16(lo|(hi<<16u));
   #endif
  }
  vec4 halfStore(vec4 value){return vec4(halfPair(value.xy),halfPair(value.zw));}
  void main(){ivec2 p=ivec2(gl_FragCoord.xy);
   if(span*2>${size}){gl_FragColor=firstStage(p);return;}
   int index=axis==0?p.x:p.y,secondSpan=span*2,local=index%secondSpan,j=local%span;
   int ia=index-local+j,ib=ia+span;
   ivec2 pa=axis==0?ivec2(ia,p.y):ivec2(p.x,ia),pb=axis==0?ivec2(ib,p.y):ivec2(p.x,ib);
   // Preserve the half-float intermediate store of the separate passes.
   vec4 a=halfStore(firstStage(pa)),b=halfStore(firstStage(pb));
   float angle=6.283185307*float(j)/float(secondSpan);vec2 w=vec2(cos(angle),sin(angle));
   gl_FragColor=a+(local<span?1.:-1.)*vec4(mul(b.xy,w),mul(b.zw,w));
  }`;
 const scene=new T.Scene(),camera=new T.Camera(),geometry=new T.PlaneGeometry(2,2),quad=new T.Mesh(geometry,material);quad.frustumCulled=false;scene.add(quad);let configured=false;
 return {passes:Math.ceil(Math.log2(size)/(fused?2:1))*2,transform(renderer,ping){
  if(fused&&!configured){
   // Render-target conversion can round differently from packHalf2x16 on
   // different drivers. Probe once per renderer during field initialization.
   if(truncatesHalf(renderer))material.defines.HALF_TRUNCATE=1;
   configured=true;material.needsUpdate=true;
  }
  let current=0;for(let axis=0;axis<2;axis++)for(let span=2;span<=size;span*=fused?4:2){
  material.uniforms.source.value=ping[current].texture;material.uniforms.axis.value=axis;material.uniforms.span.value=span;
  current=1-current;renderer.setRenderTarget(ping[current]);renderer.render(scene,camera);
 }return ping[current];},dispose(){material.dispose();geometry.dispose();}};
}
