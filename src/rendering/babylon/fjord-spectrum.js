import '@babylonjs/core/Engines/WebGPU/Extensions/engine.computeShader.js';
import {ComputeShader} from '@babylonjs/core/Compute/computeShader.js';
import {StorageBuffer} from '@babylonjs/core/Buffers/storageBuffer.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {createFjordSpectrum,SPECTRAL_DOMAINS,createShortSpectrumSeed,SHORT_SPECTRUM,spectrumVariance} from '../../scenery/water/wave-spectrum.js';
import {VIDEO_WATER_TUNING} from '../../scenery/water/summer/profile.js';

export function fjordSeeds(options=VIDEO_WATER_TUNING){
 const fields=SPECTRAL_DOMAINS.map((domain,i)=>{
  const data=createFjordSpectrum(128,domain,7139+931*i+65537*Math.round(options.waveSeed??0),options);
  return {size:128,domain,data,...spectrumVariance(data,128,domain)};
 });
 fields.push({size:SHORT_SPECTRUM.size,domain:SHORT_SPECTRUM.domainM,...createShortSpectrumSeed()});
 return fields;
}

// Same unnormalised inverse FFT as the WebGL raster passes. One workgroup
// owns a row or column, so butterflies only need workgroup barriers.
export function fftSource({size,domain},vertical){
 const bits=32-Math.log2(size),short=domain===SHORT_SPECTRUM.domainM;
 return `
 @group(0) @binding(0) var<storage,read> src:array<vec4f>;
 @group(0) @binding(1) var ${vertical?'dst:texture_storage_2d<rgba16float,write>':'<storage,read_write> dst:array<vec4f>'};
 ${vertical?'':'@group(0) @binding(2) var<storage,read> clock:array<f32>;'}
 var<workgroup> line:array<vec4f,${size}>;
 fn mul(a:vec2f,b:vec2f)->vec2f{return vec2f(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
 @compute @workgroup_size(${size/2})
 fn main(@builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) group:vec3u){
  let n=${size}u;
  let row=group.x;
  for(var j=lane;j<n;j+=n/2u){
   let k=reverseBits(j)>>${bits}u;
   ${vertical?'line[j]=src[k*n+row];':`
    let q=vec2i(i32(k),i32(row));
    let wave=vec2f(select(q,q-i32(n),q>=vec2i(i32(n/2u))))*${2*Math.PI/domain};
    let km=length(wave);
    let omega=sqrt(9.81*km${short?'+.000074*km*km*km':''});
    let angle=omega*clock[0];
    let phase=vec2f(cos(angle),sin(angle));
    let seed=src[row*n+k];
    let h=(mul(seed.xy,phase)+mul(seed.zw,phase*vec2f(1.,-1.)))${short?'*sin(omega/120.)/max(.000001,omega/120.)':''};
    line[j]=vec4f(vec2f(-h.y,h.x)*wave.x,vec2f(-h.y,h.x)*wave.y);`}
  }
  workgroupBarrier();
  for(var halfSpan=1u;halfSpan<n;halfSpan*=2u){
   let j=lane%halfSpan;
   let a=lane*2u-j;
   let b=a+halfSpan;
   let angle=3.14159265359*f32(j)/f32(halfSpan);
   let w=vec2f(cos(angle),sin(angle));
   let v=line[a];
   let t=vec4f(mul(line[b].xy,w),mul(line[b].zw,w));
   line[a]=v+t;line[b]=v-t;
   workgroupBarrier();
  }
  for(var j=lane;j<n;j+=n/2u){
   ${vertical?'let slope=line[j].xz;textureStore(dst,vec2u(row,j),vec4f(slope,slope*slope));':'dst[row*n+j]=line[j];'}
  }
 }`;
}

export function createFjordFields(scene,material){
 const engine=scene.getEngine();
 const fields=fjordSeeds().map((seed,i)=>{
  const {size,data}=seed;
  const source=new StorageBuffer(engine,data.byteLength),temp=new StorageBuffer(engine,data.byteLength);
  const clock=new StorageBuffer(engine,4),seconds=new Float32Array(1);
  source.update(data);
  const texture=new RawTexture(null,size,size,Constants.TEXTUREFORMAT_RGBA,scene,true,false,
   Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,Constants.TEXTURETYPE_HALF_FLOAT,Constants.TEXTURE_CREATIONFLAG_STORAGE);
  texture.wrapU=texture.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;
  material.setTexture(['chop','swell','glitter'][i],texture);
  const pass=vertical=>new ComputeShader('Fjord FFT '+i+(vertical?' columns':' rows'),engine,
   {computeSource:fftSource(seed,vertical)},{bindingsMapping:{src:{group:0,binding:0},dst:{group:0,binding:1},
    ...(!vertical?{clock:{group:0,binding:2}}:{})}});
  const rows=pass(false),columns=pass(true);
  engine.flightGpu?.compute(rows);engine.flightGpu?.compute(columns);
  rows.setStorageBuffer('src',source);rows.setStorageBuffer('dst',temp);rows.setStorageBuffer('clock',clock);
  columns.setStorageBuffer('src',temp);columns.setStorageTexture('dst',texture);
  let last=-1;
  return {texture,full:seed.full,filtered:seed.filtered,reseed(options){
   const next=createFjordSpectrum(size,seed.domain,7139+931*i+65537*Math.round(options.waveSeed??0),options);
   source.update(next);this.full=spectrumVariance(next,size,seed.domain).full;last=-1;
  },update(t){
   if(i===2)t=Math.floor(t*30)/30;
   if(last===t)return true;
   seconds[0]=t;clock.update(seconds);
   if(!rows.dispatch(size)||!columns.dispatch(size))return false;
   engine.generateMipmaps(texture.getInternalTexture());
   last=t;return true;
  },dispose(){clock.dispose();temp.dispose();source.dispose();texture.dispose();}};
 });
 let profile=VIDEO_WATER_TUNING;
 return {fields,update(time,options=VIDEO_WATER_TUNING,summer=true){
  if(options.directionSpread!==profile.directionSpread||options.scaleVariation!==profile.scaleVariation||options.waveSeed!==profile.waveSeed){
   fields[0].reseed(options);fields[1].reseed(options);profile={...options};
  }
  const fine=fields[0].update(time),coarse=fields[1].update(time);
  return (!summer||fields[2].update(time))&&fine&&coarse;
 },dispose(){fields.forEach(f=>f.dispose());}};
}
