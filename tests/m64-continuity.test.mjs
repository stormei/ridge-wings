import test from 'node:test';
import assert from 'node:assert/strict';
import {field} from '../scripts/m28-field.mjs';
import {connectedProfile,createThermalContinuity} from '../src/simulation/thermal-continuity.js';
import {createFeederSampler} from '../src/rendering/clouds/thermal-weather-map.js';
import {createMoistVolume} from '../src/rendering/clouds/moist-volume.js';

const level={x:0,y:1750,z:0};
const cap=Object.freeze({id:'A',x:0,z:0,cloudX:0,cloudZ:0,base:level.y,cloudTop:3000,
 cloudRadius:600,ground:0,sourceX:0,sourceZ:0,radius:180,cloud:.6,cloudSupply:.65});
const {depths}=connectedProfile;
function scenario(tilt=0){
 const connect=createThermalContinuity();
 let readings=[];
 const air={
  sources(p,evolve){
   assert.equal(evolve,false);
   const gap=level.y-p.y;
   if(gap&&readings[depths.indexOf(gap)]==null)return [];
   return [{...cap,x:gap*tilt,z:-gap*tilt,radius:170,strength:3}];
  },
  thermal(p,evolve){
   assert.equal(evolve,false);
   return readings[depths.indexOf(level.y-p.y)];
  }
 };
 return (time,lifts,source=cap)=>{
  readings=lifts;
  const cells=createFeederSampler(true,connectedProfile)(source?[source]:[],air,level,time);
  return connect(cells,air,level,time,'strong')[0];
 };
}

test('a detached lower pulse cannot sustain the foot through sink or missing upper air',()=>{
 const healthy=scenario()(0,[3,3,3]);
 const middle=scenario()(0,[3,-1,3]);
 const broken=scenario()(0,[-1,4,5]);
 const missing=scenario()(0,[null,4,5]);
 assert.ok(healthy.moistColumn.feed>middle.moistColumn.feed);
 assert.ok(middle.moistColumn.feed>broken.moistColumn.feed);
 assert.ok(broken.moistColumn.feed===0&&broken.moistColumn.drying===0);
 assert.equal(missing.moistColumn.feed,0);
 assert.equal(broken.moistColumn.stored,healthy.moistColumn.stored);
 const volume=createMoistVolume();
 function slices(s){
  volume.update([s],level,1250,.44,null,{set(){}});
  return volume.bytes.slice();
 }
 const fresh=slices(healthy),dry=slices(broken);
 assert.ok(fresh[2*(64*128+64)]>dry[2*(64*128+64)]);
 assert.ok(dry.some((v,i)=>i>2*128*128*6&&!(i%2)&&v>0));
 assert.equal(cap.feeder,undefined);
});

test('the foot follows parcel lean on both axes while the crown remains anchored',()=>{
 for(const slope of [-4,0,.5,4]){
  const s=scenario(slope)(0,[3,3,3]);
  const c=s.moistColumn;
  assert.ok(Math.hypot(c.x,c.z)<=.4*cap.cloudRadius+1e-8);
  assert.ok(c.x===-c.z&&Math.sign(c.x)===Math.sign(slope));
  assert.equal(s.feeder.dx,c.x);
  assert.equal(s.feeder.dz,c.z);
  assert.equal(s.cloudX,0);
  assert.equal(s.cloudZ,0);
 }
});

test('feed evolution uses elapsed time, resets on discontinuity and cannot revive an evaporated base',()=>{
 const run=scenario(),other=scenario();
 const up=[3,3,3],down=[-2,-2,-2];
 const start=run(0,up).moistColumn.feed;
 other(0,up);
 for(let t=.5;t<5;t+=.5)run(t,down);
 const weak=run(5,down).moistColumn.feed;
 assert.ok(weak>0&&weak<start);
 assert.ok(Math.abs(other(5,down).moistColumn.feed-weak)<1e-9);
 assert.equal(run(6,down,{...cap,cloudSupply:0}).moistColumn.feed,0);
 assert.equal(run(8,up).moistColumn.feed,start);
 assert.equal(run(20,down).moistColumn.feed,0);
 assert.equal(run(0,up).moistColumn.feed,start);
 assert.equal(run(1,up,null),undefined);
 assert.equal(run(2,down).moistColumn.feed,0);
});

test('M64 reuses the three probe budget and leaves subsequent air samples identical',()=>{
 const config={atmosphere:'strong',cloudBase:1750,windFrom:135,windMps:9*.514444,cover:.44};
 const a=field(config),b=field(config);
 const read=createFeederSampler(true,connectedProfile),connect=createThermalContinuity();
 let count=0;
 for(const t of [0,.5,1,5,10,10.5,11,90,100,160,380]){
  const p={x:-t*26,y:1750,z:-t*28};
  a.setTime(t);b.setTime(t);
  const caps=a.cloudSources(p,[]);
  assert.deepEqual(caps,b.cloudSources(p,[]));
  for(const s of connect(read(caps,a,p,t),a,p,t,'strong')){
   if(!s.moistColumn)continue;
   count++;
   assert.ok(s.moistColumn.sections.length<=3);
   assert.ok(Number.isFinite(s.moistColumn.feed+s.moistColumn.x+s.moistColumn.z));
  }
  for(const y of [550,950,1350])assert.deepEqual(a.sample({...p,y},false),b.sample({...p,y},false));
 }
 assert.ok(count>0);
});
