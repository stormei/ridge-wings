import assert from 'node:assert/strict';
import test from 'node:test';
import observed from '../benchmarks/m28-observed.json' with {type:'json'};
import {fryaDay,fryaWind} from '../src/atmosphere/frya-day.js';
import {normalizeConditions} from '../src/atmosphere/soaring-condition-data.js';
import {atmosphericColumn} from '../src/atmosphere/atmosphere-profile.js';
import {field} from '../scripts/m28-field.mjs';

const speed=8*.514444;
test('Frya reference controls, Bjorli condensation and Fokstua gradient survive planner normalization',()=>{
 const plan=normalizeConditions({...fryaDay,'atmosphere-model':'frya'});
 assert.equal(plan['atmosphere-model'],'frya');
 assert.equal(plan['condition-date'],'2026-05-24');
 const surface=atmosphericColumn('frya',0,1);
 assert.equal(surface.temperature,12.5);
 assert.equal(surface.dewPoint,4.73);
 assert.ok(Math.abs(surface.condensation-Number(plan['cloud-base']))<1e-6);
 assert.ok(Math.abs(atmosphericColumn('frya',395,1).temperature-9.5)<.01);
});

test('noon background matches the three station vectors before slope corrections',()=>{
 for(const [id,lat,lon] of [[1230,62.2667,8.2],[1238,62.1167,9.2833],[1380,61.65,10.1167]]){
  const [,,,from,ms]=observed.stations[id].find(r=>r[0]===12);
  const v=fryaWind((lon-8.245278)*111320*Math.cos(62.235*Math.PI/180),(62.235-lat)*111320,10,speed,293);
  assert.ok(Math.hypot(v.x+ms*Math.sin(from*Math.PI/180),v.z-ms*Math.cos(from*Math.PI/180))<1e-6);
 }
});

test('circling wind fit, independent flights and manual rotation',()=>{
 const v=fryaWind(3000,9000,900,speed,293);
 assert.equal(v.x,observed.fit.east);
 assert.equal(v.z,observed.fit.south);
 const error=Math.hypot(v.x-observed.check.east,v.z-observed.check.south);
 assert.ok(error>.64&&error<.66);
 const opposite=fryaWind(0,0,900,speed/2,113);
 assert.ok(Math.hypot(v.x+2*opposite.x,v.z+2*opposite.z)<1e-8);
});

test('switching from Frya restores the independent fair profile',()=>{
 const p={x:35000,y:1200,z:14000};
 const w=field();
 const first=w.sample(p);
 w.configure({atmosphere:'fair'});
 const fair=w.sample(p);
 assert.notEqual(first.east,fair.east);
 assert.deepEqual(fair,field({atmosphere:'fair'}).sample(p));
});
