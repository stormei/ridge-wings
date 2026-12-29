import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location={search:'?location=bjorli&field77=1'};
const {m77For,comparisonUrl,adaptEye,plantWind,createFieldBudget}=await import('../src/scenery/bjorli/m77.js');
const lake=await import('../src/rendering/babylon/lake-optics.js');
const {aerialShader}=await import('../src/rendering/babylon/aerial-perspective.js');
delete globalThis.location;

test('M77 is opt-in and comparisons retain the aircraft, view and weather',()=>{
 for(const query of ['location=bjorli','location=molde&field77=1','location=bjorli&field77=1&field76=0','location=bjorli&field77=1&vegetationeditor=1','location=bjorli&field77=1&watereditor=1'])assert.equal(m77For(query),false);
 const href='http://localhost/?location=bjorli&aircraft=as33me&view=Approach&cloudMode=m66&field76=1&field77=1';
 assert.ok(m77For(new URL(href).search));
 assert.ok(!m77For(new URL(comparisonUrl(href)).search));
 assert.equal(comparisonUrl(comparisonUrl(href)),href);
});

test('wind bends foliage downwind in world coordinates and settles in calm air',()=>{
 const state={x:0,y:0,z:0,w:0};
 for(let i=0;i<90;i++)plantWind(state,30,40,.05);
 assert.ok(Math.abs(state.x-.6)<1e-5&&Math.abs(state.y+.8)<1e-5&&state.w<=1);
 for(let i=0;i<90;i++)plantWind(state,-5,0,.05);
 assert.ok(Math.abs(state.x+.4)<1e-5);
 for(let i=0;i<90;i++)plantWind(state,0,0,.05);
 assert.ok(state.w<.001);
});

test('exposure adapts faster to glare and returns to neutral outside',()=>{
 const glare=adaptEye(1,.1,0,1,1,true),panel=adaptEye(1,.1,-.5,0,1,true);
 assert.ok(glare<1&&panel>1&&1-glare>panel-1);
 assert.equal(adaptEye(glare,0,-.5,0,0,true),glare);
 assert.ok(adaptEye(panel,.1,0,0,0,false)<panel);
 assert.ok(adaptEye(1,30,-1,0,0,true)<1.02);
});

test('adaptive quality ignores transients and recovers in separate stages',()=>{
 const tier=createFieldBudget();
 assert.deepEqual([29,40,26,27,34,32,25,25].map(tier),[0,0,0,1,1,2,2,2]);
 for(let i=0;i<8;i++)assert.equal(tier(60),2);
 assert.equal(tier(60),1);
 for(let i=0;i<9;i++)tier(54);
 assert.equal(tier(40),0);
});

test('all lake variants and layered valley light receive the Bjorli detail',()=>{
 for(const shader of [lake.lakeOpticsWGSL,lake.detailedLakeWGSL,lake.spectralLakeWGSL])assert.match(shader,/bank77/);
 assert.match(aerialShader(true,true,true,true,true),/valley77/);
});
