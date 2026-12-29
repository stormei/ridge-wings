import test from 'node:test';
import {createHash} from 'node:crypto';
import {FromHalfFloat} from '@babylonjs/core/Misc/halfFloat.js';
import assert from 'node:assert/strict';
import {inversePhotoAgx,forwardPhotoAgx,srgbToLinear,linearToSrgb,createPhotographicTerrain} from '../src/scenery/terrain/photographic-terrain.js';
test('photo display compensation preserves neutral, field, forest and rock colours through AgX',()=>{
 for(const srgb of [[.1,.1,.1],[.5,.5,.5],[.8,.8,.8],[.24,.29,.19],[.4,.46,.31],[.48,.43,.35],[.72,.69,.61]]){
  const recovered=forwardPhotoAgx(inversePhotoAgx(srgb.map(srgbToLinear))).map(linearToSrgb);
  recovered.forEach((v,i)=>assert.ok(Math.abs(v-srgb[i])<.002,`${srgb}: channel ${i} became ${v}`));
 }
});
test('photographic lighting keeps full daylight and dims for dusk/night',()=>{
 const photo=createPhotographicTerrain();photo.sync(1.08,.6);assert.equal(photo.uniforms.photoDaylight.value,1);assert.equal(photo.uniforms.photoExposure.value,1.08);
 photo.sync(1,-.1);assert.equal(photo.uniforms.photoDaylight.value,.008);
 photo.sync(1,.04);assert.ok(photo.uniforms.photoDaylight.value>.008&&photo.uniforms.photoDaylight.value<1);const data=photo.uniforms.photoInverseDisplay.value.image.data;
 // M95 linear RGBA16F lattice, including those close to half-float boundaries.
 assert.equal(createHash('sha256').update(data).digest('hex'),'86587e99409d292d8e3dbc5b224ba504ed3969cfea1716676944661989b3a35a');
 for(const colour of [[.24,.29,.19],[.48,.43,.35],[.72,.69,.61],[.2,.2,.2]]){
  const pos=colour.map(v=>v*64),base=pos.map(Math.floor),frac=pos.map((v,i)=>v-base[i]),hdr=[0,0,0];
  for(let b=0;b<2;b++)for(let g=0;g<2;g++)for(let r=0;r<2;r++){
   const weight=(r?frac[0]:1-frac[0])*(g?frac[1]:1-frac[1])*(b?frac[2]:1-frac[2]);
   const offset=4*((base[2]+b)*65*65+(base[1]+g)*65+base[0]+r);
   for(let c=0;c<3;c++)hdr[c]+=FromHalfFloat(data[offset+c])*weight;
  }
  const recovered=forwardPhotoAgx(hdr).map(linearToSrgb);recovered.forEach((v,i)=>assert.ok(Math.abs(v-colour[i])<.006,`Lookup changed ${colour} to ${recovered}`));
 }
 photo.dispose();
});
