// Opt-in accelerated WASM flight. Acquisition uses real time, the aircraft
// and all interpolated conditions use elapsed 120 Hz simulation time.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {thermalPilot,successfulClimb} from './m33-thermal-pilot.mjs';
import {replayDay} from './m33-replay.mjs';
import {glide} from './m27-cross-country.mjs';
import {field,regionalTerrain} from './m28-field.mjs';
import {createReports} from '../src/server/norway-observations.js';
import {createWeatherCache,cellKeys} from '../src/server/weather/cache.js';
import {frontValue} from '../src/atmosphere/weather-grid.js';
import {compareStations} from './m32-observation-comparison.mjs';
import {createRouteWeather,parseReports} from '../src/atmosphere/live-weather.js';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
import {setImportedAtmosphere,importedFlightAtmosphere,atmosphericCloudLayer} from '../src/atmosphere/atmosphere-profile.js';
import {flightStepSeconds as dt} from '../src/simulation/flight-clock.js';
import {createThermalWingLift,thermalWingLiftSlopes,sampleWingAir,thermalRollProperty} from '../src/flight/thermal-wing-lift.js';

const site={lat:62.235,lon:8.245278,elevationM:583};
const destination={x:(7.267617-site.lon)*111320*Math.cos(site.lat*Math.PI/180),z:(site.lat-62.745594)*111320};
const course=Math.atan2(destination.x,-destination.z);
const circling=process.argv.includes('--circle');
// Evening MEPS replay for cloud inspection. The noon Frost fixture
// does not cover this window. Use only the archived forecast.
const evening=process.argv.includes('--evening');
const day=process.argv.find(s=>s.startsWith('--day='))?.slice(6)??'06-11';
assert(['06-04','05-24','06-11'].includes(day));
const startMsl=evening?3050:circling?Number(process.argv.find(s=>s.startsWith('--msl='))?.slice(6)??2100):process.argv.includes('--high')?4300:process.argv.includes('--low')?2200:2600;
const strong=process.argv.includes('--strong-frost');
const archiveDate=circling?'2026-'+day:'2026-06-04',acquired=Date.parse(archiveDate+'T10:45:00Z');
const archived=strong||circling||evening;
const replay=strong||circling||process.argv.includes('--compare-frost'),reference=process.argv.includes('--compare-reference');
assert(!(circling&&strong||replay&&reference),'Select one replay mode');
const comparison=replay||reference;
const m42=process.argv.includes("--m42");
const m41=m42||process.argv.includes('--m41');
const m40=m41||process.argv.includes('--m40');
if(m40)assert(circling&&!evening,'M40 uses the daytime circling route');
const m39=m40||process.argv.includes('--m39');
const m38=m39||process.argv.includes('--m38');
if(evening)assert(!comparison&&!strong&&!circling,'Use --evening alone');
const captureSky=evening||circling&&(m38||process.argv.includes('--m36'));
const sky=[];
const dir=evening?'tmp/m39/low-sun/route':captureSky?(m42?'tmp/m42/finish/route-':m41?'tmp/m41/finish/route-':m40?'tmp/m40/finish/route-':m39?'tmp/m39/route-':m38?'tmp/m38/route-':'tmp/m36/route-')+day+'-'+startMsl:circling?'tmp/m33/circle-'+day+'-'+startMsl:strong?'tmp/m33/strong-flight-'+startMsl:comparison?'tmp/m32/'+(replay?'frost':'reference')+'-flight':'tmp/m31-flight-'+startMsl;
mkdirSync(dir,{recursive:true});
let requests=0;
const reports=createReports({history:replay,now:strong?()=>acquired:Date.now}),cache=createWeatherCache();
async function archive(){
 try{return await cache.read(['0,0'],archiveDate);}
 catch(error){
  if(error.code!=='ENOENT')throw error;
  await cache.archive(archiveDate);
  return cache.read(['0,0'],archiveDate);
 }
}
// Accelerated comparisons can finish before a background refresh completes.
const historical=circling?await replayDay(day):null;
const forecast=archived?await archive():await cache.warm({waitForRefresh:replay});
const dataset=evening?{reports:[],status:'unavailable'}:circling?historical.data:reference?{synop:readFileSync('tmp/m32/check-synop','utf8'),metar:JSON.parse(readFileSync('tmp/m32/enml.json'))}
 :replay?await reports():null;
const stations=dataset?parseReports(dataset):[];
if(comparison&&!stations.length)throw Error('No observations for comparison: '+dataset.status);
const startArg=process.argv.find(a=>a.startsWith('--utc='));
const start=evening?Date.parse(archiveDate+'T19:42:00Z'):circling?Date.parse(archiveDate+(day==='06-04'?'T10:00:00Z':'T12:00:00Z')):strong?acquired-45*60000:startArg?Date.parse(startArg.slice(6)):Date.now()-(comparison?45:0)*60000;
assert(Number.isFinite(start)&&(!comparison||start<=Date.now()-40*60000),'Use a completed 40-minute weather window');
let clock=start;
const session=createRouteWeather(site,{groundMsl:(x,z)=>regionalTerrain.atmosphereMsl(x,z),now:comparison||evening?()=>clock:Date.now,fetcher:async url=>{
 if(typeof url==='string')return {ok:true,json:dataset?()=>dataset:reports};
 requests++;
 return {ok:true,json:()=>cache.read(cellKeys(url.searchParams.get('cells')),archived?archiveDate:undefined)};
}});
const w=field({atmosphere:'imported'});
const wings=createThermalWingLift(p=>w.sample(p,false).up,thermalWingLiftSlopes.as33,{as33:true});
const samples=[];
const peakMps={wave:0,thermal:0,ridge:0,valley:0,horizontal:0};
let valleyProbePeak=0;
const extrema={wave:[0,0],thermal:[0,0],ridge:[0,0]};
let base,wind,target,next=0,cloud=0;
async function updateWeather(p){
 clock=start+p.time*1000;
 try{await session.refresh(p);}catch(error){console.warn(error.message);}
 const timestamp=start+p.time*1000,s=session.sample(p,timestamp);
 if(captureSky)sky.push({time:p.time,weather:s});
 const map=s.profile.fronts;
 assert(map&&map.points.every(v=>Number.isFinite(v.depth)));
 setImportedAtmosphere(s.profile);
 base=atmosphericCloudLayer('imported',4000).base;
 w.configure({windFrom:s.direction,windMps:s.wind*.514444,cover:s.cover/100,cloudBase:base,
  hourOfDay:s.localHour,sun:solarDirection(new Date(timestamp),s.lat,s.lon)});
 if(strong){
  // A separate low-level diagnostic, never injected into the aircraft.
  const y=regionalTerrain.atmosphereMsl(p.x,p.z)-site.elevationM+100;
  const v=w.ridgeAt({x:p.x,y,z:p.z}).valley;
  if(v)valleyProbePeak=Math.max(valleyProbePeak,Math.hypot(v.x,v.z));
 }
 const deckBase=583+frontValue(map,p.x,p.z,'base');
 const deckTop=deckBase+frontValue(map,p.x,p.z,'depth');
 const low=map.points.map(c=>c.low*100);
 samples.push({...p,timestamp,temperature:s.profile.temperature,modelGround:s.elevation,deckBase,deckTop,lat:s.lat,lon:s.lon,wind:s.wind,direction:s.direction,low:s.cover,mid:s.midCover,high:s.highCover,
  stations:s.stations,stale:s.stale,spread:Math.max(...low)-Math.min(...low)});
 if(samples.length%30===1)console.log('elapsed, position, local cover, stations',p.time,s.lat,s.lon,s.cover,s.stations);
}
function air({time,x,y,z,set,get}){
 const p={x,y,z};
 w.setTime(time);
 if(time>=next){
  if(time>=cloud){w.cloudSources({x,y:base,z});cloud=time+.5;}
  const a=importedFlightAtmosphere(y,583);
  set('atmosphere/delta-T',a.deltaRankine);set('atmosphere/P-sl-psf',a.pressurePsf);
  target=w.sample(p);sampleWingAir(wings,p,get);
  next=time+.1;
  const row=samples.at(-1);
  for(const k of ['wave','thermal','ridge']){
   peakMps[k]=Math.max(peakMps[k],Math.abs(target[k]));
   extrema[k][0]=Math.min(extrema[k][0],target[k]);
   extrema[k][1]=Math.max(extrema[k][1],target[k]);
  }
  peakMps.valley=Math.max(peakMps.valley,Math.hypot(target.valleyEast,target.valleyNorth));
  peakMps.horizontal=Math.max(peakMps.horizontal,Math.hypot(target.east,target.north));
  row.altitude=y+583;row.east=target.east;row.north=target.north;row.up=target.up;
  for(const k of ['wave','thermal','ridge','rotorUp','valleyEast','valleyNorth'])row[k]=target[k];
  row.agl=target.agl;
 }
 wind??={east:0,north:0,up:0};
 for(const k of ['east','north','up'])wind[k]+=(target[k]-wind[k])*-Math.expm1(-dt/.25);
 set('atmosphere/wind-east-fps',wind.east/.3048);
 set('atmosphere/wind-north-fps',wind.north/.3048);
 set('atmosphere/wind-down-fps',-wind.up/.3048);
 set(thermalRollProperty,wings.step(dt));
 const bearing=Math.atan2(destination.x-x,z-destination.z);
 const cross=wind.east*Math.cos(bearing)-wind.north*Math.sin(bearing);
 return bearing-course-Math.asin(Math.max(-.65,Math.min(.65,cross/Math.max(20,get('velocities/vt-fps')*.3048))));
}
const guide=circling?thermalPilot(w,()=>target):null;
await glide({destination,air,pilot:guide?.pilot,updateWeather,wingAir:true,startMsl,output:dir+'/track.json'});
writeFileSync(dir+'/weather.json',JSON.stringify(samples));
if(captureSky)writeFileSync(dir+'/sky.json',JSON.stringify(sky));
assert(samples.length>60&&samples.every(s=>Number.isFinite(s.up)));
const inLayer=samples.filter(s=>s.low>0&&s.altitude>=s.deckBase&&s.altitude<=s.deckTop).length;
console.log({requests,inLayer,samples:samples.length,stations:[...new Set(samples.flatMap(s=>s.stations.map(r=>r.split(' ')[0])))],
 minCover:Math.min(...samples.map(s=>s.low)),maxCover:Math.max(...samples.map(s=>s.low)),maxSpread:Math.max(...samples.map(s=>s.spread)),last:samples.at(-1)});

if(evening){
 assert(samples.every(s=>!s.stale&&!s.stations.length));
 console.log({start:new Date(start),forecast:forecast.run});
}
if(comparison){
 const metrics=compareStations(samples,stations,r=>{
  clock=r.time;
  const p={x:(r.lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),z:(site.lat-r.lat)*111320};
  // The flight uses available observations. Re-sample each comparison point
  // with that station's measurements completely excluded from corrections.
  return session.sampleSurface(p,r.time,r.id);
 });
 const result={turns:guide?.turns,peakMps,extrema,valleyProbePeak:strong?valleyProbePeak:undefined,source:replay?'Frost':'SYNOP and METAR reference replay',start:new Date(start).toISOString(),
  forecastRun:forecast.run,weatherSamples:samples.length,staleSamples:samples.filter(s=>s.stale).length,
  adjustedSamples:samples.filter(s=>s.stations.length>0).length,...metrics};
 writeFileSync(dir+'/comparison.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
 assert(result.adjustedSamples>0&&metrics.rows.length>=2,'Insufficient observation coverage');
 if(replay)assert.equal(result.staleSamples,0,'Frost flight used stale forecast data');
 if(circling){
  assert.equal(result.adjustedSamples,samples.length);
  assert(guide.turns.some(successfulClimb),'No sustained thermal climb');
 }
 if(strong){
  assert.equal(result.adjustedSamples,samples.length);
  assert(metrics.rows.some(r=>r.observedMps>=10));
  assert(peakMps.horizontal>10&&peakMps.wave>0&&peakMps.thermal>0&&valleyProbePeak>0);
 }
}
