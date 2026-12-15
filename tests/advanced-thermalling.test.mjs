import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvancedThermal,compareThermalTurns} from '../src/flight/advanced-thermalling.js';

test('the lesson starts on the shoulder and the core drifts with the wind',()=>{
 const start={x:120,y:950,z:300,headingDeg:67};
 const thermal=createAdvancedThermal(start),first=thermal.coreAt(0,start.y),later=thermal.coreAt(30,start.y);
 assert.ok(Math.hypot(first.x-start.x,first.z-start.z)>100);
 assert.ok(thermal.lift(start,0)>0&&thermal.lift(start,0)<thermal.lift({...first,y:start.y},0));
 assert.ok(Math.abs((later.x-first.x)/30-thermal.windEast)<1e-9);
 assert.ok(Math.abs((later.z-first.z)/30+thermal.windNorth)<1e-9);
});

function track({duration,direction=1,change=40}){
 return Array.from({length:duration*2+1},(_,i)=>{
  const t=i*.5,heading=6.1+direction*t*Math.PI/10;
  const y=1000+.5*Math.min(t,change)+1.5*Math.max(0,t-change);
  const coreX=2*t,coreZ=-3*t,radius=t<=change?100:65;
  return {t,y,psi:Math.atan2(Math.sin(heading),Math.cos(heading)),x:coreX+Math.cos(heading)*radius,
   z:coreZ+Math.sin(heading)*radius,coreX,coreZ,vs:t<=change?.5:1.5,speed:47,bank:direction*37};
 });
}

test('replay compares the last two full turns across north in either direction and discards a partial turn',()=>{
 for(const direction of [-1,1]){
  const [previous,latest]=compareThermalTurns(track({duration:70,direction}));
  assert.ok(Math.abs(previous.start-20)<.001&&Math.abs(latest.end-60)<.001);
  assert.ok(Math.abs(previous.climb-.5)<.001&&Math.abs(latest.climb-1.5)<.001);
  assert.ok(latest.coreOffset<previous.coreOffset);
  assert.equal(Math.round(latest.bank),37);
 }
});

test('replay does not join incomplete turns across a long straight segment or a reversal',()=>{
 const samples=track({duration:60});
 const wrap=value=>Math.atan2(Math.sin(value),Math.cos(value));
 for(const s of samples){
  const t=s.t;
  s.psi=wrap(t<12?t*.3:t<25?3.6:3.6-(t-25)*.3);
 }
 const [only]=compareThermalTurns(samples);
 assert.ok(only.start>=24.5&&only.end>45);
 assert.equal(compareThermalTurns(samples.slice(0,70)).length,0);
 const reversing=track({duration:24});
 for(const s of reversing)s.psi=wrap((s.t<=12?s.t:24-s.t)*.31);
 assert.equal(compareThermalTurns(reversing).length,0);
});
