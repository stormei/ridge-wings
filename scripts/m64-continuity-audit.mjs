import {createAdvectedColumns} from '../src/simulation/advected-moisture.js';
import {field} from './m28-field.mjs';
import {readFileSync} from 'node:fs';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
import {createFeederSampler} from '../src/rendering/clouds/thermal-weather-map.js';
import {connectedProfile,createThermalContinuity} from '../src/simulation/thermal-continuity.js';
import {attachMoistColumns} from '../src/simulation/moist-thermal.js';
import {cloudFeed} from '../src/atmosphere/thermal-vision.js';
import {createMoistVolume} from '../src/rendering/clouds/moist-volume.js';
import assert from 'node:assert/strict';

// Replay one recorded route on the same air in both modes. Do not
// feed the site IDs or the diagnostic velocities to the visual pilot.
const dir=process.argv[2],advected=process.argv.includes('--m65');
assert.ok(dir,'Supply the output directory of a completed M63, M64 or M65 flight');
const read=name=>JSON.parse(readFileSync(dir+'/'+name+'.json','utf8'));
const {weather,appliedWeather,arrived}=read('report');
assert.ok(arrived&&weather['condition-date']==='2026-06-21');
for(const [key,value] of Object.entries({'atmosphere-model':'strong','time-of-day':14,'cloud-base':1750,
 'wind-direction-setting':135,'wind-speed-setting':9,'cloud-cover':44})){
 assert.equal(appliedWeather[key],String(value),'This reconstruction requires the M64 comparison preset, check '+key);
}
const track=read('track');
const sun=solarDirection(new Date('2026-06-21T12:00Z'),62.235,8.245278);
const a=field({atmosphere:'strong',cloudBase:1750,windFrom:135,windMps:9*.514444,cover:.44,sun});
const terrain=a.airSurface(),agl=p=>terrain.frame.toSceneY(terrain.atmosphereMsl(p.x,p.z));
const advectedColumns=createAdvectedColumns();
const compare=[0,1].map(i=>({
 sample:createFeederSampler(true,i||advected?connectedProfile:undefined),
 connect:createThermalContinuity(),vol:createMoistVolume(),
 times:[],variation:0,switches:0,paired:0,previous:new Map(),n:0
}));
function q(values,f){
 if(!values.length)return null;
 const x=values.slice().sort((a,b)=>a-b),i=(x.length-1)*f;
 return (x[Math.floor(i)]+x[Math.ceil(i)])/2;
}
const sites=new Map(),bounds={set(){}};
for(const [index,[t,x,h,z]] of track.entries()){
 a.setTime(t);
 const level={x,y:1750,z},y=h-583;
 const caps=a.cloudSources(level,[]);
 const near=new Map();
 for(const i of index%2?[0,1]:[1,0]){
  // Alternate order and omit the first minute from CPU timing.
  const p=compare[i],start=performance.now();
  const raw=i&&advected?caps:p.sample(caps,a,level,t);
  const wet=i&&advected?advectedColumns(raw,a,level,t,'strong'):
   i||advected?p.connect(raw,a,level,t,'strong'):attachMoistColumns(raw,a,level,'strong');
  p.vol.update(wet,level,1250,.44,null,bounds);
  const elapsed=performance.now()-start;
  if(index>60)p.times.push(elapsed);
  const next=new Map();
  for(const c of wet){
   const m=cloudFeed(c);
   if(!m)continue;
   p.n++;
   if(p.previous.has(c.id)){
    p.paired++;
    p.variation+=Math.abs(m.feed-p.previous.get(c.id).feed);
    if(m.state!==p.previous.get(c.id).state)p.switches++;
   }
   next.set(c.id,m);
   // Closest approach to the common reservoir, independent of feed.
   const d=Math.hypot(c.cloudX-x,c.cloudZ-z);
   if(d>2500||y>=1750||y<150||sites.get(c.id)?.d<=d)continue;
   if(!near.has(c.id))near.set(c.id,{d,m:[]});
   near.get(c.id).m[i]=m;
  }
  p.previous=next;
 }
 const cores=a.sources({x,y,z},false);
 for(const [id,row] of near){
  const k=cores.find(o=>o.id===id);
  if(!row.m[0]||!row.m[1]||!k||y<agl(k)+10||row.m.some(m=>y<agl(m)+10))continue;
  row.up=a.thermal({x:k.x,y,z:k.z},false);
  for(const m of row.m){
   m.dist=Math.hypot(k.x-m.x,k.z-m.z);
   m.below=a.thermal({x:m.x,y,z:m.z},false);
  }
  sites.set(id,row);
 }
}
for(const [i,p] of compare.entries()){
 const all=[...sites.values()],fed=all.filter(s=>s.m[i].state==='Feeding');
 const both=all.filter(s=>s.m.every(m=>m.state==='Feeding'));
 console.log('M'+((advected?64:63)+i),{
  columns:p.n,consecutive:p.paired,totalFeedChange:p.variation,stateChanges:p.switches,
  medianMs:q(p.times,.5),p95Ms:q(p.times,.95),p99Ms:q(p.times,.99),
  meanMs:p.times.reduce((a,b)=>a+b)/p.times.length,
  matchedSites:all.length,feeding:fed.length,coreAboveOne:fed.filter(s=>s.up>1).length,
  belowAboveOne:fed.filter(s=>s.m[i].below>1).length,
  feedingInBoth:both.length,medianOffsetM:q(both.map(s=>s.m[i].dist),.5),
  belowAboveOneInBoth:both.filter(s=>s.m[i].below>1).length
 });
}
