import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHydroStream} from '../src/scenery/water/hydro-stream.js';
import {lakeLevel,prepareHydroTile,insideChannel} from '../src/scenery/water/hydro-tile.js';
import {localChannelMask,trimChannel} from '../src/scenery/water/regional-hydro.js';
import {riverGeometry} from '../src/scenery/water/river-water.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {sampleElevationTiles,gridElevationTiles} from '../src/scenery/terrain/terrain-grid-source.js';
import {presets} from '../src/ui/scenery-review/presets.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('cross-country hydrography anticipates the next tile, preserves a failed handoff and ignores late responses',async()=>{
 const ids=Array.from({length:35},(_,i)=>i+'_0'),live=new Set();
 let now=0,finish;
 const stream=createHydroStream({manifest:{span:20000,tiles:ids},now:()=>now,
  load:async id=>{
   if(id==='3_0'&&!now)throw Error('unavailable');
   if(id==='30_0')return new Promise(resolve=>{finish=resolve;});
   return id;
  },onAdd:id=>live.add(id),onRemove:id=>live.delete(id)});
 stream.update({x:39000,z:0,vx:50});await tick();
 assert.equal(stream.stats.failed,1);
 assert.equal(live.size,3);
 stream.update({x:42000,z:0});await tick();
 assert(live.has('0_0'));
 now=11000;stream.update({x:42000,z:0});await tick();
 assert(!live.has('0_0'));assert(live.has('3_0'));
 for(let i=4;i<=30;i++){stream.update({x:i*20000,z:0});await tick();}
 assert(stream.stats.peak<=18);
 stream.dispose();finish('30_0');await tick();
 assert.equal(live.size,0);
});

test('worker raster preserves islands and the visual lake bed updates on mask replacement',async()=>{
 const square=r=>[[100-r,100-r],[100+r,100-r],[100+r,100+r],[100-r,100+r]];
 const tile=prepareHydroTile({lakes:[{id:'a',elevation:914,polygons:[{outer:square(80),holes:[square(20)]}]}],rivers:[]},'0_0');
 const waterMasks=new Map([['0_0',tile.mask]]);
 assert.equal(lakeLevel(waterMasks,100,100),null);
 assert.equal(lakeLevel(waterMasks,54,100),914);
 const build=createTerrainGridBuilder({airport:{lon:0,lat:0,waterPolygons:[],elevationM:500,runwayM:10}});
 const input={name:'near',heading:0,lift:0,lon0:54/111320,lat0:-100/111320,lon1:146/111320,lat1:-110/111320,segments:2,tiles:new Map(),heightZoom:13};
 const grid=await build({...input,waterMasks});
 assert.equal(grid.baseHeights[0],411.75);
 assert.equal(grid.baseHeights[1],0);
 assert.equal((await build({...input,waterMasks:new Map()})).baseHeights[0],0);
});

test('regional z10 backup also reaches the terrain grid outside z11 residency',()=>{
 const pixels=new Uint8Array(256*256*4);
 for(let i=0;i<pixels.length;i+=4)pixels[i]=132;
 const cache=new Map([['10/512/512',pixels]]);
 const tiles=gridElevationTiles(cache,{lat0:-.01,lat1:-.04,lon0:.01,lon1:.04,heightZoom:13},{},null);
 assert.equal(sampleElevationTiles(tiles,-.02,.02,13,null),1024);
});

test('regional river strips respect the detailed local channel',()=>{
 const wet=localChannelMask();
 assert(wet(presets.river.x,presets.river.z));
 assert(!wet(5000,5000));
 const geo=riverGeometry({points:[[0,10],[300,10]],width:8},()=>0);
 const count=geo.index.count;
 assert.equal(trimChannel(geo,x=>x<150),count/2);
 assert(geo.index.array.every(i=>geo.attributes.position.getX(i)>=150));
 geo.dispose();
});

test('remote viewer position is over NVE lake 35898 at its published elevation',()=>{
 const {x,z}=presets.upland,id='9_0';
 const data=JSON.parse(gunzipSync(readFileSync('public/scenery/m14/'+id+'.json.gz')));
 const lakes=data.lakes.filter(l=>l.id.startsWith('L35898-'));
 const {mask}=prepareHydroTile({lakes,rivers:[]},id);
 assert.equal(lakeLevel(new Map([[id,mask]]),x,z),768);
});

test('ELVIS mask excludes two predicted tree stems in the Bjorli channel',()=>{
 const id='-1_-1';
 const data=JSON.parse(gunzipSync(readFileSync('public/scenery/m14/'+id+'.json.gz')));
 const tiles=new Map([[id,prepareHydroTile(data,id)]]);
 assert(insideChannel(tiles,-33,-207));
 assert(insideChannel(tiles,-35,-210));
 assert(!insideChannel(tiles,-33,-255));
});
