// Independent comparisons against archived production modules. No network,
// browser, renderer or provider keys needed. Run with node scripts/m3-verify.mjs.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const revisions=['6643ec5','ff52a29','dbe41e0','working'];
const stream='src/scenery/terrain/terrain-stream.js';
const air='src/atmosphere';
const tmp=join(root,'tmp');
mkdirSync(tmp,{recursive:true});

function archive(rev){
 if(rev==='working')return root;
 const data=execFileSync('git',['archive',rev,air,stream],{cwd:root,maxBuffer:16*1024**2});
 const dir=mkdtempSync(join(tmp,'m3-check-'));
 execFileSync('tar',['-xf','-','-C',dir],{input:data});
 return dir;
}

async function checkWind(load){
 const {decodeWeather}=await load(air+'/weather-import.js');
 const {setImportedAtmosphere}=await load(air+'/atmosphere-profile.js');
 const {createSoaringWeather}=await load(air+'/soaring-weather.js');
 // Only the surface vector is from ENML 180720Z 09006KT, 2026-07-18,
 // https://tgftp.nws.noaa.gov/data/observations/metar/stations/ENML.TXT
 // (rolling report). Synthetic upper wind, flat terrain, no spatial blending.
 // This tests vector transfer, not skill in forecasting actual conditions.
 const knots=1852/3600;
 const cases=[];
 for(const layers of [1,2]){
  const hourly={
   time:[Date.parse('2026-07-18T07:00:00Z')/1000],
   wind_speed_10m:[6],wind_direction_10m:[90],temperature_2m:[15],dew_point_2m:[8],
   cloud_cover:[20],cloud_cover_low:[20],cloud_cover_mid:[0],cloud_cover_high:[0],visibility:[10000]
  };
  if(layers===2)Object.assign(hourly,{
   wind_speed_900hPa:[12],wind_direction_900hPa:[0],geopotential_height_900hPa:[583+80]
  });
  const snapshot=decodeWeather({hourly},{mode:'historical',date:'2026-07-18',hour:7,elevation:583});
  setImportedAtmosphere(snapshot.profile);
  const model=createSoaringWeather({height:()=>0});
  model.configure({atmosphere:'imported',windMps:snapshot.wind*.514444,windFrom:snapshot.direction,turbulence:0,terrainFlow:false});
  for(const height of layers===1?[10]:[10,45,80]){
   const {x,z}=model.ridgeAt({x:0,y:height,z:0}).w;
   const fraction=(height-10)/70;
   const errorMps=Math.hypot(x+6*knots*(1-fraction),z-12*knots*fraction);
   cases.push({layers,height,x,z,errorMps});
  }
 }
 return cases;
}

async function checkStream(load){
 const {createTerrainStream}=await load(stream);
 // Exercise the default budget, demanding distinct 256px tiles and holding
 // the first reader past eviction. Count close() calls, not GC or GPU bytes.
 const images=[];
 let closes=0;
 const cache=createTerrainStream({load:async url=>{
  const image={width:256,height:256,closed:false,close(){
   assert.equal(this.closed,false,'duplicate close '+url);
   this.closed=true;
   closes++;
  }};
  images.push(image);
  return image;
 }});
 const read=(url,fn)=>cache.withImage?cache.withImage(url,fn):cache.load(url).then(fn);
 const gate=Promise.withResolvers();
 const held=read('0',async image=>{
  await gate.promise;
  assert.equal(image.closed,false,'closed during read');
 });
 for(let i=0;i<2048;i++){
  await read(String(i),image=>assert.equal(image.closed,false));
 }
 const whileHeld=closes;
 gate.resolve();
 await held;
 const beforeDispose=closes;
 const {decoded,evictions}=cache.stats;
 cache.dispose();
 assert.equal(images.length,2048);
 assert.equal(decoded,192);
 assert.equal(evictions,images.length-decoded);
 return {loaded:images.length,decoded,evictions,whileHeld,beforeDispose,afterDispose:closes};
}

const results=[];
for(const rev of revisions){
 const dir=archive(rev);
 const load=file=>import(pathToFileURL(join(dir,file)));
 try{
  results.push({rev,wind:await checkWind(load),bitmaps:await checkStream(load)});
 }finally{
  if(dir!==root)rmSync(dir,{recursive:true,force:true});
 }
}
console.log(JSON.stringify(results,null,2));
const {wind,bitmaps}=results.at(-1);
for(const row of wind)assert.ok(row.errorMps<1e-5,'wind transfer '+JSON.stringify(row));
assert.equal(bitmaps.whileHeld,bitmaps.evictions-1);
assert.equal(bitmaps.beforeDispose,bitmaps.evictions);
assert.equal(bitmaps.afterDispose,bitmaps.loaded);
