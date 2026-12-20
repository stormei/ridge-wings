import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegionalElevation} from '../src/scenery/terrain/regional-elevation.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {fractionalTile,sampleElevationTiles} from '../src/scenery/terrain/terrain-grid-source.js';
import {prepareHydroTile} from '../src/scenery/water/hydro-tile.js';

const airport={lat:62.235,lon:8.245278,elevationM:575,runwayM:1000,waterPolygons:[]};
const eastScale=111320*Math.cos(airport.lat*Math.PI/180);
test('westbound forecast is private until horizon crossing, bounded on turns and cleared on stop',async()=>{
 const cache=new Map(),data=new Uint8Array(4);
 const r=createRegionalElevation({airport,cache,imageData:async()=>data,loadTerrainTile:async(x,y,z)=>{
  cache.set([z,x,y].join('/'),await r.read(z,x,y));
  return {removeFromParent(){},geometry:{dispose(){}}};
 }});
 const tick=()=>new Promise(done=>setImmediate(done));
 r.start();
 const boundary=(535*360/1024-180-airport.lon)*eastScale;
 await r.update(boundary+500,0,-25,0);
 await tick();
 assert.equal(r.stats.forecast,11);
 assert.equal(cache.size,146);
 assert.ok(![...cache.keys()].some(k=>k.startsWith('10/529/')));
 await r.update(boundary-500,0,-25,0);
 await tick();
 assert.equal(r.stats.forecastHits,11);
 assert.equal(r.stats.forecast,0);
 await r.update(boundary-500,0,500,-500);
 await tick();
 assert.equal(r.stats.forecast,21);
 assert.equal(cache.size,146);
 await r.update(boundary-500,0,NaN,0);
 assert.equal(r.stats.forecast,0);
 r.dispose();
 assert.equal(cache.size,0);
});

test('fjord terrain clears zero DEM at Åndalsnes without lifting mapped beds or changing source heights',async()=>{
 const lat=62.565,lon=7.69;
 const {x,y}=fractionalTile(lat,lon,13);
 const pixels=new Uint8Array(256*256*4);
 for(let i=0;i<pixels.length;i+=4)pixels[i]=128;
 const tiles=new Map([['13/'+Math.floor(x)+'/'+Math.floor(y),pixels]]);
 const input={name:'near',lon0:lon,lon1:lon+.00001,lat0:lat,lat1:lat-.00001,heading:0,lift:0,heightZoom:13,segments:1,tiles};
 const build=createTerrainGridBuilder({airport,coast:true});
 assert.equal((await build(input)).baseHeights[0],1.5-airport.elevationM);
 assert.equal((await createTerrainGridBuilder({airport})(input)).baseHeights[0],-airport.elevationM);
 const east=(lon-airport.lon)*eastScale,south=(airport.lat-lat)*111320;
 const id=Math.floor(east/20000)+'_'+Math.floor(south/20000);
 const outer=[[east-20,south-20],[east+20,south-20],[east+20,south+20],[east-20,south+20]];
 const {mask}=prepareHydroTile({lakes:[{id:'a',elevation:3,polygons:[{outer,holes:[]}]}],rivers:[]},id);
 assert.equal((await build({...input,waterMasks:new Map([[id,mask]])})).baseHeights[0],.75-airport.elevationM);
 assert.equal(sampleElevationTiles(tiles,lat,lon,13,null),0);
});

import {horizonCover} from '../src/scenery/terrain/terrain-clipmap.js';
test('horizon follows the largest resident photograph at the new camera during distant jumps',()=>{
 const ring=(x,r)=>({bounds:{minX:x-r,maxX:x+r,minZ:-r,maxZ:r}});
 const rings=[ring(0,200),ring(0,1200),ring(-50000,20000)];
 assert.equal(horizonCover(rings,0,0),rings[1].bounds);
 assert.equal(horizonCover(rings,-50000,0),rings[2].bounds);
 assert.equal(horizonCover(rings,10000,0),rings[2].bounds);
});
