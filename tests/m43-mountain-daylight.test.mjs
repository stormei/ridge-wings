import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mountainDaylightFor} from '../src/rendering/babylon/atmosphere-profile.js';

test('Bjorli lighting is shared by both cameras and respects historical comparisons',()=>{
 for(const mode of ['','&sceneryreview=explorer']){
  const url='?location=bjorli'+mode;
  assert.ok(mountainDaylightFor(url));
  for(const opt of ['scenery43=0','scenery42=0','rockDetail=0','scenery40=0','scenery37=0','watereditor=1','vegetationeditor=1']){
   assert.ok(!mountainDaylightFor(url+'&'+opt));
  }
 }
 assert.ok(!mountainDaylightFor('?location=molde'));
});

// Capture page-load constants in isolated module graphs, as in two tabs.
function sources(flag,structure=0){
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&scenery44=0&scenery43=${flag}&mountainStructure=${structure}'};
  const sky=await import('./atmosphere-wgsl.js');
  const clouds=await import('./clouds-wgsl.js');
  const rock=await import('./rock-surface.js');
  const {cliffGeology}=await import('./cliff-geology.js');
  const {aerialShader}=await import('./aerial-perspective.js');
  console.log(JSON.stringify({
   cliffGeology,air:aerialShader(false,true),
   sky:sky.solarAtmosphereWGSL,plain:sky.atmosphereWGSL,rock:rock.rockSurfaceWGSL,
   tiers:[0,1,2,3].map(t=>clouds.cloudMarchSources(t))
  }));
 `],{cwd:new URL('../src/rendering/babylon/',import.meta.url),maxBuffer:4000000}));
}

test('daylight changes radiance without changing cloud density or texture fetches',()=>{
 const a=sources(0),b=sources(1);
 const reads=s=>s.match(/texture(?:Load|Sample\w*)\([^;]+;/g);
 assert.equal(a.plain,b.plain);
 assert.match(b.sky,/sideSky=clearSky/);
 assert.doesNotMatch(a.sky,/sideSky=/);
 assert.deepEqual(reads(a.sky),reads(b.sky));
 assert.notEqual(a.rock,b.rock);
 assert.deepEqual(reads(a.rock),reads(b.rock));
 for(const [i,t] of b.tiers.entries()){
  assert.equal(t.mediaWGSL,a.tiers[i].mediaWGSL);
  for(const pass of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.match(t[pass],/shoulder=exposed/);
   assert.doesNotMatch(a.tiers[i][pass],/shoulder=exposed/);
   assert.deepEqual(reads(t[pass]),reads(a.tiers[i][pass]));
  }
 }
});

test('mountain structure preserves sampling budgets and monotone cloud heights',()=>{
 const a=sources(1),b=sources(1,1);
 const reads=s=>s.match(/texture(?:Load|Sample\w*)\([^;]+;/g);
 for(const key of ['cliffGeology','air']){
  assert.notEqual(a[key],b[key]);
  assert.deepEqual(reads(a[key]),reads(b[key]));
 }
 assert.equal(a.sky,b.sky);
 for(const [i,t] of b.tiers.entries()){
  assert.notEqual(a.tiers[i].mediaWGSL,t.mediaWGSL);
  for(const key of Object.keys(t))assert.deepEqual(reads(a.tiers[i][key]),reads(t[key]));
  const [,up,down]=t.mediaWGSL.match(/let lift=([.\d]+)\*plumeStrength-([.\d]+)\*\(1.-vigour\)/);
  for(const gain of [+up,-down]){
   let previous=-1;
   for(let n=0;n<=1000;n++){
    const h=n/1000,u=Math.max(0,Math.min(1,(h-.10)/.46));
    const mapped=h-gain*u*u*(3-2*u)*h*(1-h);
    assert.ok(mapped>previous&&mapped<=1);
    if(n===0||n===1000)assert.equal(mapped,h);
    previous=mapped;
   }
  }
 }
});
