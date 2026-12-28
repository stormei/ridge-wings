import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightCues} from '../src/flight/flight-cues.js';
import {mixRumble} from '../src/flight/gamepad-feedback.js';
import {wheelSurface} from '../src/flight/wheel-rumble.js';

test('surface follows the strip boundary and defaults to pavement',()=>{
 assert.equal(wheelSurface(true,'dry'),'asphalt');
 assert.equal(wheelSurface(true,undefined),'asphalt');
 assert.equal(wheelSurface(true,'grass'),'grass');
 assert.equal(wheelSurface(false,'concrete'),'grass');
 assert.equal(wheelSurface(true,'gravel'),'gravel');
});
function roll(material,speed=10){
 const cues=createFlightCues(),samples=[];
 for(let i=0;i<360;i++){
  const state=cues.step(1/120,{ground:true,groundMps:speed,wheelSurface:material});
  samples.push(mixRumble(state,1,{},true));
 }
 return samples;
}
test('concrete joints repeat every five metres and sharpen with speed',()=>{
 for(const speed of [5,10,20]){
  const samples=roll('concrete',speed);
  const hits=samples.filter(({strong},i)=>i&&strong>samples[i-1].strong+.25);
  assert.ok(Math.abs(hits.length-3*speed/5)<=1);
 }
});
test('asphalt hum, gravel chatter and heavy grass stay distinct',()=>{
 const avg=(samples,k)=>samples.reduce((n,s)=>n+s[k],0)/samples.length;
 const asphalt=roll('asphalt'),gravel=roll('gravel'),grass=roll('grass');
 assert.ok(avg(gravel,'weak')>2*avg(asphalt,'weak'));
 assert.ok(avg(grass,'strong')>2*avg(asphalt,'strong'));
 assert.ok(avg(grass,'strong')>avg(gravel,'strong'));
 assert.ok(avg(roll('grass',1),'strong')<avg(grass,'strong')/4);
 assert.deepEqual(roll('gravel'),gravel);
});
test('rolling stops when parked, airborne, reset or ground feedback muted',()=>{
 const c=createFlightCues();
 const input={ground:true,wheelSurface:'grass',groundMps:18};
 const silent={strong:0,weak:0,leftTrigger:0,rightTrigger:0};
 for(const mode of [true,false]){
  const moving=c.step(1/120,input);
  assert.ok(mixRumble(moving,1,{},mode).strong>0);
  assert.deepEqual(mixRumble(moving,0,{},mode),silent);
  assert.deepEqual(mixRumble(c.step(1/120,{...input,groundMps:0}),1,{},mode),silent);
  assert.deepEqual(mixRumble(c.step(1/120,{...input,ground:false}),1,{},mode),silent);
  c.reset();assert.equal(c.state.wheelStrong,0);
 }
});
