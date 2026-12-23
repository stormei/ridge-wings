import test from 'node:test';
import assert from 'node:assert/strict';
import {weatherURL,decodeWeather,fetchWeather} from '../src/atmosphere/weather-import.js';
import {setImportedAtmosphere,atmosphericCloudLayer} from '../src/atmosphere/atmosphere-profile.js';
const airport={lat:47.17,lon:9.04,elevationM:416};
const timestamp=Date.parse('2026-06-19T12:00:00Z')/1000;
const data={utc_offset_seconds:7200,timezone:'Europe/Zurich',hourly:{time:[timestamp],temperature_2m:[22],dew_point_2m:[11],wind_speed_10m:[12],wind_direction_10m:[270],cloud_cover_low:[35],cloud_cover_high:[10],visibility:[50000],temperature_850hPa:[15],geopotential_height_850hPa:[1500]}};
const options={mode:'historical',date:'2026-06-19',hour:14,elevation:416};
data.hourly.cloud_cover=[65];data.hourly.cloud_cover_mid=[45];
test('total and middle cloud coverage are requested and decoded independently',()=>{
 const fields=weatherURL(airport,'live').searchParams.get('hourly').split(',');
 assert.ok(fields.includes('cloud_cover'));assert.ok(fields.includes('cloud_cover_mid'));
 const snapshot=decodeWeather(data,options);
 assert.equal(snapshot.totalCover,65);assert.equal(snapshot.midCover,45);
 assert.equal(snapshot.cover,35);assert.equal(snapshot.highCover,10);
 assert.throws(()=>decodeWeather({...data,hourly:{...data.hourly,cloud_cover_mid:[null]}},options));
});
test('requests airport coordinates and explicit knots from correct endpoint',()=>{
 const url=weatherURL(airport,'historical','2026-06-19');
 assert.equal(url.hostname,'historical-forecast-api.open-meteo.com');
 assert.equal(url.searchParams.get('wind_speed_unit'),'kn');
 assert.equal(url.searchParams.get('elevation'),'416');
 assert.equal(weatherURL(airport,'live').hostname,'api.open-meteo.com');
 assert.throws(()=>weatherURL(airport,'historical','2026-02-31'));
});
test('local historical hour uses API timezone offset, retaining UTC solar instant',()=>{
 const s=decodeWeather(data,options);
 assert.equal(s.timestamp,timestamp*1000);assert.equal(s.localHour,14);
 assert.equal(s.visibility,50);assert.equal(s.wind,12);
 setImportedAtmosphere(s.profile);
 assert.equal(atmosphericCloudLayer('imported',2400).base,1375);
});
test('null values, invalid hours, absent data and unavailable dates do not become zeros',()=>{
 assert.throws(()=>decodeWeather({...data,hourly:{...data.hourly,wind_speed_10m:[null]}},options));
 assert.throws(()=>decodeWeather(data,{...options,hour:24}));
 assert.throws(()=>decodeWeather(data,{...options,date:'2026-06-01'}));
 assert.throws(()=>decodeWeather({},options));
});
test('service failure propagates before any application of weather',async()=>{
 await assert.rejects(fetchWeather({lat:62.235,lon:8.245278,elevationM:583},'live',null,14,{fetcher:async()=>({ok:false,status:429})}),/429/);
});

test('wind layers use geopotential height, ignore buried levels and interpolate across north',async()=>{
 const response=structuredClone(data);
 const h=response.hourly;
 h.time.push(timestamp+3600);
 for(const [key,value] of Object.entries(h))if(key!=='time')value.push(value[0]);
 Object.assign(h,{
  geopotential_height_1000hPa:[200,200],wind_speed_1000hPa:[32,32],wind_direction_1000hPa:[90,90],
  geopotential_height_925hPa:[800,800],wind_speed_925hPa:[20,20],wind_direction_925hPa:[350,10],
  geopotential_height_850hPa:[1500,1500],wind_speed_850hPa:[23,23],wind_direction_850hPa:[0,0],
  boundary_layer_height:[1150,1450],shortwave_radiation:[420,520]
 });
 const snapshot=decodeWeather(response,options);
 const {weatherProfileAt}=await import('../src/atmosphere/weather-import.js');
 const layer=weatherProfileAt(snapshot,1800);
 assert.equal(snapshot.profile.windLayers.length,3);
 assert.equal(layer.windLayers[1].height,384);
 assert.ok(Math.abs(layer.windLayers[1].x)<.0001);
 assert.ok(layer.windLayers[1].z>10);
 assert.equal(layer.inversion,1300);
 assert.equal(layer.radiation,470);
});
