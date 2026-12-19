import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeWeather,weatherProfileAt} from '../src/atmosphere/weather-import.js';
import {setImportedAtmosphere} from '../src/atmosphere/atmosphere-profile.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';

// The surface vector comes from NOAA's ENML METAR, 2026-07-18 07:20 UTC,
// ENML 180720Z 09006KT. Rolling source https://tgftp.nws.noaa.gov/data/observations/metar/stations/ENML.TXT
// Synthetic Open-Meteo envelope, terrain and upper winds. Test transport of
// the observed vector, not forecast skill or the local boundary-layer shape.
const knot=.514444;
function snapshot(upper=true){
 const start=Date.UTC(2026,6,18,7)/1000;
 const hourly={
  time:[start,start+3600],wind_direction_10m:[90,270],wind_speed_10m:[6,6],
  temperature_2m:[15,15],dew_point_2m:[8,8],visibility:[10000,10000],
  cloud_cover:[10,10],cloud_cover_low:[10,10],cloud_cover_mid:[0,0],cloud_cover_high:[0,0]
 };
 if(upper)Object.assign(hourly,{
  geopotential_height_950hPa:[650,650],wind_direction_950hPa:[0,0],wind_speed_950hPa:[12,12]
 });
 return decodeWeather({hourly},{mode:'live',now:start*1000,elevation:570});
}

function field(source,{elapsed=0,ground=0,direction=source.direction,speed=source.wind}={}){
 setImportedAtmosphere(weatherProfileAt(source,elapsed));
 const weather=createSoaringWeather({height:()=>ground});
 weather.configure({atmosphere:'imported',windFrom:direction,windMps:speed*knot,
  turbulence:0,terrainFlow:false});
 return y=>weather.ridgeAt({x:0,y,z:0}).w;
}

function check({x,z},east,south){
 assert.ok(Math.abs(x-east*knot)<1e-10,`east ${x} m/s, expected ${east} kt`);
 assert.ok(Math.abs(z-south*knot)<1e-10,`south ${z} m/s, expected ${south} kt`);
}

for(const upper of [false,true]){
 test(`imported 10 m wind survives decoding and temporal reversal (upper data ${upper})`,()=>{
  const source=snapshot(upper);
  const at=field(source);
  check(at(0),-6*.48,0);
  check(at(5),-6*.74,0);
  check(at(10),-6,0);
  if(!upper)check(at(300),-6,0);
  check(field(source,{elapsed:1800})(10),0,0);
  check(field(source,{elapsed:3600})(10),6,0);
 });
}

test('pressure levels interpolate vectors in airport coordinates and retain user offsets',()=>{
 const source=snapshot();
 const at=field(source);
 check(at(45),-3,6);
 check(at(80),0,12);
 check(at(180),0,12);
 const override=field(source,{direction:180,speed:4});
 check(override(10),0,-4);
 check(override(80),6,8);
});

test('surface taper uses local relief while wind layers stay airport-relative',()=>{
 const at=field(snapshot(),{ground:35});
 check(at(45),-3,6);
 check(at(35),-6*(45/70)*.48,12*(25/70)*.48);
});
