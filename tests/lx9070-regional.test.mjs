import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {createAlpineDetail} from '../src/scenery/terrain/alpine-detail.js';
import {LX9070} from '../src/flight/instruments/lx/9070/device.js';
import {mePolar} from '../src/flight/instruments/lx/9070/me-polar.mjs';
import {lxTerrain,regionalGrid} from '../src/flight/instruments/lx/9070/regional-terrain.mjs';
import {terrainSheet} from '../src/flight/instruments/lx/9070/terrain-sheet.mjs';
import {terrainNotice} from '../src/flight/instruments/lx/9070/chart.mjs';
import {finalGlide} from '../src/flight/instruments/lx/9070/final-glide.mjs';
import {taskGlide,taskSection} from '../src/flight/instruments/lx/9070/racing.mjs';
import {section} from '../src/flight/instruments/lx/9070/navigation.mjs';

const origin={icao:'ENLB',lat:62.235,lon:8.245278,elevationM:583};
const frame=createLocalFrame(origin);
const molde={...frame.toLocal(62.745594,7.267617),elevationM:3};
const home={x:0,z:0,elevationM:583};
const bytes=inflateSync(readFileSync(new URL('../public/terrain/bjorli-air.bin',import.meta.url)));
const regional=lxTerrain(bytes);
const flight={...molde,origin,fix:3,airborne:true,tick:100,altitudeM:3800,east:-30,north:40,
 windEast:0,windNorth:0,height:()=>null,lxRelief:regional};

test('100 m packed elevations use east/south orientation and preserve true voids and sea level',()=>{
 const data=Buffer.alloc(bytes.length);
 const post=(x,z,v)=>data.writeUInt16LE(v,2*((1120+z)*2240+1120+x));
 post(0,0,8<<12);post(1,0,100);post(0,1,200);post(1,1,300);
 const grid=regionalGrid(data);
 assert.equal(grid.height(45,45),0);
 assert.ok(grid.water(45,45));
 assert.equal(grid.height(95,95),150);
 assert.ok(Math.abs(grid.height(65,85)-100)<1e-8);
 post(1,1,4095);
 assert.equal(grid.height(95,95),null);
 assert.equal(grid.height(120000,0),null);
 assert.equal(grid.height(NaN,0),null);
 assert.throws(()=>regionalGrid(data.subarray(2)));
});

test('installed regional overview covers every kilometre along 360 bearings through 105 km',()=>{
 for(let bearing=0;bearing<360;bearing++){
  const a=bearing*Math.PI/180;
  for(let r=0;r<=105000;r+=1000){
   assert.ok(Number.isFinite(regional.height(r*Math.sin(a),-r*Math.cos(a))));
  }
 }
});

test('the LX uses regional terrain for aircraft, glide, task and profile independent of chart zoom',()=>{
 const d=new LX9070({polar:mePolar,mass:495});
 d.update(flight);
 const provider=d.config.provider;
 d.config.solve(d);
 const g=d.config.solution;
 assert.ok(g.distance>75000&&g.distance<77000);
 assert.equal(g.gap,false);
 assert.equal(terrainNotice(provider.height,flight,g),'');
 const profile=section(flight,home,provider.height);
 assert.ok(profile.heights.every(Number.isFinite));
 assert.ok(Math.max(...profile.heights)>1000);
 const task=taskGlide(mePolar,flight,[home,molde],1,100,provider.height,true);
 assert.equal(task.gap,false);
 assert.ok(taskSection(task,provider.height).heights.every(Number.isFinite));
 d.action('zoom',1);
 d.update({...flight,tick:130});
 assert.equal(d.config.provider,provider);
 d.update({...flight,tick:160,origin:{...origin,icao:'ENML'},height:()=>7});
 assert.equal(d.config.provider.height(0,0),7);
 d.dispose();
});

test('long legs preserve fine survey conflicts, missing heights and the solver work limit',()=>{
 const start={...flight,x:-105000,z:0,altitudeM:12000},goal={x:105000,z:0,elevationM:0};
 let calls=0;
 const sample=x=>{calls++;return x>4&&x<6?13000:0;};
 const g=finalGlide(mePolar,start,goal,1,100,sample,true);
 assert.equal(g.gap,false);
 assert.equal(g.status,'Terrain conflict');
 assert.ok(calls<24000);
 const gap=finalGlide(mePolar,start,goal,1,100,x=>x>20000&&x<20100?null:0,true);
 assert.equal(gap.gap,true);
 assert.equal(terrainNotice(()=>10,start,gap),'ROUTE TERRAIN INCOMPLETE');
 assert.equal(terrainNotice(()=>null,start,gap),'NO TERRAIN AT AIRCRAFT');
 assert.ok(finalGlide(mePolar,start,{...goal,x:106000},1,100,()=>0,true).gap);
 assert.ok(finalGlide(mePolar,start,goal,1,100,()=>0).gap);
});

test('detail follows the existing 10 m cache with no LX-triggered loads',async()=>{
 const detail=createAlpineDetail({manifest:{tiles:[{ix:-7,iz:-8}]},
  load:async()=>new Uint16Array(801*801).fill(12340)});
 const area=lxTerrain(bytes,detail),at=()=>area.height(molde.x,molde.z);
 const base=at();
 assert.equal(detail.stats.loads,0);
 await detail.ensure({zoom:17},7.25,7.28,62.75,62.74);
 assert.equal(at(),1134);
 assert.equal(detail.stats.loads,1);
 assert.equal(detail.resident(-7,-8).length,801**2);
 detail.dispose();
 assert.equal(at(),base);
});

test('sheet work is serialized, reused and released on eviction and disposal',t=>{
 const prior=globalThis.Worker;
 t.after(()=>{if(prior===undefined)delete globalThis.Worker;else globalThis.Worker=prior;});
 const requests=[];
 let worker,closes=0;
 globalThis.Worker=class{
  constructor(){worker=this;}
  postMessage(job){requests.push(job.kind);}
  terminate(){this.done=true;}
 };
 const finish=()=>worker.onmessage({data:{close(){closes++;}}});
 let resident=true;
 const detail={resident:(i,j)=>resident&&i===-7&&j===-8?new Uint16Array(1):null};
 const s={terrain:true,water:true,palette:'mountains',provider:{regional:{bytes,detail}}};
 const sheet=terrainSheet(),update=()=>sheet.update(8000,molde.x,molde.z,s);
 const initial=update();update();
 assert.deepEqual(requests,['overview']);
 finish();
 assert.ok(update()>initial);
 finish();
 const ready=update();
 assert.equal(update(),ready);
 assert.deepEqual(requests,['overview','detail']);
 resident=false;
 assert.ok(update()>ready);
 assert.equal(closes,1);
 sheet.dispose();
 assert.ok(worker.done);
 assert.equal(closes,2);
});
