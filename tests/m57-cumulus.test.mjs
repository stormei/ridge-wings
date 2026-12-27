import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

function profile(extra=''){
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli${extra}'};
  const {cloudMarchSources,cloudFieldWGSL}=await import('./src/rendering/babylon/clouds-wgsl.js');
  const tiers=[0,1,2,3].map(t=>cloudMarchSources(t));
  console.log(JSON.stringify({tiers,guide:cloudFieldWGSL,vanilla:cloudMarchSources(0,{vanilla:true})}));
 `],{maxBuffer:2000000}));
}

test('broken cumulus retains the guide, ray budgets and independent Vanilla comparison',()=>{
 const previous=profile('&scenery57=0'),now=profile();
 assert.equal(now.guide,previous.guide);
 assert.deepEqual(now.vanilla,previous.vanilla);
 assert.deepEqual(now,profile('&sceneryreview=explorer'));
 const work=s=>s.match(/\b(?:texture\w+|shapeAt|sunlight|media|for)\s*\(/g);
 for(const [i,t] of now.tiers.entries()){
  assert.match(t.mediaWGSL,/let recess=/);
  assert.doesNotMatch(previous.tiers[i].mediaWGSL,/let recess=/);
  for(const pass of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.ok(t[pass].includes(t.mediaWGSL));
   assert.deepEqual(work(t[pass]),work(previous.tiers[i][pass]));
  }
 }
});

test('seeded thermal roofs vary in area and asymmetry while the feed and footprint stay fixed',async()=>{
 const {createThermalCloudField}=await import('../src/rendering/clouds/thermal-cloud-field.js');
 const size=41;
 function draw(cloudLobe,variedBanks,x=0){
  const field=createThermalCloudField({size,span:4100,thermalCrowns:true,variedBanks});
  const guide=new Uint8Array(size*size*4);
  field.update([{x,z:0,cloud:.75,cloudSupply:.6,cloudRadius:1200,base:1400,cloudTop:2200,cloudLobe}],{x:0,z:0},1450,guide);
  field.dispose();
  return {roof:guide.filter((v,i)=>i%4===2),rest:guide.filter((v,i)=>i%4!==2)};
 }
 const areas=new Set();
 for(const seed of [.01,.12,.35,.48,.66,.89]){
  const a=draw(seed,true);
  assert.deepEqual(a.rest,draw(seed,false).rest);
  assert.equal(Math.max(...a.roof),100);
  assert.notDeepEqual(a.roof,a.roof.slice().reverse());
  assert.deepEqual(draw(seed,true,200).roof.slice(2),a.roof.slice(0,-2));
  areas.add(a.roof.filter(h=>h>50).length);
 }
 assert.ok(areas.size>=4);
});
