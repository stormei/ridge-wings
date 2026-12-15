import test from 'node:test';
import assert from 'node:assert/strict';
import {FJORD_SPECTRUM,ADVANCED_SPECTRA,validateSpectrum,jonswap,fftIndices} from '../src/scenery/water/OceanSpectrum.ts';
import {WaveSimulation} from '../src/scenery/water/WaveSimulation.ts';
import {createFjordSpectrum,SPECTRAL_DOMAINS} from '../src/scenery/water/LabWaveField.js';
test('wave variation changes the spectrum without changing RMS slope strength',()=>{
 const size=32,domain=16,baseline=createFjordSpectrum(size,domain);
 assert.deepEqual(baseline,createFjordSpectrum(size,domain,7139,{directionSpread:0,scaleVariation:0}));
 for(const options of [{directionSpread:1},{scaleVariation:1},{directionSpread:.5,scaleVariation:.7}]){
  const data=createFjordSpectrum(size,domain,7139,options);assert.notDeepEqual(data,baseline);
  assert.deepEqual(data,createFjordSpectrum(size,domain,7139,options));
  let energy=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4,kx=2*Math.PI*(x<size/2?x:x-size)/domain,ky=2*Math.PI*(y<size/2?y:y-size)/domain;
   energy+=2*(kx*kx+ky*ky)*(data[i]**2+data[i+1]**2);
  }
  assert.ok(Math.abs(Math.sqrt(energy)-.085)<1e-7);
 }
 assert.notDeepEqual(baseline,createFjordSpectrum(size,domain,7139+65537));
});
test('restored Lab spectrum is deterministic, conjugate-paired and energy normalized',()=>{
 const size=32;
 for(const domain of SPECTRAL_DOMAINS){
  const data=createFjordSpectrum(size,domain);assert.deepEqual(data,createFjordSpectrum(size,domain));let energy=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4,j=((size-y)%size*size+(size-x)%size)*4;
   assert.equal(data[i+2],data[j]);assert.ok(Math.abs(data[i+3]+data[j+1])<1e-10);
   const kx=2*Math.PI*(x<size/2?x:x-size)/domain,ky=2*Math.PI*(y<size/2?y:y-size)/domain;
   energy+=2*(kx*kx+ky*ky)*(data[i]**2+data[i+1]**2);
  }
  assert.ok(Math.abs(Math.sqrt(energy)-(domain===16?.085:.045))<1e-7);
 }
});
test('spectrum validates resolution and Nyquist bounds',()=>{
 assert.doesNotThrow(()=>validateSpectrum(FJORD_SPECTRUM));
 for(const band of ADVANCED_SPECTRA)assert.doesNotThrow(()=>validateSpectrum(band));
 assert.throws(()=>validateSpectrum({...FJORD_SPECTRUM,size:30}));
 assert.throws(()=>validateSpectrum({...FJORD_SPECTRUM,minWavelength:.1}));
});
test('advanced spectra pack analytic slopes and use integer random phases at 60 Hz',()=>{
 const sim=new WaveSimulation({...ADVANCED_SPECTRA[0],size:32,domainMeters:5},719);
 let draws=0;const shaders=[];
 const renderer={getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget:()=>{},render:scene=>{draws++;shaders.push(scene.children[0].material.fragmentShader);}};
 sim.update(renderer,0,5,6000,.65);
 assert.ok(shaders[0].includes('mixBits'));
 assert.ok(shaders[0].includes('-k.x*h.y-k.y*h.x'));
 assert.ok(shaders.at(-1).includes('texelFetch(source,p,0).zw'));
 assert.equal(draws,12);assert.equal(sim.update(renderer,.01,5,6000,.65),false);
 assert.equal(sim.update(renderer,.02,5,6000,.65),true);assert.equal(draws,24);sim.dispose();
});
test('independent fields use different seeded phases and independent targets',()=>{
 const settings={size:16,domainMeters:16,minWavelength:2,maxWavelength:12};
 const a=new WaveSimulation(settings,0),b=new WaveSimulation(settings,137);
 const sources=[];
 const renderer={getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget:()=>{},render:scene=>sources.push(scene.children[0].material.fragmentShader)};
 a.update(renderer,0,5,6000,.65);const first=sources[0];sources.length=0;
 b.update(renderer,0,5,6000,.65);
 assert.notEqual(first,sources[0]);assert.notEqual(a.output.texture,b.output.texture);
 assert.throws(()=>new WaveSimulation(settings,NaN));
 a.dispose();b.dispose();
});
test('JONSWAP is zero without wind and peaks near fetch-dependent frequency',()=>{
 assert.equal(jonswap(3,0,6000),0);assert.equal(jonswap(0,6,6000),0);
 const peak=22*Math.cbrt(9.81**2/(6*6000));
 assert.ok(jonswap(peak,6,6000)>jonswap(peak*.5,6,6000));
 assert.ok(jonswap(peak,6,6000)>jonswap(peak*2,6,6000));
});
test('FFT schedule agrees with direct inverse DFT',()=>{
 const n=16,input=Array.from({length:n},(_,i)=>[Math.sin(i*1.7),Math.cos(i*3.1)]);let values=input;
 for(let span=2;span<=n;span*=2)values=Array.from({length:n},(_,i)=>{const {a,b,angle,sign}=fftIndices(i,span,n),c=Math.cos(angle),s=Math.sin(angle);return [values[a][0]+sign*(values[b][0]*c-values[b][1]*s),values[a][1]+sign*(values[b][0]*s+values[b][1]*c)];});
 for(let x=0;x<n;x++){const expected=input.reduce((v,[re,im],k)=>{const a=2*Math.PI*k*x/n;return [v[0]+re*Math.cos(a)-im*Math.sin(a),v[1]+re*Math.sin(a)+im*Math.cos(a)];},[0,0]);assert.ok(Math.hypot(values[x][0]-expected[0],values[x][1]-expected[1])<1e-10);}
});
test('GPU update rate, restoration, rewind, failure and disposal',()=>{
 const sim=new WaveSimulation({size:16,domainMeters:16,minWavelength:2,maxWavelength:12});const old={};let target=old,draws=0,fail=false;
 const renderer={getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget:t=>{target=t;},render:()=>{if(fail)throw new Error('GPU test');draws++;}};
 assert.equal(sim.update(renderer,0,5,6000,.65),true);assert.equal(draws,10);assert.equal(target,old);
 assert.equal(sim.update(renderer,.01,5,6000,.65),false);assert.equal(draws,10);
 sim.update(renderer,.04,5,6000,.65);assert.equal(draws,20);
 sim.update(renderer,0,5,6000,.65);assert.equal(draws,30);
 fail=true;assert.throws(()=>sim.update(renderer,1,5,6000,.65));assert.equal(target,old);
 sim.dispose();sim.dispose();assert.equal(sim.update(renderer,2,5,6000,.65),false);
});
