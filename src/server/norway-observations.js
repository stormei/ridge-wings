import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
// MET Norway Frost credentials stay on the server. Only public WMO stations
// within the regional bounding box are selected.
import {identity} from './weather/cache.js';

function configuredClient(){
 if(process.env.FROST_CLIENT_ID)return process.env.FROST_CLIENT_ID.trim();
 try{return parseEnv(readFileSync('tmp/m32/frost.env','utf8')).FROST_CLIENT_ID?.trim();}
 catch{return undefined;}
}

export function frostReports(stations,rows){
 const reports=[];
 for(const row of rows){
  const id=row.sourceId?.split(':')[0],station=stations.get(id);
  const time=Date.parse(row.referenceTime);
  if(!station||!Number.isFinite(time))continue;
  const values={};
  for(const v of row.observations??[]){
   if(!Number.isFinite(v.value)||Number(v.qualityCode??0)>4)continue;
   if(v.level?.levelType==='height_above_ground'){
    const height=Number(v.level.value);
    if(v.elementId.startsWith('wind_')&&height!==10)continue;
    if(['air_temperature','relative_humidity','dew_point_temperature'].includes(v.elementId)&&height!==2)continue;
   }
   values[v.elementId]=v.value;
  }
  const temp=values.air_temperature,rh=values.relative_humidity;
  let dewPoint=values.dew_point_temperature;
  if(!Number.isFinite(dewPoint)&&Number.isFinite(temp)&&rh>0&&rh<=100){
   const a=Math.log(rh/100)+17.67*temp/(243.5+temp);
   dewPoint=243.5*a/(17.67-a);
  }
  const direction=values.wind_speed===0?0:values.wind_from_direction;
  if(![temp,dewPoint,values.air_pressure_at_sea_level].some(Number.isFinite)&&
     !(Number.isFinite(direction)&&Number.isFinite(values.wind_speed)))continue;
  reports.push({...station,time,temperature:temp,dewPoint,direction,
   speed:values.wind_speed,pressureHpa:values.air_pressure_at_sea_level});
 }
 return reports;
}
export function createReports({fetcher=fetch,now=Date.now,clientId=configuredClient(),history=false}={}){
 let stations,until=0,pending,last=[],status='unavailable';
 async function query(path,params){
  const url=new URL('https://frost.met.no/'+path+'/v0.jsonld');
  url.search=new URLSearchParams(params);
  const r=await fetcher(url,{headers:{'User-Agent':identity,Authorization:'Basic '+Buffer.from(clientId+':').toString('base64')},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Object.assign(Error('Frost HTTP '+r.status),{code:r.status});
  const {data}=await r.json();
  if(!Array.isArray(data))throw Error('Invalid Frost data');
  return data;
 }
 async function load(){
  if(!stations){
   const data=await query('sources',{types:'SensorSystem',geometry:'POLYGON((5.5 61,5.5 63.5,11 63.5,11 61,5.5 61))'});
   const selected=new Map();
   for(const s of data){
    const [lon,lat]=s.geometry?.coordinates??[];
    if(!s.wmoId||s.validTo&&Date.parse(s.validTo)<now()||![lon,lat,s.masl].every(Number.isFinite))continue;
    selected.set(s.id,{id:String(s.wmoId).padStart(5,'0'),lat,lon,elevation:s.masl});
   }
   if(!selected.size)throw Error('No Frost stations');
   stations=selected;
  }
  const window=history?{referencetime:new Date(now()-3*3600000).toISOString()+'/'+new Date(now()).toISOString()}:
   {referencetime:'latest',maxage:'PT3H'};
  const rows=await query('observations',{sources:[...stations.keys()].join(','),...window,levels:'default',timeoffsets:'default',qualities:'0,1,2,3,4',
   elements:'air_temperature,relative_humidity,wind_speed,wind_from_direction,air_pressure_at_sea_level,dew_point_temperature'});
  const records=frostReports(stations,rows).filter(r=>r.time<=now()&&r.time>=now()-10800000);
  if(!records.length)throw Error('No recent observations');
  last=records;
 }
 return async()=>{
  if(!clientId)return {reports:[],status:'unconfigured'};
  if(now()>=until&&!pending){
   until=now()+600000;
   pending=load().then(()=>status='ok').catch(error=>status=[401,403].includes(error.code)?'unauthorized':'unavailable').finally(()=>{pending=null;});
  }
  await pending;
  return {reports:last.filter(r=>r.time>=now()-10800000),status};
 };
}
