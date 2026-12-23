import test from 'node:test';
import assert from 'node:assert/strict';
import {regionalScatteringFor} from '../src/rendering/babylon/atmosphere-profile.js';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';
import {aerialShader} from '../src/rendering/babylon/aerial-perspective.js';

test('M38 scattering follows the Bjorli daylight path and has an independent comparison switch',()=>{
 for(const mode of ['','&sceneryreview=explorer']){
  const site='?location=bjorli'+mode;
  assert.ok(regionalScatteringFor(site+'&sunOptics=0'));
  for(const opt of ['scenery38=0','scenery37=0','scenery36=0','watereditor=1','vegetationeditor=1']){
   assert.ok(!regionalScatteringFor(site+'&'+opt));
  }
 }
 assert.ok(!regionalScatteringFor('?location=molde&scenery38=1'));
});

test('cloud volume, atlas inputs and sampling sites remain shared across optical variants',()=>{
 for(let tier=0;tier<=3;tier++){
  const variant=(scatter,regional=true)=>cloudMarchSources(tier,{regional,scatter});
  const a=variant(false),b=variant(true);
  assert.deepEqual(variant(true,false),variant(false,false));
  assert.equal(b.mediaWGSL,a.mediaWGSL);
  for(const key of ['cloudMarchWGSL','reflectedMarchWGSL']){
   const reads=s=>s.match(/\b(textureSampleLevel|textureLoad|sampleBSM|media|shapeAt)\(/g);
   assert.deepEqual(reads(b[key]),reads(a[key]));
   const budget=s=>s.split('\n').filter(line=>/let (budget|limit|threshold|stop|skip)=/.test(line));
   assert.deepEqual(budget(b[key]),budget(a[key]));
   assert.match(b[key],/let bounce=/);
   assert.match(b[key],/dist=boundary;[\s\S]*sampleBSM\(p,dist,/);
  }
  assert.doesNotMatch(b.reflectedMarchWGSL,/let cone=/);
  assert.match(b.cloudMarchWGSL,/select\(18\.,48\.,opacity>0\.\)/);
  assert.doesNotMatch(b.cloudMarchWGSL,/k<500/);
  assert.match(b.cloudMarchWGSL,/meanDepth,velocity,lengthM/);
 }
});

test('ridge airlight preserves extinction and fallback shaders, with no new texture reads',()=>{
 for(const cinematic of [false,true]){
  const air=(depth,layered=true,regional=true,calibrated=true)=>aerialShader(cinematic,layered,regional,calibrated,depth);
  for(const flags of [[false,true,true],[true,false,true],[true,true,false]]){
   assert.equal(air(true,...flags),air(false,...flags));
  }
  assert.equal(air(true).split('let ridge=')[0],air(false).split('let ridge=')[0]);
  assert.match(air(true),/layers=nearAir\*smoothstep\(1800\.,9500\.,d\)/);
  assert.doesNotMatch(air(true),/texture|sampler/);
 }
});
