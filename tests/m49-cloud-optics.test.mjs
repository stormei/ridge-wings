import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

function shaders(search){
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:${JSON.stringify(search)}};
  const {cloudOptics}=await import('./soaring-daylight.js');
  const {cloudMarchSources,cloudFieldWGSL}=await import('./clouds-wgsl.js');
  const {shadowMarchWGSL}=await import('./cloud-shadow.js');
  const {solarAtmosphereWGSL}=await import('./atmosphere-wgsl.js');
  const {temporalShader}=await import('./cloud-temporal.js');
  const {aerialShader}=await import('./aerial-perspective.js');
  const air=aerialShader(false,true);
  const resolve=[0,1,2,3].map(i=>[temporalShader(false,i),temporalShader(true,i)]);
  const variants=[0,1,2,3].map(t=>cloudMarchSources(t));
  console.log(JSON.stringify({air,resolve,solarAtmosphereWGSL,cloudOptics,cloudFieldWGSL,shadowMarchWGSL,variants,
   vanilla:cloudMarchSources(0,{vanilla:true})}));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url),maxBuffer:2000000}));
}

test('M49 changes radiance alone in the Bjorli flight and Explorer pipelines',()=>{
 const before=shaders('?location=bjorli&scenery49=0');
 const after=shaders('?location=bjorli');
 assert.equal(before.cloudOptics,false);
 assert.equal(after.cloudOptics,true);
 assert.deepEqual(shaders('?location=bjorli&sceneryreview=explorer'),after);
 assert.equal(shaders('?location=molde').cloudOptics,false);
 assert.deepEqual(after.vanilla,before.vanilla);
 const operations=s=>s.match(/texture\w+\(\w+|\bfor\s*\(|uniform \w+|\bmedia\(|\bsunlight\(/g);
 assert.notEqual(after.solarAtmosphereWGSL,before.solarAtmosphereWGSL);
 assert.deepEqual(operations(after.solarAtmosphereWGSL),operations(before.solarAtmosphereWGSL));
 assert.equal(after.cloudFieldWGSL,before.cloudFieldWGSL);
 assert.equal(after.shadowMarchWGSL,before.shadowMarchWGSL);
 for(const [tier,current] of after.variants.entries()){
  const previous=before.variants[tier];
  assert.equal(current.mediaWGSL,previous.mediaWGSL);
  for(const pass of ['cloudMarchWGSL','reflectedMarchWGSL']){
   const a=previous[pass],b=current[pass];
   assert.match(b,/let trapped=escape/);
   assert.doesNotMatch(a,/let trapped=escape/);
   // Include solar rays, ray skipping and the opacity/velocity writeout.
   assert.equal(a.slice(0,a.indexOf('let escape=')),b.slice(0,b.indexOf('let escape=')));
   const integration=s=>s.slice(s.indexOf('let through=exp(-sigma'),s.indexOf('let spectral=aerialCloud'));
   assert.ok(integration(a).includes('let opacity='));
   assert.equal(integration(a),integration(b));
   assert.match(b,/let veil=daylight/);
   const output=pass==='cloudMarchWGSL'?'let premul=':'fragmentOutputs.color=';
   assert.ok(a.includes(output));
   assert.equal(a.slice(a.lastIndexOf(output)),b.slice(b.lastIndexOf(output)));
   assert.deepEqual(operations(a),operations(b));
  }
  assert.match(current.cloudMarchWGSL,/let ridge=volume.z/);
 }
});

test('M49 summer grading reuses samples and keeps cloud motion, density and shadows intact',()=>{
 const base=shaders('?location=bjorli&summerSky=0');
 const summer=shaders('?location=bjorli');
 assert.equal(base.cloudOptics,true);
 assert.equal(summer.cloudFieldWGSL,base.cloudFieldWGSL);
 assert.equal(summer.shadowMarchWGSL,base.shadowMarchWGSL);
 const budget=s=>s.match(/texture\w+\(\w+|\bfor\s*\(|uniform \w+|\b(?:exp|pow|log)\(/g);
 for(const key of ['solarAtmosphereWGSL','air']){
  assert.notEqual(summer[key],base[key]);
  assert.deepEqual(budget(summer[key]),budget(base[key]));
 }
 let changed=false;
 for(const [i,[colour,shadow]] of summer.resolve.entries()){
  const [old,oldShadow]=base.resolve[i];
  assert.equal(shadow,oldShadow);
  assert.equal(summer.variants[i].mediaWGSL,base.variants[i].mediaWGSL);
  assert.deepEqual(budget(colour),budget(old));
  if(colour!==old){
   changed=true;
   assert.match(colour,/clamp\(centreA.*low.a,high.a\)/);
   assert.match(colour,/clamp\(sampleSum.rgb.*low.rgb,high.rgb\)/);
  }
 }
 assert.ok(changed);
});
