import test from 'node:test';
import assert from 'node:assert/strict';
import {parcelTransport} from '../src/simulation/parcel-transport.js';
import {createAdvectedColumns} from '../src/simulation/advected-moisture.js';
import {field} from '../scripts/m28-field.mjs';

const parcel={temperature:12,water:.009,liquid:.0001,pressure:90000};
const wind={ridgeAt:()=>({w:{x:2,z:-1},ground:0})};
const core=y=>({x:(y-1750)*.5,z:(1750-y)*.25,y,radius:110,lift:5,rise:1});
const levels=[1750,1350,950,550].map(core);

test('heat and total water travel with the pulse instead of updating at every level at once',()=>{
 let old;
 const step=(t,state)=>{
  const path=parcelTransport(levels,wind,t,t?1:0,old);
  old=path.history;
  for(let i=3;i>0;i--)state=path.cross(i,state);
  assert.ok(path.influx>.99);
  return state;
 };
 step(0,parcel);
 const next={...parcel,temperature:14,water:.011,liquid:0};
 for(let t=1;t<=310;t++){
  const arrived=step(t,next);
  if(t===280||t===310){
   const expected=t===280?parcel:next;
   for(const k of ['temperature','water','liquid'])assert.ok(Math.abs(arrived[k]-expected[k])<1e-6);
  }
 }
});

test('advected sections overlap in the local wind frame, accounting for shear on both axes',()=>{
 const air={ridgeAt:p=>({w:p.y===1750?{x:3,z:-2}:{x:1,z:0}})};
 const path=parcelTransport(levels,air,0,0);
 path.cross(1,parcel);
 assert.equal(path.arrival.match,1);
 const wrong=parcelTransport(levels,{ridgeAt:()=>({w:{x:-2,z:4}})},0,0);
 wrong.cross(1,parcel);
 assert.ok(wrong.influx<.05);
});

test('a broken path cannot instantly feed the cap when the stem returns',()=>{
 const lost=parcelTransport([levels[0],null],wind,0,0);
 lost.cross(1,parcel);
 assert.equal(lost.influx,0);
 let history=lost.history;
 for(let t=1;t<=105;t++){
  const path=parcelTransport(levels,wind,t,1,history);
  path.cross(1,parcel);
  history=path.history;
  if(t<95)assert.equal(path.influx,0);
  if(t===105)assert.ok(path.influx>.99);
 }
});

const cap={id:'a',sourceX:-875,sourceZ:437.5,ground:0,base:1750,cloudTop:3000,
 cloudX:0,cloudZ:0,cloudRadius:650,radius:110,storedHeat:.9,cloud:.65,cloudSupply:.65};
const focus={x:0,z:0,y:1750};
test('moisture and connectivity both limit new cloud while old condensate can survive loss of lift',()=>{
 const air={...wind,thermal:()=>3,sources:({y})=>[{...core(y),id:'a',strength:5,top:3000}]};
 const read=createAdvectedColumns(parcelTransport);
 const draw=(t,mode='strong')=>read([cap],air,focus,t,mode)[0];
 const dry=draw(0,'blue');
 assert.equal(dry.cloud,0);
 assert.equal(dry.cloudSupply,0);
 const fresh=draw(1);
 assert.ok(fresh.cloud>.5&&fresh.moistColumn.feed>.5);
 air.thermal=()=>-1;
 let fading;
 for(let t=2;t<=60;t++)fading=draw(t);
 assert.ok(fading.cloud>0&&fading.cloud<fresh.cloud);
 assert.ok(fading.cloudSupply<.02);
 assert.equal(draw(0).cloud,0);
});

test('Bjorli parcel transport reads existing air and preserves wing lift and wind',()=>{
 const options={atmosphere:'strong',cloudBase:1750,windFrom:135,windMps:9*.514444,cover:.44};
 const air=field(options),control=field(options),read=createAdvectedColumns(parcelTransport);
 let seen=0,wet=0;
 for(const t of [0,.5,3,10,15,20]){
  air.setTime(t);control.setTime(t);
  const caps=air.cloudSources(focus,[]);
  assert.deepEqual(caps,control.cloudSources(focus,[]));
  for(const s of read(caps,air,focus,t,'strong'))if(s.moistColumn){
   seen++;
   if(s.moistColumn.feed>.01)wet++;
   assert.ok(Number.isFinite(s.moistColumn.feed+s.cloud+s.cloudSupply));
  }
  for(const y of [550,950,1350])assert.deepEqual(air.sample({...focus,y},false),control.sample({...focus,y},false));
 }
 assert.ok(seen>0&&wet>0);
});

test('a ridge between two otherwise clear cores stops fresh transport',()=>{
 const terrain={atmosphereMsl:()=>1550+583,frame:{toSceneY:h=>h-583}};
 const path=parcelTransport(levels,{...wind,airSurface:()=>terrain},0,0);
 path.cross(1,parcel);
 assert.equal(path.influx,0);
});

test('wind changes move parcels for the time actually spent in that wind',()=>{
 const air={ridgeAt:()=>({w:{x:0,z:0}})};
 const section=[core(1750),{...core(1350),x:0,z:0}];
 let path=parcelTransport(section,air,0,0);
 path.cross(1,parcel);
 air.ridgeAt=()=>({w:{x:4,z:0}});
 // The initial 90 s of a 100 s transit were calm. Only the last
 // 10 s contribute 40 m of drift, despite a 4 m/s wind at arrival.
 section[0]={...section[0],x:40};
 path=parcelTransport(section,air,10,10,path.history);
 path.cross(1,parcel);
 assert.equal(path.arrival.match,1);
 assert.equal(path.arrival.x,40);
});

test('successive sections carry the earlier horizontal displacement into the next intercept',()=>{
 const calm={ridgeAt:()=>({w:{x:0,z:0}})};
 const bent=[0,0,100].map((x,i)=>({...levels[i],x,z:0}));
 const path=parcelTransport(bent,calm,0,0);
 path.cross(2,parcel);
 path.cross(1,parcel);
 assert.ok(path.arrival.x>0&&path.arrival.x<50);
 assert.ok(path.arrival.match<1);
});

test('along-wind tilt adjusts pulse travel by at most a quarter, crosswind tilt does not',()=>{
 const arrival=(x,z)=>{
  const trace=[{...levels[0],x,z},{...levels[1],x:0,z:0}];
  const air={ridgeAt:()=>({w:{x:4,z:0}})};
  let previous;
  for(let t=0;t<=130;t++){
   const path=parcelTransport(trace,air,t,t?1:0,previous);
   const state=path.cross(1,t?{...parcel,temperature:14}:parcel);
   if(state.temperature>13)return t;
   previous=path.history;
  }
 };
 // At 4 m/s ascent each 400 m leg takes 100 s before correction.
 assert.ok(Math.abs(arrival(400,300)-100)<=2);
 assert.ok(Math.abs(arrival(1000,0)-125)<=2);
 assert.ok(Math.abs(arrival(0,0)-75)<=2);
});

test('M66 convective presets mix subcloud air across terrain without saturating dry air',()=>{
 const air={...wind,thermal:()=>3,sources:({y})=>[{...core(y),id:'a',strength:5,top:3000}]};
 const read=createAdvectedColumns(parcelTransport);
 const column=(ground,mode)=>read([{...cap,ground}],air,focus,0,mode)[0].moistColumn;
 const low=column(0,'strong'),high=column(900,'strong');
 assert.ok(low.onset>0&&high.onset>0);
 assert.ok(Math.abs(high.onset-low.onset)<70);
 assert.equal(column(900,'blue').wet,0);
});

test('loss of the upper observation relaxes the shelf offset relative to the moving cap',()=>{
 let live=true;
 const air={...wind,thermal:()=>3,sources:({y})=>live?[{...core(y),id:'a',strength:5,top:3000}]:[]};
 const read=createAdvectedColumns(parcelTransport);
 const start=read([cap],air,focus,0,'strong')[0].feeder;
 live=false;
 const next=read([{...cap,cloudX:9}],air,focus,3,'strong')[0].feeder;
 assert.ok(start.dx<next.dx&&next.dx<0);
 assert.ok(Math.abs(next.dx/start.dx-Math.exp(-.5))<1e-6);
});
