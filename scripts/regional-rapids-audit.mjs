// Offline ELVIS / alpine DEM sample, independent of browser timing.
// Does not emulate runtime lake masks, terrain morphing or tile residency.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {riverGeometry,fitWideChannel} from '../src/scenery/water/river-water.js';
import {rapidBounds} from '../src/scenery/water/regional-hydro.js';
import {regionalRapids} from '../src/scenery/water/regional-rapids.js';
import {reachIds} from '../src/scenery/bjorli/m16-spine.js';

const cache=new Map(),seen=new Set(reachIds);
function ground(x,z){
 const i=Math.floor(x/8000),j=Math.floor(z/8000),id=i+'_'+j;
 if(!cache.has(id)){
  const file='public/terrain/alpine/'+id+'.png';
  if(cache.size>=24)cache.delete(cache.keys().next().value);
  cache.set(id,existsSync(file)?decodeRgbPng(readFileSync(file)):null);
 }
 const tile=cache.get(id);
 if(!tile)return NaN;
 const col=Math.round(x/10)-i*800,row=Math.round(z/10)-j*800;
 return (tile.out.readUInt16BE(tile.channels*(col+row*tile.width))-1000)/10-583;
}

const sectors=Array.from({length:8},()=>[]);
for(let i=-6;i<6;i++)for(let j=-6;j<6;j++){
 const tile=JSON.parse(gunzipSync(readFileSync('public/scenery/m14/'+i+'_'+j+'.json.gz')));
 for(const river of tile.rivers){
  if(seen.has(river.id))continue;
  seen.add(river.id);
  let farthest=0,sector;
  for(const [x,z] of river.points){
   const d=Math.hypot(x,z);
   if(d>105000||d<=farthest)continue;
   farthest=d;sector=Math.floor((Math.atan2(x,-z)+2*Math.PI)*4/Math.PI)%8;
  }
  if(farthest)sectors[sector].push({river,farthest});
 }
}
for(const [i,sites] of sectors.entries()){
 sites.sort((a,b)=>b.farthest-a.farthest);
 let sample;
 for(const {river} of sites){
  const base=riverGeometry(river,ground,{elvis:true,fitBanks:true});
  if(!base)continue;
  const mesh=fitWideChannel(base,ground,river.width);
  if(!rapidBounds(mesh,583))continue;
  const {water,stones}=regionalRapids(mesh,river.id,583);
  if(!stones)continue;
  const p=stones.attributes.position;
  let range=0;
  for(let k=24;k<p.count;k+=25)range=Math.max(range,Math.hypot(p.getX(k),p.getZ(k)));
  assert.ok(range<=105000);
  assert.ok(water.attributes.color.array.some((v,k)=>k%4===3&&v>.1));
  sample={sector:i*45,reaches:sites.length,id:river.id,width:river.width,rockKm:(range/1000).toFixed(2)};
  break;
 }
 assert.ok(sample,'No steep river found in sector '+i);
 console.log(JSON.stringify(sample));
}
