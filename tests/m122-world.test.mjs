import {createForestBatches} from '../src/scenery/vegetation/forest-batches.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {forecast,createWorldScheduler} from '../src/scenery/world-scheduler.js';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';
import {createSceneryRegions} from '../src/scenery/terrain/scenery-regions.js';
import {createTerrainStream,incomingTerrainTiles} from '../src/scenery/terrain/terrain-stream.js';
import {nearbyTiles} from '../src/scenery/regional-settlement.js';

const at={x:0,z:0},east={vx:40,vz:0};
test('forecast keeps east/south axes and follows either thermal direction',()=>{
 const straight=forecast(40,-10);
 assert.deepEqual(straight.near,{x:600,z:-150});
 assert.deepEqual(straight.far,{x:2400,z:-600});
 for(const direction of [-1,1]){
  const turn=forecast(40,0,direction*Math.PI/10);
  assert.ok(Math.abs(turn.offset(10).z-direction*800/Math.PI)<1e-8);
  assert.ok(Math.hypot(turn.far.x,turn.far.z)<1e-8);
  assert.ok(Math.abs(turn.regional.vz*120-direction*400/Math.PI)<1e-8);
 }
});
test('sustained turning switches to local terrain, a teleport clears extrapolation',()=>{
 const w=createWorldScheduler();
 for(let i=0;i<=50;i++)w.begin(i*20,at,{vx:40*Math.cos(.006*i),vz:40*Math.sin(.006*i)},false);
 assert.ok(w.track.circling);
 w.begin(1020,{x:1800,z:0},east,false);
 assert.deepEqual(w.track.near,at);
 assert.equal(w.track.circling,false);
});
test('frame budget caps combined slices, leaves a minimum and bounds preparation delay',()=>{
 let t=0,done=0;
 const f=createFlightFrameBudget({dataset:{}},{now:()=>t,page:null});
 for(let i=0;i<4;i++){
  f.beginWorld(i*16,at,east);
  const w=f.world;
  w.charge(5);
  assert.equal(w.slice(3,1),1);
  w.run('settlement',()=>{done++;t+=2;});
  f.begin();f.finish();
 }
 assert.equal(done,1);
 assert.equal(f.stats.world.forced,1);
 assert.equal(f.stats.world.settlementMs,2);
 f.beginWorld(64,at,east);
 assert.equal(f.world.slice(3,1),3);
 f.world.charge(9);
 assert.ok(f.world.run('settlement',()=>done++,true));
 f.dispose();
});
test('terrain prediction stays within a thermal while straight flight crosses an anchor',()=>{
 const settings={airport:{lat:0,lon:0},tileXY:(lat,lon)=>({x:lon*111320/400,y:-lat*111320/400}),
  urlFor:(z,x,y)=>[z,x,y].join('/'),seconds:60};
 const flight={...at,...east,rings:[{zoom:12,startX:-4,startY:-4,count:8}]};
 assert.ok(incomingTerrainTiles(flight,settings).size);
 assert.equal(incomingTerrainTiles({...flight,track:forecast(40,0,.3)},settings).size,0);
});
test('settlement lead preserves ownership and keeps the local tile first',()=>{
 const tiles={'0_0':{},'-2_0':{},'2_0':{}};
 assert.deepEqual(nearbyTiles(1000,1000,tiles,{x:600,z:0}),['0_0','2_0','-2_0']);
});
test('an approaching site warms early, keeps its visibility gate and yields under pressure',async()=>{
 const origin={lat:60,lon:7,elevationM:0,icao:'A'};
 let loads=0,visible;
 const regions=createSceneryRegions({origin,sites:{b:{...origin,icao:'B'}},rings:[],
  load:async()=>{loads++;return {update:(p,n,d,v)=>visible=v,dispose(){}};}});
 const p={x:-15500,y:10,z:0};
 regions.update(p,0,.016,{track:forecast(-40,0)});
 regions.update(p,16,.016,{track:forecast(40,0),pressure:true});
 assert.equal(loads,0);
 regions.update(p,32,.016,{track:forecast(40,0)});
 await Promise.resolve();
 regions.update(p,48,.016);
 assert.equal(loads,1);assert.equal(visible,false);
 regions.dispose();
});

test('repacked forest pages retain identical prefixes, cancelled writes and contact repairs stay dirty',t=>{
 const root={children:[]};
 const banks=createForestBatches(root,Array.from({length:5},()=>({userData:{}})));
 t.after(()=>banks.dispose());
 const bank=banks.a;
 const add=x=>bank.add(2,new Float32Array([x,3,0,9,1,.5,2,1,0,0,1,1]),0);
 const display=()=>bank.display(true,{batches:0,treeTriangles:0});
 bank.begin();add(1);add(2);display();
 const b=root.children[0].geometry.buffer;
 b.clearUpdateRanges();
 bank.begin();add(1);add(2);display();
 assert.deepEqual(b.updateRanges,[]);
 bank.begin();add(1);add(3);display();
 assert.deepEqual(b.updateRanges,[{start:16,count:16}]);
 b.clearUpdateRanges();
 bank.begin();add(4);
 bank.begin();add(4);add(3);display();
 assert.deepEqual(b.updateRanges,[{start:0,count:32}]);
 b.clearUpdateRanges();
 bank.begin();add(4);add(3);bank.refreshContact(at,()=>9,10);display();
 assert.equal(b.array[1],9);
 assert.deepEqual(b.updateRanges,[{start:0,count:32}]);
});

test('spare time extends prefetch to a minute, pressure cancels speculative reads only',async()=>{
 const calls=[];
 const s=createTerrainStream({airport:{lat:0,lon:0},tileXY:(lat,lon)=>({x:lon*111320/1200,y:0}),
  urlFor:(z,x,y)=>[z,x,y].join('/'),load:async(url,signal,speculative)=>{
   calls.push({signal,speculative});
   return {width:256,height:256};
  }});
 const f={...at,...east,track:forecast(40,0),rings:[{zoom:12,startX:-4,startY:-4,count:8}]};
 s.predict(f);
 assert.equal(calls.length,2);
 const demand=s.withImage('current',img=>img.width);
 s.predict({...f,pressure:true});
 assert.ok(calls.slice(0,2).every(c=>c.speculative&&c.signal.aborted));
 assert.equal(calls[2].signal.aborted,false);
 assert.equal(await demand,256);
 s.dispose();
});
