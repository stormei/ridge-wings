import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createReports} from '../src/server/norway-observations.js';
import {createWeatherCache,cellKeys} from '../src/server/weather/cache.js';
import {createRouteWeather} from '../src/atmosphere/live-weather.js';
import {regionalTerrain} from './m28-field.mjs';

export async function replayDay(day){
 const date='2026-'+day;
 const cache=createWeatherCache(),file='tmp/m33/'+day+'.json';
 try{await cache.read(['0,0'],date);}
 catch(error){
  if(error.code!=='ENOENT')throw error;
  await cache.archive(date);
 }
 let data;
 try{data=JSON.parse(readFileSync(file,'utf8'));}
 catch(error){
  if(error.code!=='ENOENT')throw error;
  const now=Date.parse(date+(day==='06-04'?'T11:30:00Z':'T13:30:00Z'));
  data=await createReports({history:true,now:()=>now})();
  if(data.status!=='ok')throw Error('Frost '+data.status);
  mkdirSync('tmp/m33',{recursive:true});
  writeFileSync(file,JSON.stringify(data));
 }
 let clock=Date.parse(date+'T12:00:00Z');
 const session=createRouteWeather({lat:62.235,lon:8.245278,elevationM:583},{
  groundMsl:(x,z)=>regionalTerrain.atmosphereMsl(x,z),now:()=>clock,
  fetcher:async url=>({ok:true,json:()=>typeof url==='string'?data:cache.read(cellKeys(url.searchParams.get('cells')),date)})});
 return {data,async sample(p,time=clock,exclude){
  clock=time;await session.refresh(p);return exclude?session.sampleSurface(p,time,exclude):session.sample(p,time);
 }};
}
