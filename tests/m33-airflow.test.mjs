import test from 'node:test';
import assert from 'node:assert/strict';
import {liveForcing} from '../src/atmosphere/live-airflow.js';
import {createRouteWeather} from '../src/atmosphere/live-weather.js';

const profile={temperature:20,dewPoint:8,inversion:1600,
 sounding:[{height:0,temperature:20},{height:3000,temperature:5}],
 windLayers:[{height:10,x:10,z:0},{height:900,x:12,z:0},{height:2100,x:14,z:0}]};

test('live wave forcing requires stable air and coherent cross-mountain flow',()=>{
 const {wave}=liveForcing(profile);
 assert.ok(wave.frequency>.012&&wave.frequency<.014);
 assert.ok(wave.stability>.9);
 assert.deepEqual(wave.wind,{x:13,z:0});
 const reversed={...profile,windLayers:[...profile.windLayers.slice(0,2),{height:2100,x:-14,z:0}]};
 assert.equal(liveForcing(reversed).wave.stability,0);
 const unstable={...profile,sounding:[profile.sounding[0],{height:3000,temperature:-12}]};
 assert.equal(liveForcing(unstable).wave.stability,0);
 assert.equal(liveForcing({...profile,sounding:profile.sounding.slice(0,1)}).wave,undefined);
});

test('live plume production responds to humidity, mixed depth and shear',()=>{
 const factor=p=>liveForcing({...profile,...p}).plumeFactor;
 assert.equal(factor({}),1);
 for(const p of [{dewPoint:19},{inversion:300},{windLayers:[{height:10,x:-10,z:0},...profile.windLayers.slice(1)]}]){
  assert.ok(factor(p)>0&&factor(p)<1);
 }
});

test('valley and summit favour their own reports and retain the same free-air wind',async()=>{
 const t=Date.UTC(2026,5,4,10),site={lat:62,lon:8,elevationM:583};
 const station={...site,time:t};
 const reports=[{...station,id:'floor',elevation:70,direction:90,speed:3,temperature:20},
  {...station,id:'summit',elevation:1300,direction:270,speed:12,temperature:8}];
 const node={elevation:1000,hourly:{time:[t/1000],temperature_2m:[12],dew_point_2m:[5],
  wind_speed_10m:[20],wind_direction_10m:[270],cloud_cover_low:[0],cloud_cover:[0],
  cloud_cover_mid:[0],cloud_cover_high:[0],visibility:[20000],
  geopotential_height_700hPa:[3000],temperature_700hPa:[0],wind_speed_700hPa:[30],wind_direction_700hPa:[225]}};
 let ground=70;
 const w=createRouteWeather(site,{now:()=>t,groundMsl:()=>ground,fetcher:async url=>({ok:true,
  json:()=>typeof url==='string'?{reports}:{run:'test',columns:Array(25).fill(node)}})});
 const p={x:0,z:0};
 await w.refresh(p);
 const floor=w.sample(p,t).profile;
 const withheld=w.sampleSurface(p,t,'floor').profile;
 ground=1300;
 const summit=w.sample(p,t).profile;
 assert.ok(floor.windLayers[0].x< -2&&summit.windLayers[0].x>11);
 assert.ok(withheld.windLayers[0].x>0&&withheld.windLayers[0].x<7);
 assert.deepEqual(floor.windLayers.at(-1),summit.windLayers.at(-1));
 assert.ok(floor.temperature>summit.temperature);
});

test('critical layers above the massif suppress transmission without changing crest forcing',()=>{
 const forcing=x=>liveForcing({...profile,windLayers:[...profile.windLayers,{height:4400,x,z:0}]}).wave;
 assert.equal(forcing(11).transmission,1);
 assert.equal(forcing(-11).transmission,0);
 assert.equal(forcing(11).stability,forcing(-11).stability);
 assert.equal(liveForcing(profile).wave.transmission,0);
});

test('the calibrated valley background fades with age and defers to a local anemometer',async()=>{
 const t=Date.UTC(2026,5,4,10),site={lat:62.235,lon:8.245278,elevationM:583};
 const p={x:(8.2-site.lon)*111320*Math.cos(site.lat*Math.PI/180),z:(site.lat-62.2667)*111320};
 const summit={id:'01362',lat:61.6775,lon:8.369,elevation:1894,time:t,speed:10,direction:270};
 const local={id:'01230',lat:62.2667,lon:8.2,elevation:579,time:t,speed:5,direction:180};
 const node={elevation:579,hourly:{time:[t/1000],temperature_2m:[12],dew_point_2m:[5],
  wind_speed_10m:[20],wind_direction_10m:[270],cloud_cover_low:[0],cloud_cover:[0],
  cloud_cover_mid:[0],cloud_cover_high:[0],visibility:[20000]}};
 async function sample(reports){
  const w=createRouteWeather(site,{now:()=>t,groundMsl:()=>579,fetcher:async url=>({ok:true,
   json:()=>typeof url==='string'?{reports}:{run:'test',columns:Array(25).fill(node)}})});
  await w.refresh(p);
  return w.sampleSurface(p,t).profile.windLayers[0];
 }
 const fit=await sample([summit]);
 assert.ok(Math.abs(fit.x-1.201)<.001&&Math.abs(fit.z+.418)<.001);
 assert.ok((await sample([{...summit,time:t-91*60000}])).x>10);
 assert.ok((await sample([summit,local])).z< -4.99);
});

test('a successful circle requires actual turn, height, energy and thermal lift',async()=>{
 const {successfulClimb}=await import('../scripts/m33-thermal-pilot.mjs');
 const climb={turns:3,gain:80,energyGain:60,meanThermal:2};
 assert.ok(successfulClimb(climb));
 for(const k of Object.keys(climb))assert.equal(successfulClimb({...climb,[k]:0}),false);
});
