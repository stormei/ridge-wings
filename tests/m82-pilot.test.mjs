import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoutePilot} from '../scripts/m82-pilot.mjs';

const dt=1/120;
function instruments({heading=0,altitude=3200,speed=61}={}){
 const values={
  'velocities/v-east-fps':Math.sin(heading)*100,
  'velocities/v-north-fps':Math.cos(heading)*100,
  'velocities/vc-kts':speed,'position/h-sl-ft':altitude/.3048,
  'attitude/theta-rad':.059,'attitude/phi-rad':0,
  'velocities/p-rad_sec':0,'velocities/q-rad_sec':0,'velocities/r-rad_sec':0,'aero/beta-rad':0
 };
 return key=>{assert.ok(Object.hasOwn(values,key),key);return values[key];};
}

test('route pilot turns the short way across south and preserves the initial position',()=>{
 const p=Object.freeze({x:0,z:0});
 const pilot=createRoutePilot({x:10,z:50000});
 const c=pilot(p,instruments({heading:-Math.PI+.005}),.05,dt);
 assert.ok(c.aileron<0&&c.aileron>-.02);
 assert.equal(c.airbrake,0);
 assert.equal(c.elevator,.05);
 assert.equal(pilot({x:11,z:50001},instruments({heading:-Math.PI+.005}),.05,dt).aileron,c.aileron);
});

test('route pilot limits spoilers, retracts below path and pitches down when slow',()=>{
 const pilot=createRoutePilot({x:0,z:-3000}),p={x:0,z:0};
 const get=instruments({speed:40});
 const first=pilot(p,get,.05,dt);
 assert.ok(first.elevator>.05);
 assert.equal(first.airbrake,.1*dt);
 let c;
 for(let i=0;i<900;i++)c=pilot(p,get,.05,dt);
 assert.equal(c.airbrake,.65);
 assert.equal(pilot(p,instruments({altitude:950}),.05,dt).airbrake,.65-.1*dt);
});
