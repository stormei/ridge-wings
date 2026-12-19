import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeWeather,weatherProfileAt} from '../src/atmosphere/weather-import.js';
import {resolveProfile,setImportedAtmosphere} from '../src/atmosphere/atmosphere-profile.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';

// NOAA IGRA 2, Orland III, 2026-01-01 00 UTC. Pressure hPa, height m MSL,
// direction from north, speed m/s. Source and controlled dropout in docs/m4-air.md.
const levels=[[850,1164,160,9],[700,2666,175,2],[500,5120,250,3]];
const epoch=Date.UTC(2026,0,1)/1000,knot=.514444;
function decode(count,offset=0){
 const hourly={time:[epoch,epoch+3600],temperature_2m:[1.4,1.4],dew_point_2m:[-.8,-.8],
  wind_direction_10m:[125,125],wind_speed_10m:[10/knot,10/knot],
  cloud_cover:[0,0],cloud_cover_low:[0,0],cloud_cover_mid:[0,0],cloud_cover_high:[0,0],visibility:[20000,20000]};
 for(const [p,height,direction,speed] of levels.slice(0,count)){
  hourly['geopotential_height_'+p+'hPa']=[height+offset,height+offset+2];
  hourly['wind_direction_'+p+'hPa']=[direction,direction];
  hourly['wind_speed_'+p+'hPa']=[speed/knot,speed/knot];
 }
 return decodeWeather({hourly},{mode:'live',now:epoch*1000,elevation:10});
}
function field(base,...others){
 const regions=others.map((p,i)=>({x:(i+1)*25000,z:0,windLayers:p.windLayers}));
 setImportedAtmosphere({...base,regions});
 const weather=createSoaringWeather({height:()=>0});
 weather.configure({atmosphere:'imported',terrainFlow:false,turbulence:0,windFrom:125,windMps:10});
 return (x,y)=>weather.ridgeAt({x,y,z:0}).w;
}
test('IGRA wind survives regional truncation on either side of the airport',()=>{
 const full=decode(3).profile;
 for(const count of [0,1,2,3]){
  const sparse=decode(count).profile;
  for(const [base,region] of [[full,sparse],[sparse,full]]){
   const sample=field(base,region);
   for(const x of [0,12500,25000])for(const [,height,direction,speed] of levels){
    const v=sample(x,height-10);
    const from=direction*Math.PI/180;
    assert.ok(Math.hypot(v.x+speed*Math.sin(from),v.z-speed*Math.cos(from))<1e-9);
   }
  }
  assert.equal(sparse.windLayers.length,count+1);
 }
});
test('a higher geopotential height for the same pressure cannot overwrite the last reported wind',()=>{
 const local=decode(1).profile;
 local.windLayers[1].x=17;
 const at=field(local,decode(3,4).profile);
 const layers=resolveProfile('imported').windLayers;
 assert.deepEqual(layers.map(p=>p.height),[10,1154,2660,5114]);
 assert.equal(layers[1].x,17);
 assert.ok(Math.abs(at(0,1154.001).x-at(0,1153.999).x)<.0001);
});
test('regional completion preserves time knots and prefers nearer reports, falling back to endpoint hold',()=>{
 const local=decode(0).profile;
 const donor=weatherProfileAt(decode(2),1800);
 field(local,donor,decode(3,8).profile);
 assert.deepEqual(resolveProfile('imported').windLayers.map(p=>p.height),[10,1154,1156,2656,2658,5118]);
 const sample=field(local,local);
 assert.deepEqual(sample(25000,10),sample(25000,4000));
});

test('recovering or losing upper reports across an hour keeps identical columns aligned',()=>{
 for(const missing of [0,1])for(const central of [true,false]){
  const airport=decode(3),station=decode(3);
  const sparse=central?airport:station;
  sparse.timeline[missing].profile.windLayers.splice(2);
  airport.regions=[{x:25000,z:0,snapshot:station}];
  for(const second of [0,1,15,1800,3585,3599,3600,4000]){
   const profile=weatherProfileAt(airport,second);
   assert.deepEqual(profile.windLayers,profile.regions[0].windLayers);
   assert.equal(profile.windLayers.at(-1).z,airport.timeline[1-missing].profile.windLayers.at(-1).z);
   setImportedAtmosphere(profile);
   assert.equal(resolveProfile('imported').regions,profile.regions);
  }
 }
});
