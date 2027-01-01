import test from 'node:test';
import assert from 'node:assert/strict';

test('M4 scan pages share the M3 sampler budget and leave arrivals unchanged',async t=>{
 const old=globalThis.location;
 globalThis.location={search:'?location=bjorli&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1&terrainDetail=1'};
 t.after(()=>{if(old===undefined)delete globalThis.location;else globalThis.location=old;});
 const {tile}=await import('./fixtures/enlb-ground.mjs');
 const {scannedField,scannedBank}=await import('../src/rendering/babylon/te4-ground.js');
 const {cliffFunctions}=await import('../src/rendering/babylon/cliff-geology.js');
 const {surfaceTap}=await import('../src/rendering/babylon/te4-surface.js');
 const survey={value:{},state:'ready'};
 const groundDetail={ready:true,value:{getSize:()=>({width:4096,height:2048})}};
 const trial=tile(t,'SubstrateGroundSurveyM3',survey,{groundDetail});
 const arrival=tile(t,'SubstrateArrivalGround',survey,{groundDetail,siteFrame:{}});
 const source=trial.fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.deepEqual(trial.samplers.filter(k=>k!=='field_survey'),arrival.samplers);
 assert.doesNotMatch(arrival.fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS,/enlbSurface|surfaceSlope/);
 assert.match(source,/enlbSurface=all\(textureDimensions\(field_normal,0\)==vec2u\(8192u,4096u\)\)/);
 assert.match(source,/if\(!enlbSurface\)\{\s*bump=/);
 assert.match(cliffFunctions,/if\(all\(textureDimensions\(field_normal,0\)==vec2u\(8192u,4096u\)\)\)/);
 assert.ok(source.includes(scannedField()));
 const field=scannedField(),bank=scannedBank();
 assert.match(field,/enlbRange=smoothstep\(0\.,35\.,500\.-max/);
 assert.match(field,/peatWeight=unbuilt\*useMask.x/);
 assert.match(field,/1\.-useMask.y/);
 assert.match(field,/deciduous=.*humidity/);
 assert.match(field,/smoothstep\(0\.,.45,abs\(mixedLeaf-.5\)\)/);
 assert.match(field,/smoothstep\(315\.,515\.,pos.y\)/);
 assert.match(bank,/wash=damp-turfCap/);
 for(const [shader,materials] of [[field,[0,1,2,4,5,6,7,8,9,10,11,12,13,14]],[bank,[3,4,5,15]]]){
  assert.match(shader,/if\(enlbSurface && scanWeight>/);
  assert.doesNotMatch(shader,/dpdx|dpdy|textureSample\(/);
  for(const index of materials)assert.ok(shader.includes('vec4f('+index+'.,'),'missing page '+index);
  for(const physical of [false,true]){
   const lookup=surfaceTap('scanPage.x','scanPoint','patchX','patchY',physical);
   assert.equal(shader.split(lookup).length-1,2);
  }
  assert.equal(shader.match(/textureSampleGrad/g).length,4);
  assert.equal(shader.match(/if\(filtered>0\.\)/g).length,2);
  assert.match(shader,/transpose\(spin\)/);
  assert.match(shader,/prominence\*prominence/);
  assert.match(shader,/grainRoughness\+=scanWeight/);
  assert.match(shader,/normalW=normalize\(normalW\+/);
 }
});
