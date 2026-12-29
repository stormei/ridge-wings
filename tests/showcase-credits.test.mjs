import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CREDIT_GROUPS,creditFrame,creditFlightPose,creditCloudPose,creditEnding,bjorliCreditRoute} from '../src/showcase/showcase-credits.js';
test('production credits include the game and studio websites',()=>{
 const production=CREDIT_GROUPS.find(([title])=>title==='Created by').join('\n');
 assert.ok(production.includes('ridgewings.com'));
 assert.ok(production.includes('stormdata.no'));
});
test('Bjorli credits fly east toward Lesja with fixed terrain clearance',()=>{
 const route=bjorliCreditRoute(()=>1400,{lat:62.30,lon:8.10});
 const a=creditFlightPose(route,0),b=creditFlightPose(route,120);
 assert.ok(b.position.x>a.position.x);assert.ok(b.position.z>a.position.z);
 assert.equal(a.position.y,b.position.y);assert.ok(route.altitude>=1850);
});
test('cloud flight stays straight and gently climbs beneath cloud base',()=>{
 const route={x:0,z:0,heading:2.15,altitude:2700};
 const a=creditCloudPose(route,0),b=creditCloudPose(route,120);
 assert.equal(a.heading,b.heading);assert.ok(b.position.y>a.position.y);assert.ok(b.position.y<3120);
 assert.ok(b.camera.y>b.position.y);
});
test('Your turn appears five seconds after title, with thirty seconds to respond',()=>{
 assert.equal(creditEnding(118,120).buttonVisible,false);
 assert.equal(creditEnding(119,120).buttonVisible,true);
 assert.equal(creditEnding(120,120,28.99).restart,false);
 assert.equal(creditEnding(120,120,29).restart,true);
});
test('credits give six groups readable holds, a quiet ending and final title',()=>{
 const duration=119.712,slot=(duration-18)/6;
 assert.equal(creditFrame(0,duration).opacity,0);
 for(let i=0;i<CREDIT_GROUPS.length;i++){
  const cue=creditFrame(4+(i+.5)*slot,duration);
  assert.equal(cue.index,i);assert.equal(cue.opacity,1);
 }
 assert.equal(creditFrame(duration-10,duration).index,-1);
 assert.equal(creditFrame(duration-10,duration).finalOpacity,0);
 assert.equal(creditFrame(duration,duration).finalOpacity,1);
});
test('credits chase is continuous and stays in the ridge corridor',()=>{
 const route={x:-4600,z:-4200,heading:2.15,altitude:2500};
 const a=creditFlightPose(route,30),b=creditFlightPose(route,30.016);
 assert.ok(Vector3.Distance(a.camera,b.camera)<.25);
 assert.ok(Vector3.Distance(a.position,a.camera)>45);
 assert.ok(a.camera.y>a.position.y);
 assert.ok(Vector3.Distance(creditFlightPose(route,120).position,creditFlightPose(route,0).position)<1500);
});
