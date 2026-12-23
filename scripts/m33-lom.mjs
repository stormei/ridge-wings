import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {readDAP,windFromGrid} from '../src/server/weather/meps.js';
import {identity} from '../src/server/weather/cache.js';
import {liveForcing} from '../src/atmosphere/live-airflow.js';
import {regionalTerrain} from './m28-field.mjs';

// March predates the combined MEPS file. Use the analysis on pressure levels.
export async function lom(){
 const file='tmp/m33/lom.dods';
 let bytes;
 try{bytes=readFileSync(file);}
 catch(error){
  if(error.code!=='ENOENT')throw error;
  const area='[423:3:563][214:3:354]';
  const query=['latitude'+area,'longitude'+area,...['air_temperature','x_wind','y_wind','geopotential'].map(k=>k+'_pl[0][0:12]'+area)];
  const url='https://thredds.met.no/thredds/dodsC/meps25epsarchive/2026/03/14/meps_det_pl_20260314T12Z.ncml.dods?';
  const response=await fetch(url+query.join(',').replaceAll('[','%5B').replaceAll(']','%5D'),{headers:{'User-Agent':identity}});
  if(!response.ok)throw Error('MEPS '+response.status);
  bytes=Buffer.from(await response.arrayBuffer());
  readDAP(bytes);
  mkdirSync('tmp/m33',{recursive:true});writeFileSync(file,bytes);
 }
 const d=readDAP(bytes),n=d.latitude.length;
 let idx,nearest=Infinity;
 for(let i=0;i<n;i++){
  const {x,z}=regionalTerrain.frame.toLocal(d.latitude[i],d.longitude[i]);
  const dist=Math.hypot(x-11000,z-45000);
  if(dist<nearest){nearest=dist;idx=i;}
 }
 if(!(nearest<6000))throw Error('Lom outside MEPS area');
 const levels=Array.from(d.pressure,(_,k)=>{
  const i=k*n+idx;
  return {height:d.geopotential_pl[i]/9.81-583,temperature:d.air_temperature_pl[i]-273.15,
   ...windFromGrid(d.x_wind_pl[i],d.y_wind_pl[i],d.longitude[idx])};
 }).sort((a,b)=>a.height-b.height);
 const surfaceOffset=regionalTerrain.atmosphereMsl(11000,45000)-583;
 return liveForcing({sounding:levels,windLayers:levels,surfaceOffset,inversion:surfaceOffset+500}).wave;
}
