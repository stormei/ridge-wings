import test from 'node:test';
import assert from 'node:assert/strict';
import {atmosphericColumn,atmosphericCloudLayer} from '../src/atmosphere/atmosphere-profile.js';

test('strong cumulus uses a higher moist convection ceiling without bypassing heating',()=>{
 const fair=atmosphericColumn('fair',0,1),strong=atmosphericColumn('strong',0,1);
 assert.equal(strong.condensation,1750);
 assert.ok(strong.top>strong.condensation);
 assert.ok(strong.top>fair.top);
 assert.ok(strong.strengthScale>fair.strengthScale);
 assert.equal(atmosphericColumn('strong',0,0).top,0);
 assert.equal(atmosphericColumn('strong',0,10).top,3000);
 assert.deepEqual(atmosphericCloudLayer('strong',2400),{base:1750,depth:1250});
});
test('rendered convective layer respects inversion and condensation',()=>{
 assert.deepEqual(atmosphericCloudLayer('fair',1450),{base:1375,depth:825});
 assert.equal(atmosphericCloudLayer('blue',1450).depth,0);
 assert.equal(atmosphericCloudLayer('fair',300).depth,300);
});
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
const make=atmosphere=>{const f=createSoaringWeather({height:()=>0});f.configure({atmosphere,windMps:0,turbulence:0,cover:.38,sun:{x:0,y:1,z:0}});f.setTime(230);return f;};
test('dry profile caps lift below condensation; fair profile reaches condensation',()=>{
 const dry=atmosphericColumn('blue',0,1),fair=atmosphericColumn('fair',0,1);
 assert.ok(dry.top<dry.condensation);assert.ok(fair.top>fair.condensation);
});
test('stable air and reduced heating lower thermal depth',()=>{
 assert.ok(atmosphericColumn('stable',0,1).top<atmosphericColumn('fair',0,1).top);
 assert.ok(atmosphericColumn('fair',0,.3).top<atmosphericColumn('fair',0,1).top);
 assert.equal(atmosphericColumn('fair',0,0).top,0);
 assert.equal(atmosphericColumn('fair',3000,1).top,3000);
});
test('blue thermals remain usable without cloud caps and stop at their own ceiling',()=>{
 const f=make('blue'),sources=f.sources({x:0,y:600,z:0});assert.ok(sources.length);
 assert.ok(sources.every(t=>t.cloud===0));
 const t=sources.find(t=>t.strength>1);assert.ok(t);
 assert.ok(f.thermal({x:t.x,y:600,z:t.z})>0);
 assert.equal(f.thermal({x:t.x,y:t.top+50,z:t.z}),0);
});
test('profile cloud bases do not depend on legacy cloud-base slider',()=>{
 const f=make('fair'),p={x:0,y:600,z:0},before=f.sample(p);
 assert.ok(f.cloudSources(p).some(t=>t.cloud>0));
 f.configure({cloudBase:500});assert.deepEqual(f.sample(p),before);
});
test('switching B back to A restores the original field at the same time',()=>{
 const f=make('legacy'),p={x:800,y:600,z:300},before=f.sample(p);
 f.configure({atmosphere:'fair'});f.sample(p);
 f.configure({atmosphere:'legacy'});assert.deepEqual(f.sample(p),before);
});
test('profile wind changes smoothly with height and stays finite',()=>{
 const f=make('fair');f.configure({windMps:8});
 const low=f.sample({x:0,y:300,z:0}),high=f.sample({x:0,y:1800,z:0});
 assert.ok(Math.hypot(high.east,high.north)>Math.hypot(low.east,low.north));
 const near=f.sample({x:0,y:301,z:0});assert.ok(Math.abs(low.east-near.east)<.02);
});
