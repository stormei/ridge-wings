// Evaluate air along the recorded M27 still-air trajectory. No feedback to the FDM.
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {bjorliAirSurface} from '../src/atmosphere/bjorli-air-surface.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';

const track=JSON.parse(readFileSync('tmp/m27/glide.json'));
assert.ok(Math.hypot(track.at(-1)[0],track.at(-1)[2])>=104900);
// Omit the airport overlay and any streamed fallback to isolate the atlas.
const terrain={frame:{toSceneY:h=>h===null?null:h-583},atmosphereMsl:()=>null};
const regionalTerrain=bjorliAirSurface(terrain,inflateSync(readFileSync('public/terrain/bjorli-air.bin')));
const keys=['thermal','ridge','wave','rotor','valleyEast','valleyNorth','street','up'];
for(const [preset,atmosphere,windMps,cover] of [['streets','fair',9.26,.62],['wave','stable',11.32,.12]]){
 const w=createSoaringWeather({terrain});
 w.configure({atmosphere,windMps,cover,windFrom:260,terrainFlow:true,regionalTerrain,
  turbulence:0,ridge:preset==='streets'?1.2:1,sun:{x:.1,y:.8,z:.59}});
 const flight=[],low=[];
 let cloudy=0;
 for(const [index,[x,y,z]] of track.entries()){
  w.setTime(index*2);
  const ground=regionalTerrain.atmosphereMsl(x,z);
  assert.ok(Number.isFinite(ground));
  const p={x,y,z};
  const caps=w.cloudSources(p);
  if(caps.some(c=>c.cloud>0))cloudy++;
  flight.push(w.sample(p));
  low.push(w.sample({x,y:ground-583+250,z},false));
 }
 for(const [level,rows] of [['track',flight],['250m AGL',low]]){
  const range={};
  for(const key of keys){
   const values=rows.map(r=>r[key]);
   assert.ok(values.every(Number.isFinite),key);
   range[key]=[Math.min(...values),Math.max(...values)].map(x=>+x.toFixed(2));
  }
  console.log(preset,level,rows.length,range);
 }
 const stats=w.stats();
 assert.ok(stats.thermalSites<=1024&&stats.cachedTerrainCells<=1024);
 console.log('samples with nearby condensation',cloudy,'cached sites',stats.thermalSites);
}
