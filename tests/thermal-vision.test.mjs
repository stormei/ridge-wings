import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {field} from '../scripts/m28-field.mjs';
import {scanThermals,cloudFeed,createThermalSurvey,continuous} from '../src/atmosphere/thermal-vision.js';
import {thermalStrandRenderer} from '../src/rendering/thermal-strands.js';
import {createLiftFlow} from '../src/atmosphere/lift-flow.js';
import {createFeederSampler} from '../src/rendering/clouds/thermal-weather-map.js';
import {attachMoistColumns} from '../src/simulation/moist-thermal.js';

const focus={x:0,y:850,z:0},forward={x:-.86,z:-.5};
function scan(air,p=focus){
 const reader=scanThermals(air,p,1750,forward);
 let row;
 do row=reader.next();while(!row.done);
 return row.value;
}

test('Thermal Vision reads the same advected sites as M63 without changing parcel history or air at the wings',()=>{
 const options={atmosphere:'strong',cloudBase:1750,windFrom:140,windMps:8*.514444,cover:.48};
 const live=field(options),control=field(options),feed=createFeederSampler(true);
 let matched=0;
 for(const time of [0,10,15,35,70,110,180]){
  const p={x:-time*24,y:850,z:-time*26},level={...p,y:1750};
  live.setTime(time);control.setTime(time);
  const caps=live.cloudSources(level,[]);
  assert.deepEqual(caps,control.cloudSources(level,[]));
  const wet=attachMoistColumns(feed(caps,live,level,time),live,level,'strong');
  const sites=scan(live,p);
  assert.ok(sites.length<=5);
  for(const s of sites){
   if(!s.wing)continue;
   const c=cloudFeed(wet.find(cap=>cap.id===s.id));
   if(c?.state==='Feeding')matched++;
   const wing=control.sources(p,false).find(core=>core.id===s.id);
   assert.equal(s.wing.x,wing.x);
   assert.equal(s.wing.z,wing.z);
   assert.equal(s.wing.up,control.thermal(s.wing,false));
  }
  assert.deepEqual(live.sample(p,false),control.sample(p,false));
 }
 assert.ok(matched>0);
});

function mockAir(){
 return {
  sources({y},evolve){
   assert.equal(evolve,false);
   return [{id:'a',x:y/2,y,z:-500,ground:0,top:1800,radius:115,strength:3,sourceX:0,sourceZ:-500}];
  },
  thermal({z},evolve){
   assert.equal(evolve,false);
   return z===-500?2.7:-.68;
  }
 };
}
test('a dry core can rise without cloud, and retained cloud alone cannot create an updraft',()=>{
 const [s]=scan(mockAir());
 assert.equal(s.wing.x,425);
 assert.equal(s.wing.up,2.7);
 assert.equal(cloudFeed({id:'a',cloud:1}),null);
 const cap={moistColumn:{base:1750,top:1900,x:920,z:-501,feed:0,drying:.93}};
 assert.equal(cloudFeed(cap).state,'Fading');
 assert.deepEqual(scan({sources:()=>[]}),[]);
 assert.equal(continuous(s.points[0],s.points[2]),false);
 assert.equal(continuous(s.points[0],{...s.points[1],x:2000}),false);
});

test('survey spreads reads across frames, clears on teleport, rollback or disable',()=>{
 const survey=createThermalSurvey(),air=mockAir();
 const update=(time,p=focus)=>survey.update(air,p,1750,forward,time);
 assert.deepEqual(update(0),[]);
 function warm(t){
  for(let i=0;i<150;i++)if(update(t).length)return true;
  return false;
 }
 assert.ok(warm(2));
 assert.deepEqual(update(1),[]);
 assert.ok(warm(2));
 assert.deepEqual(update(2,{...focus,x:900}),[]);
 assert.ok(warm(3));
 survey.clear();
 assert.deepEqual(update(4),[]);
});

test('the shared draw buffer has rising cores, measured descending sides and a level contour only on the selected site',()=>{
 const scene=new Scene(),canvas={clientWidth:1440,clientHeight:900};
 const flow=createLiftFlow(scene,canvas);
 const render=thermalStrandRenderer(scene,flow.streakGeometry,canvas);
 const sites=scan(mockAir()),s=sites[0];
 s.travel=32;
 const draw=(opacity,target)=>render(sites,focus,opacity,target);
 draw(.85,s);
 const geometry=flow.streakGeometry;
 const {start,end,tint}=geometry.attributes;
 let up=0,down=0,level=0;
 for(let i=0;i<geometry.instanceCount;i++){
  const dy=end.getY(i)-start.getY(i);
  assert.ok([dy,start.getX(i),start.getZ(i),end.getX(i),end.getZ(i)].every(Number.isFinite));
  assert.ok(tint.getW(i)<=.851);
  if(dy===0){level++;assert.equal(start.getY(i),focus.y)}
  else if(dy<0){down++;assert.ok(tint.getZ(i)>tint.getX(i))}
  else up++;
 }
 assert.ok(up>0&&down>0);
 assert.equal(level,32);
 draw(.85,null);
 assert.equal(geometry.instanceCount,up+down);
 draw(0,s);
 assert.equal(geometry.instanceCount,0);
 flow.dispose();
});
