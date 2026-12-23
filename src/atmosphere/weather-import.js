import {conditionInstant} from './soaring-condition-data.js';
import {interpolateLayer,regionalWinds} from './atmosphere-profile.js';

// Keep the legacy snapshot decoder for old fixtures and local evaluation.
// Commercial builds use the same-origin weather service exclusively.
export const legacySnapshots=import.meta.env?.DEV===true&&import.meta.env?.VITE_LEGACY_WEATHER==='1';
const levels=[1000,975,950,925,900,850,800,700,600,500];
const upperFields=['temperature','dew_point','wind_speed','wind_direction','geopotential_height'];
const fields=['temperature_2m','dew_point_2m','wind_speed_10m','wind_direction_10m','cloud_cover','cloud_cover_low','cloud_cover_mid','cloud_cover_high','visibility','boundary_layer_height','shortwave_radiation','pressure_msl','rain','showers',
 ...levels.flatMap(level=>upperFields.map(field=>`${field}_${level}hPa`))];
const windVector=(knots,from)=>{
 const angle=from*Math.PI/180,speed=knots*.514444;
 return {x:-Math.sin(angle)*speed,z:Math.cos(angle)*speed};
};
const cache=new Map();
export function weatherURL(airport,mode,date){
 if(!['live','historical'].includes(mode))throw Error('Choose live or historical weather.');
 const url=new URL(mode==='live'?'https://api.open-meteo.com/v1/forecast':'https://historical-forecast-api.open-meteo.com/v1/forecast');
 const params={latitude:airport.lat,longitude:airport.lon,elevation:airport.elevationM,hourly:fields.join(','),wind_speed_unit:'kn',timezone:'auto',timeformat:'unixtime'};
 if(mode==='historical'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Select a valid historical date.');
  params.start_date=date;params.end_date=date;
 }else params.forecast_days=2;
 url.search=new URLSearchParams(params);return url;
}
export function decodeWeather(data,{mode,date,hour=14,now=Date.now(),elevation=0}){
 if(mode==='historical'&&(!Number.isInteger(hour)||hour<0||hour>23))throw Error('Choose a local hour from 0 to 23.');
 if(data.error)throw Error(data.reason||'Weather provider rejected the request.');
 const h=data.hourly;if(!Array.isArray(h?.time)||!h.time.length)throw Error('No hourly weather available.');
 const offset=data.utc_offset_seconds??0;
 const target=mode==='live'?now/1000:Date.parse(`${date}T${String(hour).padStart(2,'0')}:00:00Z`)/1000-offset;
 let index=0;h.time.forEach((t,i)=>{if(Math.abs(t-target)<Math.abs(h.time[index]-target))index=i;});
 if(!Number.isFinite(target)||Math.abs(h.time[index]-target)>3600)throw Error('Requested hour is unavailable.');
 const snapshot=decodeHour(data,index,elevation,mode);
 snapshot.timeline=[{timestamp:snapshot.timestamp,profile:snapshot.profile}];
 for(let i=index+1;i<Math.min(index+5,h.time.length);i++){
  if(h.time[i]-h.time[i-1]>3600)break;
  try{
   const hour=decodeHour(data,i,elevation,mode);
   snapshot.timeline.push({timestamp:hour.timestamp,profile:hour.profile});
  }catch{break;}
 }
 return snapshot;
}

export function decodeHour(data,index,elevation,mode){
 const h=data.hourly,offset=data.utc_offset_seconds??0;
 const get=(key)=>{const v=h[key]?.[index];if(typeof v!=='number'||!Number.isFinite(v))throw Error(`Missing ${key}; current weather unchanged.`);return v;};
 const optional=key=>Number.isFinite(h[key]?.[index])?h[key][index]:undefined;
 const temperature=get('temperature_2m'),dewPoint=Math.min(temperature,get('dew_point_2m'));
 const wind=get('wind_speed_10m'),direction=get('wind_direction_10m');
 const surface=windVector(wind,direction);
 const sounding=[{height:2,temperature,dewPoint}];
 const windLayers=[{height:10,...surface}];
 // MEPS hybrid model levels already use local height, m/s east/south and Celsius.
 for(const [height,pressure,x,z,temp,dew] of h.layers?.[index]??[]){
  if(![height,pressure,x,z,temp,dew].every(Number.isFinite)||height<=10)throw Error('Invalid MET Norway profile');
  windLayers.push({height,pressure,x,z});
  sounding.push({height,temperature:temp,dewPoint:Math.min(temp,dew)});
 }
 for(const pressure of levels){
  const read=field=>optional(`${field}_${pressure}hPa`);
  const height=read('geopotential_height')-elevation;
  if(!(height>30))continue;
  const speed=read('wind_speed'),bearing=read('wind_direction');
  if(speed>=0&&Number.isFinite(bearing))windLayers.push({height,pressure,...windVector(speed,bearing)});
  const temp=read('temperature'),dew=read('dew_point');
  if(Number.isFinite(temp))sounding.push({height,temperature:temp,dewPoint:Number.isFinite(dew)?Math.min(temp,dew):undefined});
 }
 sounding.sort((a,b)=>a.height-b.height);
 windLayers.sort((a,b)=>a.height-b.height);
 const reference=sounding.find(point=>point.height>=750)??sounding.at(-1);
 const lapse=reference.height>300?Math.max(-.005,Math.min(.009,(temperature-reference.temperature)/reference.height)):.0065;
 const mixedDepth=optional('boundary_layer_height');
 const cap=Number.isFinite(mixedDepth)?Math.max(280,Math.min(4500,mixedDepth)):2200;
 const radiation=optional('shortwave_radiation');
 const profile={temperature,dewPoint,lapse,inversion:cap,excess:5.5,upperWind:1.25,veer:12,
  // Keep the 10 m reference even when pressure levels are missing. Layer
  // interpolation holds the last available vector above the highest level.
  sounding,windLayers,radiation,pressureHpa:optional('pressure_msl')};
 return {timestamp:h.time[index]*1000,offset,timezone:data.timezone,latitude:data.latitude,longitude:data.longitude,profile,
  wind,direction,totalCover:get('cloud_cover'),cover:get('cloud_cover_low'),midCover:get('cloud_cover_mid'),highCover:get('cloud_cover_high'),visibility:get('visibility')/1000,
  rainMm:optional('rain')===undefined?undefined:optional('rain')+(optional('showers')??0),
  localHour:new Date((h.time[index]+offset)*1000).getUTCHours(),provider:data.provider??'Open-Meteo',mode};
}
export function weatherProfileAt(snapshot,elapsedSeconds){
 const target=snapshot.timestamp+Math.max(0,elapsedSeconds)*1000;
 if(snapshot.regions?.length){
  // Complete each hour before blending. Otherwise a level present at only
  // one endpoint masks the other endpoint's missing data for the whole hour.
  const columns=[snapshot,...snapshot.regions.map(p=>p.snapshot)];
  const times=[...new Set(columns.flatMap(p=>p.timeline?.map(h=>h.timestamp)??[p.timestamp]))].sort((a,b)=>a-b);
  const at=time=>regionalWinds({...columnAt(snapshot,time),
   regions:snapshot.regions.map(({x,z,snapshot:p})=>({x,z,windLayers:columnAt(p,time).windLayers}))});
  const upper=times.findIndex(t=>t>target);
  if(upper<0)return at(times.at(-1));
  if(!upper||target===times[upper-1])return at(target);
  const start=times[upper-1],end=times[upper],a=at(start),b=at(end);
  const t=(target-start)/(end-start);
  const result=blendProfiles(a,b,t,snapshot.profile.windLayers[0]);
  result.regions=a.regions.map((p,i)=>blendProfiles(p,b.regions[i],t));
  return result;
 }
 return columnAt(snapshot,target);
}

function columnAt(snapshot,target){
 const timeline=snapshot.timeline;
 if(!timeline||target<=timeline[0].timestamp)return snapshot.profile;
 const reference=snapshot.profile.windLayers?.[0];
 const upper=timeline.findIndex(hour=>hour.timestamp>target);
 if(upper<0)return {...timeline.at(-1).profile,windReference:reference};
 const a=timeline[upper-1],b=timeline[upper];
 if(target===a.timestamp)return {...a.profile,windReference:reference};
 return blendProfiles(a.profile,b.profile,(target-a.timestamp)/(b.timestamp-a.timestamp),reference);
}

export function blendProfiles(a,b,fraction,reference){
 const blend=(first,second)=>Number.isFinite(first)&&Number.isFinite(second)?first+(second-first)*fraction:first??second;
 const profile={...a};
 if(reference)profile.windReference=reference;
 if('temperature' in a)for(const key of ['temperature','dewPoint','lapse','inversion','radiation','pressureHpa']){
  profile[key]=blend(a[key],b[key]);
 }
 for(const [list,keys] of [['sounding',['temperature','dewPoint']],['windLayers',['x','z']]]){
  if(!a[list]?.length||!b[list]?.length)continue;
  const levels=new Map([...a[list],...b[list]].map(layer=>[layer.height,layer.pressure]));
  const heights=[...levels.keys()].sort((x,y)=>x-y);
  profile[list]=heights.map(height=>({height,...(levels.get(height)?{pressure:levels.get(height)}:{}),...Object.fromEntries(keys.map(key=>[
   key,blend(interpolateLayer(a[list],height,key),interpolateLayer(b[list],height,key))
  ]))}));
 }
 return profile;
}
export function metCell(airport){
 const x=Math.round((airport.lon-8.245278)*111320*Math.cos(62.235*Math.PI/180)/25000);
 const z=Math.round((62.235-airport.lat)*111320/25000);
 return Math.max(Math.abs(x),Math.abs(z))<=6?{x,z}:null;
}

async function metSnapshots(airport,mode,date,hour,fetcher,now){
 const centre=metCell(airport);
 const points=[[0,0],[1,0],[-1,0],[0,1],[0,-1]].filter(([i,j])=>Math.max(Math.abs(centre.x+i),Math.abs(centre.z+j))<=6);
 const params=new URLSearchParams({cells:points.map(([i,j])=>[centre.x+i,centre.z+j].join(',')).join(';')});
 if(mode==='historical'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Choose a valid date.');
  params.set('date',date);
 }
 const url='/api/weather/forecast?'+params;
 let hit=cache.get(url);
 if(!hit||now-hit.at>=600000){
  const response=await fetcher(url,{signal:AbortSignal.timeout(250000)});
  if(!response.ok)throw Error(mode==='historical'?'This day is not in the shared weather archive.':`MET Norway forecast unavailable (HTTP ${response.status}).`);
  hit={data:await response.json(),at:now};
  if(cache.size>=8)cache.delete(cache.keys().next().value);
  cache.set(url,hit);
 }
 const target=mode==='historical'?Date.parse(conditionInstant(date,hour,'bjorli')):now;
 const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const offset=Math.round((Date.parse(local.format(target).replace(' ','T')+'Z')-target)/60000)*60;
 return points.map(([i,j],index)=>{
  const data=hit.data.columns[index];
  const snapshot=decodeWeather({...data,timezone:'Europe/Oslo',utc_offset_seconds:offset},{mode,date,hour,now,elevation:airport.elevationM});
  snapshot.stale=hit.data.stale;
  return {x:i*25000,z:j*25000,snapshot};
 });
}

export async function fetchWeather(airport,mode,date,hour,{fetcher=fetch,now=Date.now()}={}){
 if(metCell(airport))return (await metSnapshots(airport,mode,date,hour,fetcher,now))[0].snapshot;
 if(!legacySnapshots)throw Error('Outside the MET Norway coverage area.');
 const url=weatherURL(airport,mode,date).href,hit=cache.get(url);
 if(hit&&now-hit.at<600000)return decodeWeather(hit.data,{mode,date,hour,now,elevation:airport.elevationM});
 const response=await fetcher(url,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error(`Weather service returned HTTP ${response.status}. Try again later.`);
 const data=await response.json(),snapshot=decodeWeather(data,{mode,date,hour,now,elevation:airport.elevationM});
 if(cache.size>=8)cache.delete(cache.keys().next().value);
 cache.set(url,{data,at:now});return snapshot;
}

// The regional points use the same height datum as the airport. Local relief
// is applied by the terrain-flow model when the aircraft samples the wind.
export async function fetchRegionalWeather(airport,mode,date,hour,{fetcher=fetch,now=Date.now()}={}){
 if(metCell(airport))return (await metSnapshots(airport,mode,date,hour,fetcher,now)).slice(1);
 if(!legacySnapshots)return [];
 const spacing=25000,metresPerDegree=111320;
 const points=[{x:spacing,z:0},{x:-spacing,z:0},{x:0,z:spacing},{x:0,z:-spacing}];
 const url=weatherURL(airport,mode,date);
 const longitudeScale=metresPerDegree*Math.cos(airport.lat*Math.PI/180);
 url.searchParams.set('latitude',points.map(p=>(airport.lat-p.z/metresPerDegree).toFixed(5)).join(','));
 url.searchParams.set('longitude',points.map(p=>(airport.lon+p.x/longitudeScale).toFixed(5)).join(','));
 url.searchParams.set('elevation',points.map(()=>airport.elevationM).join(','));
 const response=await fetcher(url.href,{signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error(`Regional weather returned HTTP ${response.status}.`);
 const data=await response.json();
 if(!Array.isArray(data)||data.length!==points.length)throw Error('Regional weather coverage unavailable.');
 return points.flatMap((point,index)=>{
  try{
   const snapshot=decodeWeather(data[index],{mode,date,hour,now,elevation:airport.elevationM});
   return [{...point,snapshot}];
  }catch{return [];}
 });
}
