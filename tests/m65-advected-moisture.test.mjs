import test from 'node:test';
import assert from 'node:assert/strict';
import {field} from '../scripts/m28-field.mjs';
import {createAdvectedColumns,referenceWind,moistStep,ascend} from '../src/simulation/advected-moisture.js';
import {saturated,parcelWater} from '../src/simulation/moist-thermal.js';
import {resolveProfile} from '../src/atmosphere/atmosphere-profile.js';
import {weatherTexel} from '../src/rendering/clouds/thermal-weather-map.js';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';
import {createMoistVolume} from '../src/rendering/clouds/moist-volume.js';

const cap=Object.freeze({id:'a',sourceX:6800,sourceZ:-6100,ground:0,base:1750,cloudTop:3000,
 cloudX:0,cloudZ:0,cloudRadius:850,radius:160,storedHeat:.9,cloud:.6,cloudSupply:.65});
function fixture(){
 return {net:3,calls:0,
  sources(pos,evolve){
   assert.equal(evolve,false);
   if(Math.abs(Math.floor(pos.x/1300)-5)>3||Math.abs(Math.floor(pos.z/1300)+5)>3)return [];
   return [{id:'a',x:90+1750-pos.y,z:-130,radius:160,top:3000,strength:4}];
  },
  thermal(pos,evolve){
   assert.equal(evolve,false);
   assert.equal(pos.y,1350);
   this.calls++;
   return this.net;
  }};
}
const focus={x:0,z:0,y:1750};

test('condensation warms and evaporation cools while water and moist energy balance',()=>{
 const initial={temperature:10,water:saturated(10,92000),liquid:0};
 const wet=moistStep(initial,125,0,0,90600,0);
 assert.ok(wet.temperature>10-.0098*125&&wet.liquid>0);
 assert.equal(wet.water,initial.water);
 assert.ok(Math.abs(wet.water-wet.liquid-saturated(wet.temperature,90600))<1e-9);
 const dry=moistStep(wet,100,25,0,89500,.01);
 assert.equal(dry.liquid,0);
 assert.ok(Math.abs(dry.water-wet.water*Math.exp(-1))<1e-10);
 assert.ok(dry.temperature<25+(wet.temperature-.98-25)*Math.exp(-1));
});

test('humidity at launch controls condensate even at the same nominal base',()=>{
 const p=resolveProfile('strong');
 const wet=ascend(cap,p),dry=ascend(cap,{...p,dewPoint:-12});
 assert.equal(dry.at(-1).liquid,0);
 assert.ok(wet.at(-1).liquid>.0001);
 const halfway=parcelWater({profile:wet},2937.5);
 assert.ok(halfway.liquid>0&&halfway.liquid<wet.at(-1).liquid);
});

test('same drifting site across observer positions, independent of launch range and focus altitude',()=>{
 const air=fixture(),run=createAdvectedColumns();
 const a=run([cap],air,focus,1,'strong')[0];
 const b=run([cap],air,{x:-1600,y:400,z:900},1,'strong')[0];
 assert.deepEqual(a,b);
 assert.equal(air.calls,1);
 assert.ok(a.moistColumn.feed>.5&&a.moistColumn.x>90);
 assert.equal(a.moistColumn.sections.length,4);
 assert.equal(cap.feeder,undefined);
 const v=createMoistVolume();
 assert.equal(v.update([a],focus,1250,.44,null,{set(){}}),1);
 assert.ok(v.bytes.some((b,i)=>i%2===0&&b>0));
 assert.equal(run([cap],air,{x:4500,z:0},2,'strong')[0],cap);
});

test('counterflow weakens the feed, history resets on time reversal and site loss',()=>{
 const air=fixture(),run=createAdvectedColumns();
 const feed=t=>run([cap],air,focus,t,'strong')[0].moistColumn.feed;
 const good=feed(0);
 air.net=-2;
 assert.equal(feed(.5),good);
 const fading=feed(9);
 assert.ok(fading<good&&fading>0);
 assert.equal(feed(1),0);
 air.net=3;
 run([],air,focus,2,'strong');
 assert.equal(feed(3),good);
 air.net=-2;
 assert.equal(feed(23),0);
});

test('weather lookup and volume backtrace use the same metre displacement in both axes',()=>{
 const v=referenceWind('strong',1750,135,9*.514444);
 assert.ok(v.x<0&&v.z<0&&Math.hypot(v.x,v.z)>5.9);
 const wind={x:v.x*60,y:v.z*60};
 assert.deepEqual(weatherTexel(1300+wind.x,-800+wind.y,2333,wind),
  weatherTexel(1300,-800,2333,{x:0,y:0}));
 const shader=cloudMarchSources(3,{moisture:true,advected:true});
 for(const text of Object.values(shader)){
  assert.match(text,/chart=q.xz-uniforms.wind.xy/);
  assert.match(text,/var warped=airPoint;/);
  assert.doesNotMatch(text,/drift\*\.00062/);
 }
 for(const profile of [{moisture:true},{vanilla:true},{thermal:true},{plumes:true},{convection:true},{}]){
  for(const source of Object.values(cloudMarchSources(3,profile))){
   assert.match(source,/let chart=q.xz-uniforms.wind.xy;/);
   assert.match(source,/let airPoint=vec3f\(chart.x,q.y,chart.y\);/);
   assert.doesNotMatch(source,/wind.xy\*\.000018|drift\*\.00062/);
  }
 }
});

test('sampling M65 leaves parcels, lift and wind at the wings unchanged',()=>{
 const cfg={atmosphere:'strong',cloudBase:1750,windFrom:135,windMps:9*.514444,cover:.44};
 const a=field(cfg),b=field(cfg),read=createAdvectedColumns();
 let columns=0;
 for(const t of [0,.5,5,11,25,120,380]){
  a.setTime(t);b.setTime(t);
  const p={x:-t*26,y:1750,z:-t*28};
  const caps=a.cloudSources(p,[]);
  assert.deepEqual(caps,b.cloudSources(p,[]));
  for(const s of read(caps,a,p,t,'strong'))if(s.moistColumn){
   columns++;
   assert.ok(Number.isFinite(s.moistColumn.feed));
  }
  for(const y of [550,950,1350])assert.deepEqual(a.sample({...p,y},false),b.sample({...p,y},false));
 }
 assert.ok(columns>0);
});
