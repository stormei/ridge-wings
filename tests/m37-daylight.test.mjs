import assert from 'node:assert/strict';
import test from 'node:test';
import {norwegianDaylightFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {slopeContrast} from '../src/rendering/babylon/daylight-balance.js';
import {aerialShader} from '../src/rendering/babylon/aerial-perspective.js';
import {atmosphereSource} from '../src/rendering/babylon/atmosphere-wgsl.js';
import {cloudDaylight} from '../src/rendering/clouds/sky-colour.js';

test('M37 follows both Bjorli cameras and preserves the earlier lighting controls',()=>{
 for(const mode of ['','&sceneryreview=explorer']){
  const base='?location=bjorli'+mode;
  assert.ok(norwegianDaylightFor(base));
  for(const opt of ['scenery37=0','scenery36=0','vegetationeditor=1','watereditor=1']){
   assert.ok(!norwegianDaylightFor(base+'&'+opt));
  }
 }
 assert.ok(!norwegianDaylightFor('?location=molde&scenery37=1'));
});

test('M37 slope contrast falls with haze, low sun and extensive cloud',()=>{
 const broken=cloudDaylight(.38,0,.18,1450).direct;
 const deck=cloudDaylight(1,.8,.18,1450).direct;
 assert.equal(slopeContrast(broken,.8,20),broken);
 assert.equal(slopeContrast(broken,.05,120),broken);
 assert.equal(slopeContrast(0,.8,120),0);
 const high=slopeContrast(broken,.8,95);
 assert.ok(high>slopeContrast(broken,.3,95));
 assert.ok(high>slopeContrast(broken,.8,65));
 assert.ok(high/broken>slopeContrast(deck,.8,95)/deck);
 assert.ok(slopeContrast(1,1,150)<=1.35);
});

test('M37 preserves optical depth, the solar disc, texture budgets and non-regional shaders',()=>{
 const samples=s=>s.match(/\btexture\w+\(/g);
 for(const cinematic of [true,false]){
  const air=flag=>aerialShader(cinematic,true,true,flag);
  assert.equal(air(true).split('let ridge=')[0],air(false).split('let ridge=')[0]);
  assert.match(air(true),/let clarity=/);
  assert.deepEqual(samples(air(true)),samples(air(false)));
  for(const [layered,regional] of [[true,false],[false,true]]){
   assert.equal(aerialShader(cinematic,layered,regional,true),aerialShader(cinematic,layered,regional,false));
  }
 }
 const sky=flag=>atmosphereSource(true,true,flag);
 assert.notEqual(sky(true),sky(false));
 assert.equal(sky(true).split('let sky=')[1],sky(false).split('let sky=')[1]);
 assert.deepEqual(samples(sky(true)),samples(sky(false)));
 assert.equal(atmosphereSource(true,false,true),atmosphereSource(true,false,false));
 assert.equal(atmosphereSource(false,true,true),atmosphereSource(false,true,false));
});
