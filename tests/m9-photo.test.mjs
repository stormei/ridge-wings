import test from 'node:test';
import assert from 'node:assert/strict';
import {m9PhotoWGSL as shader} from '../src/rendering/babylon/m9-photo.js';

test('M9 photographic support follows ground metres across zooms without undersampling at altitude',()=>{
 const [,minimum,scale,metres]=shader.match(/fineRadius=max\(([.\d]+),max\(([.\d]+)\*texelSpan,([.\d]+)\*pixelsPerM\)\)/);
 const [,factor,extent]=shader.match(/coarseRadius=max\(([.\d]+)\*fineRadius,([.\d]+)\*pixelsPerM\)/);
 // The same point with different source resolution. A support that
 // collapses below two native texels cannot give a reliable residual.
 const radii=(pitch,view)=>{
  const fine=Math.max(minimum*pitch,scale*view,+metres);
  return [fine,Math.max(factor*fine,+extent)];
 };
 for(const view of [.05,.35,1.2,2.5,8,18]){
  const full=radii(.25,view);
  assert.deepEqual(full,radii(.5,view));
  assert.ok(full[0]>=2*view && full[1]>=3*full[0]);
  assert.ok(radii(4,view)[0]>=8);
 }
 assert.match(shader,/1\.-smoothstep\(10\.,28\.,footprint\)/);
 assert.match(shader,/1\.-smoothstep\(9000\.,17000\.,range9\)/);
});

test('M9 uses two explicit levels of the existing photo without changing terrain normals or sun visibility',()=>{
 assert.equal(shader.match(/textureSample/g)?.length,2);
 assert.equal(shader.match(/textureSampleLevel\(albedoSampler,albedoSamplerSampler,photo,log2\(/g)?.length,2);
 assert.doesNotMatch(shader,/normalW|cloudSolar|crownRelief|textureSample\(|var .*:texture/);
 assert.ok(shader.lastIndexOf('dpdy(')<shader.indexOf('if(weight9'));
 assert.match(shader,/GAMMAALBEDO/);
 assert.match(shader,/let residual=\(centre-average\)/);
 assert.match(shader,/let middle=\(average-regional\)/);
 assert.match(shader,/surfaceAlbedo\*=1\.\+reflectance9\*return9/);
});

test('M9 gates photo replacement, aerial masks, water, forest, highlights and large edges',()=>{
 assert.match(shader,/weight9=photoWeight\*uniforms.runwaySize.w/);
 assert.match(shader,/uniforms.airfieldPhoto<\.5/);
 assert.match(shader,/min\(fine9.a,albedoTexture.a\)\)\*fineEdge/);
 assert.match(shader,/broadTrust=broadEdge\*smoothstep\(\.94,1\.,broad9.a\)/);
 assert.match(shader,/max\(fragmentInputs.landPlants.x,max\(map9.x,map9.w\)\)/);
 assert.match(shader,/valid9\*\(1\.-masked9\)\*\(1\.-blue9\)/);
 assert.match(shader,/smoothstep\(\.018,\.075,centre\)\*\(1\.-smoothstep\(\.36,\.76,centre\)\)/);
 assert.match(shader,/fineTrust=1\.-smoothstep\(\.37,\.98,abs\(residual\)\)/);
 assert.match(shader,/clamp\(detail9,-\.32,\.44\)/);
});

test('ordinary, scanner and surveyed ground variants apply M9 once after the tile blend and clearing repair',async t=>{
 const {tile}=await import('./fixtures/enlb-ground.mjs');
 const {clearingLightWGSL}=await import('../src/scenery/terrain/terrain-photo-reconstruction.js');
 for(const [variant,extra] of [
  ['Blend',{groundTextures:null}],
  ['ScansBlend',{groundTextures:null,groundScans:{}}],
  ['GroundBlend',{}]
 ]){
  const {fragment}=tile(t,variant,null,{...extra,terrainBlend:{}});
  const source=fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
  const index=source.indexOf(shader);
  assert.equal(source.split(shader).length,2,variant);
  assert.ok(source.indexOf('photoWeight=weight;')>=0);
  assert.ok(source.indexOf(clearingLightWGSL)>source.indexOf('photoWeight=weight;'));
  assert.ok(index>source.indexOf(clearingLightWGSL));
  assert.ok(index<source.indexOf('var terrainPhotoRGB=surfaceAlbedo'));
 }
});
