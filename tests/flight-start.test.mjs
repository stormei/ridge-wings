import {test} from 'node:test';
import assert from 'node:assert/strict';
import {flightStartConfig,flightStartPreview,normalizeDropoff} from '../src/flight/flight-start.js';
import {normalizeConditions,saveConditionProfile,loadConditionProfiles} from '../src/atmosphere/soaring-condition-data.js';
import {makeHomeCourse} from '../src/ui/landing/home-challenge.js';
test('normal airborne marker uses runtime heading and altitude',()=>{
 for(const id of ['schanis','bjorli','molde','oppdal']){
  const p=flightStartPreview(id,'free','ls8'),config=flightStartConfig(id);
  assert.equal(p.x,0);assert.equal(p.z,0);assert.ok(Math.abs(p.y-914.4)<1e-9);assert.equal(p.headingDeg,config.headingDeg);
 }
});
test('challenge marker uses the actual challenge start, powered aircraft stays over airfield',()=>{
 const height=(x,z)=>x*.02+z*.01,heading=flightStartConfig('schanis').headingDeg;
 const p=flightStartPreview('schanis','home','ls8',height),actual=makeHomeCourse(heading*Math.PI/180,height).start;
 assert.equal(p.x,actual.x);assert.equal(p.z,actual.z);assert.equal(p.y,actual.y);
 assert.equal(flightStartPreview('schanis','home','pa18',height).x,0);
});
test('wide-map drop-off is preserved, terrain-relative and ignored by fixed challenge',()=>{
 assert.equal(normalizeDropoff({x:NaN,z:0}),null);
 assert.deepEqual(normalizeDropoff({x:20000,z:-20000}),{x:20000,z:-20000});
 const p=flightStartPreview('schanis','free','ls8',()=>1800,{x:31234,z:-14321});
 assert.equal(p.x,31234);assert.equal(p.z,-14321);assert.ok(Math.abs(p.y-2714.4)<1e-9);
 assert.deepEqual(flightStartPreview('schanis','home','ls8',()=>0,{x:12,z:34}),flightStartPreview('schanis','home','ls8',()=>0));
});
test('drop-off survives saved profile round trip and defaults to airfield',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 saveConditionProfile(storage,'schanis','Ridge',{dropoff:{x:-30200,z:25000}});
 assert.deepEqual(loadConditionProfiles(storage,'schanis')[0].weather.dropoff,{x:-30200,z:25000});
 assert.equal(normalizeConditions({}).dropoff,null);
 assert.deepEqual(loadConditionProfiles(storage,'bjorli'),[]);
});
test('drop-off altitude enforces 500 ft minimum above terrain at the selected point',()=>{
 for(const dropoff of [null,{x:1000,z:2000}]){
  const p=flightStartPreview('schanis','free','ls8',()=>1700,dropoff,100);
  assert.equal(p.aglFt,500);assert.ok(Math.abs(p.y-(1700+152.4))<1e-9);
 }
 assert.equal(normalizeConditions({'dropoff-height-ft':100})['dropoff-height-ft'],'500');
 assert.equal(normalizeConditions({})['dropoff-height-ft'],'1000');
});
