import test from 'node:test';
import assert from 'node:assert/strict';
import {createRouteWeather,parseReports,routeStart} from '../src/atmosphere/live-weather.js';
import {setImportedAtmosphere,importedFlightAtmosphere,atmosphericCloudLayer} from '../src/atmosphere/atmosphere-profile.js';

const t=Date.UTC(2026,5,19,10),site={lat:62.235,lon:8.245278,elevationM:583},origin={x:0,z:0};
function fixture(reports={}){
 const state={now:t,requests:[],reports:0};
 const session=createRouteWeather(site,{now:()=>state.now,fetcher:async url=>{
  if(typeof url==='string'){
   state.reports++;
   return {ok:true,json:()=>reports};
  }
  const coords=url.searchParams.get('cells').split(';').map(k=>8.245278+Number(k.split(',')[0])*.48);
  state.requests.push(coords.length);
  if(state.offline)return {ok:false,status:503};
  return {ok:true,json:()=>({run:"fixture",columns:coords.map(lon=>({elevation:10,hourly:{
   time:[t/1000,t/1000+3600],temperature_2m:[12,16],dew_point_2m:[8,10],
   wind_speed_10m:[12,12],wind_direction_10m:[350,10],pressure_msl:[1000,1010],
   cloud_cover_low:lon>8.3?[40,80]:[0,40],cloud_cover:[80,80],cloud_cover_mid:[10,20],
   cloud_cover_high:[0,5],shortwave_radiation:[100,300],visibility:[40000,50000],
   geopotential_height_850hPa:[1500,1500],temperature_850hPa:[2,2],
   wind_speed_850hPa:[22,22],wind_direction_850hPa:[90,90]
  }}))})};
 }});
 return {...session,state};
}
test('Norwegian civil time honors season, date rollover and skipped hours',()=>{
 assert.equal(routeStart(t,12),t);
 assert.equal(routeStart(Date.UTC(2026,11,20,23,30),12),Date.UTC(2026,11,21,11));
 assert.throws(()=>routeStart(Date.UTC(2026,2,29,10),2));
 assert.throws(()=>routeStart(t,24));
});
test('interpolates hourly vectors through north, moving clouds and pressure heights in airport datum',async()=>{
 const w=fixture();await w.refresh(origin);
 const s=w.sample({x:12500,z:0},t+1800000);
 assert.equal(s.cover,40);assert.equal(s.profile.radiation,200);
 assert.ok(Math.min(s.direction,360-s.direction)<.01);
 assert.equal(s.profile.windLayers.at(-1).height,1500-583);
 assert.equal(s.profile.windLayers[0].height,20-583);
 setImportedAtmosphere(s.profile);
 assert.ok(atmosphericCloudLayer('imported',4000).base<200);
 assert.ok(Number.isFinite(importedFlightAtmosphere(-500,583).deltaRankine));
 assert.throws(()=>w.sample(origin,t+3600001),/outside/);
});
test('station units, signed temperature, missing wind, age and future suppression',async()=>{
 const synop='01230,2026,06,19,10,00,AAXX 19101 01230 06/// /0203 11029 21038 333 10007';
 const metar=[{icaoId:'ENML',lat:62.74,lon:7.26,elev:3,obsTime:t/1000,wdir:270,wspd:10,clouds:[{cover:'BKN',base:2600}]}];
 const [b,m]=parseReports({synop,metar});
 assert.ok(Math.abs(b.temperature+2.9)<1e-6);assert.equal(m.cover,75);
 assert.equal(m.x,5.14444);assert.ok(Math.abs(Math.hypot(b.x,b.z)-3)<1e-6);
 assert.equal(parseReports({synop:synop.replace('/0203','/////')})[0].x,undefined);
 const w=fixture({synop,metar});await w.refresh(origin);
 assert.equal(w.sample(origin,t).stations.length,1);
 assert.equal(w.sample(origin,t+1800000).stations.length,0);
 w.state.now=t+181*60000;assert.equal(w.sample(origin,t).stations.length,0);
 const future=fixture({synop:synop.replace(',10,00,',',10,01,')});await future.refresh(origin);
 assert.equal(future.sample(origin,t).stations.length,0);
});
test('coalesces, prefetches one row, refreshes reports separately and holds stale forecasts with backoff',async()=>{
 const w=fixture();await Promise.all([w.refresh(origin),w.refresh(origin)]);
 await w.refresh({x:13000,z:0});
 w.state.now+=600000;await w.refresh(origin);
 assert.deepEqual(w.state.requests,[25,5]);assert.equal(w.state.reports,2);
 w.state.now+=1200000;w.state.offline=true;
 await assert.rejects(w.refresh(origin),/503/);await w.refresh(origin);
 assert.equal(w.sample(origin,t).stale,true);assert.equal(w.state.requests.length,3);
 w.state.now+=120000;w.state.offline=false;await w.refresh(origin);
 assert.equal(w.sample(origin,t).stale,false);
});

test('a one-hour Bjorli–Molde traverse feeds the regional soaring model every 15 flight seconds',async()=>{
 const {inflateSync}=await import('node:zlib');
 const {readFileSync}=await import('node:fs');
 const {bjorliAirSurface}=await import('../src/atmosphere/bjorli-air-surface.js');
 const {createSoaringWeather}=await import('../src/atmosphere/soaring-weather.js');
 const terrain={frame:{toSceneY:h=>h===null?null:h-583},atmosphereMsl:()=>null};
 const regionalTerrain=bjorliAirSurface(terrain,inflateSync(readFileSync(new URL('../public/terrain/bjorli-air.bin',import.meta.url))));
 const model=createSoaringWeather({terrain,isWater:()=>false});
 const w=fixture();
 let last;
 for(let sec=0;sec<=3600;sec+=15){
  const p={x:-50500*sec/3600,z:-56800*sec/3600,y:1550};
  w.state.now=t+sec*1000;
  await w.refresh(p);
  const s=w.sample(p,w.state.now);
  setImportedAtmosphere(s.profile);
  model.configure({regionalTerrain,atmosphere:'imported',terrainFlow:true,windMps:s.wind*.514444,
   windFrom:s.direction,hourOfDay:s.localHour,cover:s.cover/100,turbulence:.25,sun:{x:0,y:.8,z:.6}});
  model.setTime(sec);
  const a=model.sample(p);
  for(const field of ['thermal','wave','up','east','north','agl'])assert.ok(Number.isFinite(a[field]),field+' at '+sec);
  last=s;
 }
 assert.equal(last.localHour,13);
 assert.ok(Math.abs(last.lat-62.745)<.001&&Math.abs(last.lon-7.27)<.01);
 assert.ok(w.state.requests.length<12);
});

test('a distant deck stays fixed across a grid shift and arrives overhead as the aircraft crosses',async()=>{
 const {frontValue,frontSize}=await import('../src/atmosphere/weather-grid.js');
 const {packWeatherFronts}=await import('../src/rendering/clouds/weather-fronts.js');
 const w=fixture();
 await w.refresh(origin);
 const first=w.sample(origin,t),map=first.profile.fronts;
 assert.equal(first.cover,0);
 assert.equal(frontValue(map,25000,0,'low'),.4);
 const texture=packWeatherFronts(map);
 assert.equal(texture.low,.4);
 assert.equal(texture.pixels.length,frontSize**2*8);
 for(let i=0;i<map.points.length;i++){
  const offset=4*(frontSize**2+i),data=texture.pixels;
  const base=data[offset]*256+data[offset+1]-1024;
  const depth=data[offset+2]*256+data[offset+3];
  assert.equal(base,Math.round(map.points[i].base));
  assert.equal(depth,Math.round(map.points[i].depth));
  assert.ok(base>=texture.base&&base+depth<=texture.base+texture.depth);
 }
 const crossing={x:13000,z:0};
 const held=w.sample(crossing,t);
 assert.equal(held.profile.fronts,map);
 await w.refresh(crossing);
 const shifted=w.sample(crossing,t);
 assert.equal(shifted.profile.fronts.x,map.x+25000);
 assert.ok(Math.abs(shifted.cover-held.cover)<1e-8);
 assert.equal(w.sample({x:25000,z:0},t).cover,40);
 assert.equal(w.sample({x:25000,z:0},t+3600000).cover,80);
});

test('asynchronous measurements retain wind and leave-one-station-out scoring removes all its observations',async()=>{
 const r={id:'01230',time:t,lat:site.lat,lon:site.lon,elevation:10};
 const w=fixture({status:'ok',reports:[{...r,temperature:4},{...r,time:t-60000,direction:90,speed:5}]});
 await w.refresh(origin);
 const s=w.sample(origin,t);
 assert.equal(s.profile.temperature,4);assert.equal(s.profile.windLayers[0].x,-5);
 assert.equal(s.stations.length,1);
 const held=w.sampleSurface(origin,t,'01230');
 assert.equal(held.profile.temperature,12);assert.equal(held.stations.length,0);
 assert.equal(held.wind,12);
});
