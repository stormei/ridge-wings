import * as THREE from 'three';
import {FJORD_SPECTRUM,validateSpectrum,spectralWindowGLSL,type SpectrumSettings} from './OceanSpectrum.ts';

/** Single-cascade WebGL2 GPU IFFT. RG complex height; output RG slopes,
 * B slope second moment, A height in metres. No per-frame GPU readback. */
export class WaveSimulation {
 readonly settings: SpectrumSettings;
 readonly output: THREE.WebGLRenderTarget;
 private readonly ping: [THREE.WebGLRenderTarget,THREE.WebGLRenderTarget];
 private readonly evolve: THREE.ShaderMaterial;
 private readonly butterfly: THREE.ShaderMaterial;
 private readonly moments: THREE.ShaderMaterial;
 private readonly scene=new THREE.Scene();
 private readonly camera=new THREE.Camera();
 private readonly geometry=new THREE.PlaneGeometry(2,2);
 private readonly quad: THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>;
 private lastTime: number|null=null;
 private disposed=false;
 constructor(settings: SpectrumSettings={...FJORD_SPECTRUM},seed=0){
  if(!Number.isFinite(seed))throw new Error('Spectrum seed must be finite');
  validateSpectrum(settings);this.settings={...settings};const {size,domainMeters,minWavelength,maxWavelength}=settings;
  const target=(mips:boolean)=>new THREE.WebGLRenderTarget(size,size,{type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:mips,minFilter:mips?THREE.LinearMipmapLinearFilter:THREE.NearestFilter,magFilter:mips?THREE.LinearFilter:THREE.NearestFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping});
  this.ping=[target(false),target(false)];this.output=target(true);
  const base={depthTest:false,depthWrite:false,toneMapped:false,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}'};
  this.evolve=new THREE.ShaderMaterial({...base,uniforms:{seconds:{value:0},wind:{value:3.6},fetch:{value:6000},energy:{value:.65},testMode:{value:0}},fragmentShader:`
   uniform float seconds,wind,fetch,energy;uniform int testMode;
   ${settings.band ? `
   uint mixBits(uint v){v^=v>>16;v*=0x7feb352du;v^=v>>15;v*=0x846ca68bu;v^=v>>16;return v;}
   float hash(vec2 p){uvec2 v=floatBitsToUint(p);uint h=mixBits(v.x^mixBits(v.y)^${Math.abs(Math.trunc(seed))}u);return (float(h>>8)+.5)/16777216.;}
   ` : `float hash(vec2 p){p+=vec2(${(seed*17.13).toFixed(8)},${(seed*31.71).toFixed(8)});return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}`}
   vec2 cmul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
   vec2 h0(vec2 q){
    vec2 k=q*6.283185307/${domainMeters.toFixed(8)};float km=length(k);
    if(km<.00001||wind<.01)return vec2(0.);
    float wavelength=6.283185307/km;
    float window=${spectralWindowGLSL(settings)};
    float u=max(.2,wind),f=max(50.,fetch),omega=sqrt(9.81*km),peak=22.*pow(96.2361/(u*f),1./3.);
    float alpha=.076*pow(u*u/(f*9.81),.22),sigma=omega<=peak?.07:.09;
    float delta=(omega-peak)/(sigma*peak);float r=exp(-.5*delta*delta);
    float density=alpha*96.2361/pow(omega,5.)*exp(-1.25*pow(peak/omega,4.))*pow(3.3,r);
    // cos² spreading normalized over angle, including a small upwind component.
    float alignment=k.x/km;
    float direction=2./3.141592654*alignment*alignment*(k.x>=0.?.96:.04);
    float dk=6.283185307/${domainMeters.toFixed(8)};
    float power=density*direction*(.5*omega/(km*km))*dk*dk*window*energy*energy;
    float radius=sqrt(-2.*log(max(.000001,hash(q+vec2(231.7,57.3)))));
    float angle=6.283185307*hash(q+vec2(71.2,349.1));
    // Gaussian pair has E[|z|²]=2; conjugate evolution contributes two spectra.
    return vec2(cos(angle),sin(angle))*radius*sqrt(max(0.,power)*.25);
   }
   void main(){vec2 q=gl_FragCoord.xy-.5;q-=step(vec2(${size/2}.),q)*${size}.;
    if(testMode==1){float v=(abs(q.x)==1.&&q.y==0.)?.5:0.;gl_FragColor=vec4(v,0.,0.,${settings.band?`q.x*6.283185307/${domainMeters.toFixed(8)}*v`:'0.'});return;}
    if(q.x==-${size/2}.||q.y==-${size/2}.){gl_FragColor=vec4(0.);return;}
    float omega=sqrt(9.81*length(q)*6.283185307/${domainMeters.toFixed(8)});
    vec2 phase=vec2(cos(omega*seconds),-sin(omega*seconds)),b=h0(-q);b.y=-b.y;
    vec2 h=cmul(h0(q),phase)+cmul(b,vec2(phase.x,-phase.y));
    ${settings.band ? `vec2 k=q*6.283185307/${domainMeters.toFixed(8)};
    // Pack complex Dx + i*Dz alongside height; one IFFT recovers both slopes.
    gl_FragColor=vec4(h,-k.x*h.y-k.y*h.x,k.x*h.x-k.y*h.y);` : 'gl_FragColor=vec4(h,0,0);'}
   }`});
  this.butterfly=new THREE.ShaderMaterial({...base,uniforms:{source:{value:this.ping[0].texture},span:{value:2},axis:{value:0}},fragmentShader:`
   uniform sampler2D source;uniform int span,axis;
   int reverseBits(int x){int r=0;for(int i=0;i<${Math.log2(size)};i++){r=r*2+x%2;x/=2;}return r;}
   void main(){ivec2 p=ivec2(gl_FragCoord.xy);int index=axis==0?p.x:p.y;
    int halfSpan=span/2,local=index%span,j=local%halfSpan,ia=index-local+j,ib=ia+halfSpan;
    if(span==2){ia=reverseBits(ia);ib=reverseBits(ib);}
    ivec2 pa=axis==0?ivec2(ia,p.y):ivec2(p.x,ia),pb=axis==0?ivec2(ib,p.y):ivec2(p.x,ib);
    vec2 a=texelFetch(source,pa,0).xy,b=texelFetch(source,pb,0).xy;
    float angle=6.283185307*float(j)/float(span);vec2 w=vec2(cos(angle),sin(angle));
    vec2 h=a+(local<halfSpan?1.:-1.)*vec2(b.x*w.x-b.y*w.y,b.x*w.y+b.y*w.x);
    ${settings.band?`vec2 da=texelFetch(source,pa,0).zw,db=texelFetch(source,pb,0).zw;
    vec2 dh=da+(local<halfSpan?1.:-1.)*vec2(db.x*w.x-db.y*w.y,db.x*w.y+db.y*w.x);
    gl_FragColor=vec4(h,dh);`:'gl_FragColor=vec4(h,0,0);'}
   }`});
  this.moments=new THREE.ShaderMaterial({...base,uniforms:{source:{value:this.ping[0].texture}},fragmentShader:`
   uniform sampler2D source;
   float heightAt(ivec2 p){return texelFetch(source,(p+${size})%${size},0).r;}
   void main(){ivec2 p=ivec2(gl_FragCoord.xy);
    vec2 slope=${settings.band?'texelFetch(source,p,0).zw':`vec2(heightAt(p+ivec2(1,0))-heightAt(p-ivec2(1,0)),heightAt(p+ivec2(0,1))-heightAt(p-ivec2(0,1)))*${(size/(2*domainMeters)).toFixed(8)}`};
    gl_FragColor=vec4(slope,dot(slope,slope),heightAt(p));
   }`});
  this.quad=new THREE.Mesh(this.geometry,this.evolve);this.quad.frustumCulled=false;this.scene.add(this.quad);
 }
 update(renderer:THREE.WebGLRenderer,seconds:number,wind:number,fetch:number,energy:number,testMode=false):boolean{
  if(this.disposed)return false;
  // 30 Hz spectral updates; shading still renders every frame. No hidden work in Standard.
  if(!testMode&&this.lastTime!==null&&seconds>=this.lastTime&&seconds-this.lastTime<1/(this.settings.band?60:30))return false;
  const old=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
  const draw=(m:THREE.ShaderMaterial,t:THREE.WebGLRenderTarget)=>{this.quad.material=m;renderer.setRenderTarget(t);renderer.render(this.scene,this.camera);};
  try{
   Object.assign(this.evolve.uniforms.seconds,{value:seconds});this.evolve.uniforms.wind.value=wind;this.evolve.uniforms.fetch.value=fetch;this.evolve.uniforms.energy.value=energy;this.evolve.uniforms.testMode.value=testMode?1:0;
   draw(this.evolve,this.ping[0]);let index=0;
   for(let axis=0;axis<2;axis++)for(let span=2;span<=this.settings.size;span*=2){
    this.butterfly.uniforms.source.value=this.ping[index].texture;this.butterfly.uniforms.axis.value=axis;this.butterfly.uniforms.span.value=span;
    index=1-index;draw(this.butterfly,this.ping[index]);
   }
   this.moments.uniforms.source.value=this.ping[index].texture;draw(this.moments,this.output);this.lastTime=seconds;return true;
  }finally{renderer.setRenderTarget(old,face,mip);}
 }
 dispose():void{if(this.disposed)return;this.disposed=true;this.ping.forEach(t=>t.dispose());this.output.dispose();this.evolve.dispose();this.butterfly.dispose();this.moments.dispose();this.geometry.dispose();}
}
