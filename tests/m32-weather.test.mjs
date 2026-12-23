import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {cellKeys,createWeatherCache,mergeForecast} from '../src/server/weather/cache.js';
import {createReports} from '../src/server/norway-observations.js';
import {catalog,readDAP,regionalPack,windFromGrid} from '../src/server/weather/meps.js';
import {decodeHour,fetchWeather,fetchRegionalWeather} from '../src/atmosphere/weather-import.js';
import {parseReports} from '../src/atmosphere/live-weather.js';

const t=Date.UTC(2026,11,21,6);
const site={lat:62.235,lon:8.245278,elevationM:583};
const run='mepslatest/meps_det_2_5km_20261221T06Z.ncml';
const hour=3600000;
const response=data=>({ok:true,json:async()=>data});
function model(){
 const n=29*29;
 const a=(size,value)=>new Float64Array(size).fill(value);
 const lat=[],lon=[];
 for(let j=-14;j<=14;j++)for(let i=-14;i<=14;i++){
  lat.push(62.235+j*12500/111320);
  lon.push(8.245278+i*12500/(111320*Math.cos(62.235*Math.PI/180)));
 }
 const fields={latitude:lat,longitude:lon,time:[t/1000,t/1000+3600],ap:a(65,0),b:Array.from({length:65},(_,i)=>.998-(64-i)*.014)};
 for(const [k,v] of Object.entries({surface_geopotential:583*9.80665,air_temperature_2m:280,relative_humidity_2m:.8,
  air_pressure_at_sea_level:101000,surface_air_pressure:94000,wind_speed:5.14444,wind_direction:200,visibility_in_air:30000,
  atmosphere_boundary_layer_thickness:1700,cloud_area_fraction:.75,low_type_cloud_area_fraction:.25,
  medium_type_cloud_area_fraction:.5,high_type_cloud_area_fraction:.1,surface_downwelling_shortwave_flux_in_air:340,rainfall_amount:.2}))fields[k]=a(2*n,v);
 for(const [k,v] of Object.entries({air_temperature_ml:268,specific_humidity_ml:.002,x_wind_ml:3,y_wind_ml:4}))fields[k]=a(30*n,v);
 return fields;
}
test('DAP2 reads big-endian arrays and rejects truncation',()=>{
 const header=Buffer.from('Dataset {\n Float32 x[x = 2];\n} example;\nData:\n');
 const b=Buffer.alloc(16);
 b.writeUInt32BE(2);b.writeUInt32BE(2,4);b.writeFloatBE(-2,8);b.writeFloatBE(1.5,12);
 assert.deepEqual([...readDAP(Buffer.concat([header,b])).x],[-2,1.5]);
 assert.throws(()=>readDAP(Buffer.concat([header,b.subarray(0,15)])),/Truncated/);
});
test('grid wind rotation reproduces the archive wind convention and the decoder preserves vertical structure',()=>{
 const {x,z}=windFromGrid(.92252827,1.6664867,8.293442);
 const from=(Math.atan2(-x,z)*180/Math.PI+360)%360;
 assert.ok(Math.abs(from-202.96933)<.05);
 const fields=model(),cells=regionalPack(fields);
 assert.equal(Object.keys(cells).length,169);
 const s=decodeHour(cells['0,0'],0,583,'live');
 assert.equal(s.wind,10);assert.equal(s.cover,25);assert.equal(s.midCover,50);
 assert.equal(s.highCover,10);assert.equal(s.profile.pressureHpa,1010);
 assert.equal(s.profile.radiation,340);assert.equal(s.profile.temperature,6.85);
 assert.equal(s.profile.inversion,1700);
 assert.equal(s.visibility,30);assert.equal(s.rainMm,.2);
 assert.ok(s.profile.sounding.at(-1).height>5000);
 assert.ok(s.profile.windLayers.length>=12);
 fields.x_wind_ml.fill(9.96921e36);
 assert.throws(()=>regionalPack(fields),/Invalid MEPS/);
});
test('concurrent players share one upstream run, disk restart and stale fallback are bounded',async tctx=>{
 const dir=await mkdtemp(join(tmpdir(),'ridge-m32-'));
 tctx.after(()=>rm(dir,{recursive:true,force:true}));
 let clock=t+hour,requests=0,fail=false;
 const options={dir,now:()=>clock,log:()=>{},fetcher:async url=>{
  requests++;
  if(fail)throw Error('offline');
  return url===catalog?{ok:true,text:()=>'<dataset urlPath="'+run+'"/>'}:{ok:true,arrayBuffer:()=>new ArrayBuffer(0)};
 },decode:()=>{
  const cells=regionalPack(model());
  for(const cell of Object.values(cells))cell.hourly.time=Array.from({length:31},(_,i)=>(t+hour*i)/1000);
  return cells;
 }};
 const app=createWeatherCache(options);
 const players=await Promise.all(Array.from({length:100},()=>app.read(['0,0'])));
 assert.equal(requests,2);assert.ok(players.every(v=>!v.stale&&v.run===run));
 const restart=createWeatherCache(options);
 assert.equal((await restart.read(['1,0'])).columns.length,1);
 assert.equal(requests,2);
 clock+=hour;
 const renewed=await restart.warm({waitForRefresh:true});
 assert.equal(renewed.checked,clock);
 assert.equal((await restart.read(['0,0'])).stale,false);
 fail=true;clock+=hour;await restart.read(['0,0']);
 await restart.warm({waitForRefresh:true});
 assert.equal((await restart.read(['0,0'])).stale,true);
 assert.equal(requests,4);
 clock+=32*hour;await assert.rejects(restart.read(['0,0']),/No valid/);
});
test('weather keys and model rollovers are bounded',()=>{
 assert.deepEqual(cellKeys('-6,6;0,0'),['-6,6','0,0']);
 for(const k of ['7,0','1,0;1,0','https://example.org','/etc','0,0;'])assert.throws(()=>cellKeys(k));
 const old={hourly:{time:[0,1,2],wind:[10,20,30]}},next={hourly:{time:[2,3],wind:[70,80]}};
 assert.deepEqual(mergeForecast(old,next).hourly,{time:[0,1,2,3],wind:[10,20,70,80]});
});
test('Frost observations are shared and optional, with no browser credentials',async()=>{
 assert.equal((await createReports({clientId:''})()).status,'unconfigured');
 let calls=0;
 const reports=createReports({clientId:'fixture',now:()=>t,fetcher:async(url,o)=>{
  calls++;assert.ok(o.headers.Authorization.startsWith('Basic '));
  return response({data:url.pathname.includes('sources')?[{id:'SN1',wmoId:'1230',geometry:{coordinates:[8.2,62.2]},masl:579}]:
   [{sourceId:'SN1:0',referenceTime:new Date(t).toISOString(),observations:[{elementId:'wind_speed',value:4},{elementId:'wind_from_direction',value:270},{elementId:'air_temperature',value:4},{elementId:'relative_humidity',value:80}]}]});
 }});
 const [result]=await Promise.all([reports(),reports()]);
 const [r]=parseReports(result);
 assert.equal(calls,2);assert.equal(r.id,'01230');assert.equal(r.x,4);
 assert.ok(r.dewPoint<4);assert.ok(!JSON.stringify(result).includes('fixture'));
});
test('Bjorli snapshots share the same request with surrounding wind columns',async()=>{
 const cells=regionalPack(model());
 let requests=0;
 const options={now:t,fetcher:async url=>{
  assert.ok(url.startsWith('/api/weather/forecast?'));requests++;
  return response({columns:Object.values(cells).slice(0,5)});
 }};
 const s=await fetchWeather(site,'live',null,12,options);
 const regions=await fetchRegionalWeather(site,'live',null,12,options);
 assert.equal(regions.length,4);assert.equal(requests,1);
 assert.equal(s.provider,'MET Norway MEPS');assert.equal(s.localHour,7);
});

test('outside the commercial region no legacy API call is made',async()=>{
 await assert.rejects(fetchWeather({lat:47,lon:9},'live',null,12,{fetcher:()=>assert.fail('unexpected upstream request')}),/Outside/);
});
test('standalone handler supports warmup and rejects unbounded requests before touching the cache',async()=>{
 const {weatherService}=await import('../src/server/weather/service.js');
 const service=weatherService({cache:{prepareDay:async()=>true,read:()=>assert.fail('invalid request reached cache')}});
 assert.equal(await service.prepareDay(),true);
 for(const url of ['/api/weather/forecast?cells=100,1','/api/weather/forecast?cells=1,0&date=bad']){
  let code;
  await service.handle({method:'GET',url},{setHeader(){},writeHead(c){code=c;return this;},end(){}});
  assert.equal(code,400);
 }
});

test('Frost filters poor quality and non-standard height, accepts calm winds and expires failed refreshes',async()=>{
 let clock=t,fail=false;
 const reports=createReports({clientId:'fixture',now:()=>clock,history:true,fetcher:async url=>{
  if(url.pathname.includes('sources'))return response({data:[{id:'SN1',wmoId:1230,geometry:{coordinates:[8.2,62.2]},masl:579}]});
  assert.ok(url.searchParams.get('referencetime').includes('/'));
  assert.equal(url.searchParams.get('qualities'),'0,1,2,3,4');
  if(fail)return {ok:false,status:401};
  return response({data:[{sourceId:'SN1:0',referenceTime:new Date(t).toISOString(),observations:[
   {elementId:'wind_speed',value:0},{elementId:'air_temperature',value:5,qualityCode:4},
   {elementId:'air_temperature',value:55,qualityCode:6},
   {elementId:'air_temperature',value:27,level:{levelType:'height_above_ground',value:25}}
  ]}]});
 }});
 const fresh=await reports();
 assert.equal(fresh.status,'ok');assert.equal(fresh.reports[0].temperature,5);
 assert.equal(fresh.reports[0].direction,0);
 fail=true;clock+=600000;
 const retained=await reports();assert.equal(retained.status,'unauthorized');assert.equal(retained.reports.length,1);
 clock+=10800000;assert.equal((await reports()).reports.length,0);
});

test('comparison uses the latest available report at closest approach, rejects future and distant reports',async()=>{
 const {compareStations}=await import('../scripts/m32-observation-comparison.mjs');
 const station={id:'01230',lat:62.23,lon:8.24,elevation:600,time:t,x:1,z:0,temperature:3};
 const rows=compareStations([{timestamp:t,lat:62.23,lon:8.24}],[
  station,{...station,time:t+1000,temperature:30},{...station,id:'far',lat:65},
  {...station,id:'old',time:t-46*60000}
 ],r=>{
  assert.equal(r,station);
  return {profile:{temperature:2.35,windLayers:[{x:-1,z:0}]},elevation:700};
 });
 assert.equal(rows.rows.length,1);assert.equal(rows.temperatureC.meanAbsoluteError,0);
 assert.equal(rows.speedMps.meanAbsoluteError,0);assert.equal(rows.vectorMps.meanAbsoluteError,2);
});
