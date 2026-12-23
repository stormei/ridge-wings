import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainMotion} from '../src/scenery/terrain/terrain-motion.js';
import {rasterDelta} from '../src/scenery/terrain/terrain-grid.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {fractionalTile} from '../src/scenery/terrain/terrain-grid-source.js';
import {prepareHydroTile} from '../src/scenery/water/hydro-tile.js';
import {createHydroStream} from '../src/scenery/water/hydro-stream.js';

test('forecast switches between scaled flight velocity, camera motion, jump and stop',()=>{
 const {update,state}=terrainMotion();
 update({x:0,z:0},0,true,80,-20);
 assert.deepEqual(state,{vx:80,vz:-20,generation:0});
 update({x:-3,z:4},100,false);
 assert.deepEqual(state,{vx:-30,vz:40,generation:0});
 update({x:-33,z:44},200,false);
 assert.equal(Math.hypot(state.vx,state.vz),150);
 assert.ok(update({x:102000,z:0},216,false));
 assert.deepEqual(state,{vx:0,vz:0,generation:1});
 update({x:102001,z:0},236,false);
 update({x:102001,z:0},256,false);
 assert.equal(state.vx,0);
});

test('grid drops removed rasters and reads same-key replacements without detaching the caller',async()=>{
 const airport={lat:62.235,lon:8.245278,elevationM:583,runwayM:850,waterPolygons:[]};
 const build=createTerrainGridBuilder({airport});
 const lat=62.565,lon=7.69,{x,y}=fractionalTile(lat,lon,13);
 const key='13/'+Math.floor(x)+'/'+Math.floor(y);
 const pixel=value=>{
  const data=new Uint8Array(256*256*4);
  for(let i=0;i<data.length;i+=4)data[i]=value;
  return data;
 };
 const a=new Map([[key,pixel(129)]]),b=new Map([[key,pixel(130)]]),empty=new Map();
 const job={name:'near',lon0:lon,lon1:lon+.00001,lat0:lat,lat1:lat-.00001,heading:0,lift:0,heightZoom:13,segments:1};
 for(const [old,next,expected] of [[empty,a,256],[a,a,256],[a,b,512],[b,empty,583]]){
  const tileDelta=structuredClone(rasterDelta(old,next));
  assert.equal(tileDelta.add.size,old===next?0:next.size);
  assert.equal((await build({...job,tileDelta})).baseHeights[0],expected-583);
 }
 assert.equal(a.get(key).byteLength,262144);
 const east=(lon-airport.lon)*111320*Math.cos(airport.lat*Math.PI/180);
 const south=(airport.lat-lat)*111320,id=Math.floor(east/20000)+'_'+Math.floor(south/20000);
 const outer=[[east-30,south-30],[east+30,south-30],[east+30,south+30],[east-30,south+30]];
 const {mask}=prepareHydroTile({lakes:[{id:'lake',elevation:610,polygons:[{outer,holes:[]}]}],rivers:[]},id);
 const wet=new Map([[id,mask]]);
 for(const [old,next,expected] of [[empty,wet,607.75],[wet,wet,607.75],[wet,empty,583]]){
  const maskDelta=structuredClone(rasterDelta(old,next));
  const grid=await build({...job,tiles:empty,maskDelta});
  assert.equal(grid.baseHeights[0],expected-583);
 }
});

test('a jump releases obsolete regional requests without a failure or retry penalty',async()=>{
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const stream=createHydroStream({manifest:{span:20000,tiles:['0_0','1_0','5_0']},
  load:(id,signal)=>id==='5_0'?{}:new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))});
 stream.update({x:0,z:0});await tick();
 stream.update({x:102000,z:0});await tick();
 assert.equal(stream.stats.cancelled,2);
 assert.equal(stream.stats.resident,1);
 assert.equal(stream.stats.failed,0);
 assert.equal(stream.stats.waiting,0);
 stream.dispose();
});

test('fully covered regional grids skip Terrarium lookups and voids still sample fallback',async()=>{
 const airport={lat:62.235,lon:8.245278,elevationM:583,runwayM:850,waterPolygons:[]};
 const build=createTerrainGridBuilder({airport});
 const scale=111320*Math.cos(airport.lat*Math.PI/180);
 let calls=0;
 const tiles={get(){calls++;}};
 const job={name:'near',lon0:airport.lon+18000/scale,lon1:airport.lon+19000/scale,
  lat0:airport.lat-2000/111320,lat1:airport.lat-3000/111320,
  heading:0,lift:0,heightZoom:13,segments:32,tiles};
 const sheet=new Uint16Array(801*801).fill(11000);
 const request=()=>build({...job,alpine:{add:new Map([[2,sheet]]),remove:[]}});
 const full=await request();
 assert.equal(calls,0);
 assert.ok(full.baseHeights.every(y=>y===417));
 sheet[250*801+250]=65535;
 const hole=await request();
 assert.ok(calls>0&&calls<=3);
 assert.ok(Math.abs(hole.baseHeights[16*33+16])<.001);
});
