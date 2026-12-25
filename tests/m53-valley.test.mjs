import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

// Each profile is compiled at module load, as in a fresh browser tab.
function profile(extra){
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  import {createHash} from 'node:crypto';
  globalThis.location={search:'?location=bjorli${extra}'};
  const load=name=>import('./src/rendering/babylon/'+name+'.js');
  const {valleyDaylight}=await load('soaring-daylight');
  const {cloudFieldWGSL,cloudMarchSources}=await load('clouds-wgsl');
  const {groundWGSL}=await load('bjorli-ground');
  const {cliffGeology}=await load('cliff-geology');
  const {spectralLakeWGSL}=await load('lake-optics');
  const {aerialShader}=await load('aerial-perspective');
  const tiers=[0,1,2,3].map(t=>cloudMarchSources(t));
  const shaders=[groundWGSL,cliffGeology,spectralLakeWGSL,aerialShader(true),...tiers.flatMap(t=>[t.cloudMarchWGSL,t.reflectedMarchWGSL])];
  console.log(JSON.stringify({
   valleyDaylight,
   scrub:groundWGSL.includes('scrubGradient*scrubCover'),
   ground: createHash('sha256').update(groundWGSL).digest('hex'),
   density:createHash('sha256').update(JSON.stringify([cloudFieldWGSL,...tiers.map(t=>t.mediaWGSL)])).digest('hex'),
   samples:shaders.map(s=>s.match(/texture(?:Sample|Load)\\w*/g)??[]),
   features:['facetLight','reflectedLight','valleyVeil','1.56,1.42,1.23'].map(k=>shaders.some(s=>s.includes(k)))
  }));
 `]));
}
test('valley light changes radiance while preserving parcel density and texture reads',()=>{
 const current=profile('&scenery53=1'),previous=profile('&scenery53=0');
 assert.deepEqual(profile(''),previous);
 assert.equal(current.valleyDaylight,true);
 assert.deepEqual(current.features,[true,true,true,true]);
 assert.deepEqual(previous.features,[false,false,false,false]);
 assert.equal(current.density,previous.density);
 assert.deepEqual(current.samples,previous.samples);
});
test('older profiles keep their own lighting',()=>{
 for(const key of ['scenery52','summerSky','scenery45']){
  assert.equal(profile('&scenery53=1&'+key+'=0').valleyDaylight,false);
 }
});

test('shelf relief is confined to the valley preview and uses existing ground maps',()=>{
 for(const tier of ['standard','cinematic']){
  const base='&atmosphere='+tier;
  const next=profile(base+'&scenery53=1');
  const old=profile(base+'&scenery53=1&ledgeVegetation=0');
  assert.equal(profile(base).scrub,false);
  assert.equal(old.scrub,false);
  assert.equal(next.scrub,true);
  assert.notEqual(next.ground,old.ground);
  assert.deepEqual(next.samples,old.samples);
 }
});
