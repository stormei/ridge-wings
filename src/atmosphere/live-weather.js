import {stationChannel} from './norwegian-flow.js';
import {liveForcing,terrainWeight} from './live-airflow.js';
import {cloudBase} from './atmosphere-profile.js';
import {decodeHour,blendProfiles} from './weather-import.js';
import {conditionInstant} from './soaring-condition-data.js';

import {frontSize,frontValue} from './weather-grid.js';
const radius=(frontSize-1)/2;
const minute=60000,spacing=25000,timezone='Europe/Oslo';
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:timezone});
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const hourAt=t=>clock.format(t).split(':').reduce((h,v,i)=>h+Number(v)/60**i,0);
export function routeStart(now,hour){
 if(hour===undefined)return now;
 if(!Number.isInteger(hour)||hour<0||hour>23)throw Error('Choose a Norwegian hour between 0 and 23.');
 const start=Date.parse(conditionInstant(day.format(now),hour,'bjorli'));
 if(hourAt(start)!==hour)throw Error('This hour is skipped by the daylight saving change.');
 return start;
}

// WMO station coordinates, degrees and metres MSL.
const stations={
 '01218':[62.2333,7.4167,17],'01220':[62.45,7.7667,1294],'01227':[62.7167,8.7833,405],
 '01229':[62.5167,6.8667,625],'01230':[62.2667,8.2,579],'01231':[62.2333,8.3667,621],
 '01233':[62.0833,9.1167,638],'01238':[62.1167,9.2833,974],'01239':[62.2167,9.55,1012],
 '01245':[62.6,9.6667,606]
};
function wind(from,speed){
 if(!Number.isFinite(from)||from<0||from>360||!Number.isFinite(speed)||speed<0||speed>80)return {};
 return {x:-Math.sin(from*Math.PI/180)*speed,z:Math.cos(from*Math.PI/180)*speed};
}
export function parseReports({synop,metar,reports:observed}){
 if(Array.isArray(observed))return observed.map(r=>({...r,...wind(r.direction,r.speed)}));
 const reports=[];
 for(const line of String(synop||'').split('\n')){
  const [id,y,m,d,h,min,body]=line.split(',');
  if(!stations[id]||!body)continue;
  const [type,date,station,,flow,...rest]=body.split(/\s+/);
  if(type!=='AAXX'||station!==id||!flow)continue;
  const [lat,lon,elevation]=stations[id],units=({0:1,1:1,3:.514444,4:.514444})[date[4]];
  const record={id,lat,lon,elevation,time:Date.UTC(+y,m-1,+d,+h,+min),
   ...wind(Number(flow.slice(1,3))*10,Number(flow.slice(3,5))*units)};
  for(const group of rest){
   if(group==='333'||group.startsWith('222'))break;
   if(/^[12][01]\d{3}$/.test(group))record[group[0]==='1'?'temperature':'dewPoint']=Number(group.slice(2))*(group[1]==='1'?-.1:.1);
  }
  reports.push(record);
 }
 for(const r of Array.isArray(metar)?metar:[]){
  if(!['ENML','ENAL','ENKB'].includes(r?.icaoId)||![r.lat,r.lon,r.elev,r.obsTime].every(Number.isFinite))continue;
  const low=r.clouds?.filter(c=>Number.isFinite(c.base)&&c.base<6500).map(c=>({FEW:19,SCT:44,BKN:75,OVC:100})[c.cover]).filter(Number.isFinite);
  reports.push({id:r.icaoId,lat:r.lat,lon:r.lon,elevation:r.elev,time:r.obsTime*1000,
   ...wind(r.wdir,Number.isFinite(r.wspd)?r.wspd*.514444:NaN),temperature:r.temp,dewPoint:r.dewp,
   pressureHpa:r.altim,cover:low?.length?Math.max(...low):undefined});
 }
 return reports;
}

function correctSurface(sample,reports,now,exclude,groundMsl,position){
 const {timestamp,lat,lon,elevation,profile}=sample;
 const latest=new Map();
 for(const r of reports){
  if(r.id===exclude||!(r.time<=Math.min(timestamp,now)))continue;
  // Frost reports different sensor elements at different timestamps.
  // A fresh thermometer must not discard an older, still valid wind pair.
  for(const key of ['x','z','temperature','dewPoint','pressureHpa','cover']){
   if(!Number.isFinite(r[key]))continue;
   const id=r.id+'/'+key;
   if(!latest.has(id)||latest.get(id).time<r.time)latest.set(id,r);
  }
 }
 // A coarse model surface above the valley floor exposes the forecast
 // to stronger winds. Shelter only the unresolved 10 m background, before
 // observations are blended. Leave free-air levels in their original datum.
 if(Number.isFinite(groundMsl)){
  const depth=Math.max(0,elevation-groundMsl);
  const factor=.4+.6*Math.exp(-depth/550);
  profile.windLayers[0].x*=factor;
  profile.windLayers[0].z*=factor;
 }
 const sums={},weights={};
 sample.stations=[];
 const usedStations=new Map();
 // Juvvasshøe supplies the summit vector used for the Norwegian channel fit.
 // Only the 10 m background changes. A local wind observation takes precedence.
 const summit=latest.get('01362/x');
 if(position&&Number.isFinite(groundMsl)&&summit&&latest.get('01362/z')===summit){
  const age=(Math.max(timestamp,now)-summit.time)/minute;
  const fresh=Math.max(0,1-age/90)*Math.max(0,1-Math.abs(now-timestamp)/(30*minute));
  const surface=profile.windLayers[0];
  const correction=stationChannel(position.x,position.z,groundMsl,10,summit,surface);
  if(correction&&fresh>0){
   surface.x+=correction.x*correction.weight*fresh;
   surface.z+=correction.z*correction.weight*fresh;
   usedStations.set(summit.id,age);
  }
 }
 for(const r of new Set(latest.values())){
  const age=(Math.max(now,timestamp)-r.time)/minute;
  const km=111.32*Math.hypot(lat-r.lat,(lon-r.lon)*Math.cos(lat*Math.PI/180));
  const w=Math.max(0,1-km/40)**2*Math.min(1,(180-age)/90)*Math.max(0,1-Math.abs(now-timestamp)/(30*minute));
  if(!(w>0))continue;
  const dz=elevation-r.elevation;
  let used=false;
  function add(k,value,weight=w){
   if(!Number.isFinite(value)||latest.get(r.id+'/'+k)!==r)return;
   sums[k]=(sums[k]??0)+value*weight;weights[k]=(weights[k]??0)+weight;used=true;
  }
  const local=Number.isFinite(groundMsl);
  const thermalWeight=local?w*terrainWeight(groundMsl,r.elevation,450):w;
  const windWeight=local?w*terrainWeight(groundMsl,r.elevation,260):Math.abs(dz)<600?w:0;
  if(windWeight>0){add('x',r.x,windWeight);add('z',r.z,windWeight);}
  if(Number.isFinite(r.temperature)&&Math.abs(r.temperature)<65)add('temperature',r.temperature-.0065*dz,thermalWeight);
  if(Number.isFinite(r.dewPoint)&&Math.abs(r.dewPoint)<80)add('dewPoint',r.dewPoint-.002*dz,thermalWeight);
  if(r.pressureHpa>870&&r.pressureHpa<1085)add('pressureHpa',r.pressureHpa);
  add('cover',r.cover);
  if(used)usedStations.set(r.id,Math.max(age,usedStations.get(r.id)??0));
 }
 for(const [id,age] of usedStations)sample.stations.push(id+' '+Math.round(age)+' min');
 for(const k in weights){
  const target=k==='cover'?sample:k==='x'||k==='z'?profile.windLayers[0]:profile;
  const mean=sums[k]/weights[k];
  target[k]=Number.isFinite(target[k])?target[k]+(mean-target[k])*Math.min(1,weights[k]):mean;
 }
 profile.windConfidence=Math.min(1,weights.x??0,weights.z??0);
 profile.dewPoint=Math.min(profile.temperature,profile.dewPoint);
 Object.assign(profile.sounding[0],{temperature:profile.temperature,dewPoint:profile.dewPoint});
 const upper=profile.sounding.find(p=>p.height>=750);
 if(upper)profile.lapse=Math.max(-.005,Math.min(.009,(profile.temperature-upper.temperature)/upper.height));
}

function blend(a,b,f){
 const result={profile:blendProfiles(a.profile,b.profile,f)};
 for(const key of ['cover','totalCover','midCover','highCover','visibility','rainMm','elevation']){
  result[key]=(a[key]??0)*(1-f)+(b[key]??0)*f;
 }
 return result;
}
function atTime(data,t){
 const hours=data.hourly.time,i=hours.findIndex(v=>v*1000>=t);
 if(i<0||(!i&&hours[0]*1000!==t))throw Error('Flight time outside forecast.');
 const read=j=>({...decodeHour(data,j,data.elevation,'live'),elevation:data.elevation});
 if(hours[i]*1000===t)return read(i);
 if(hours[i]-hours[i-1]!==3600)throw Error('Gap in hourly forecast.');
 return blend(read(i-1),read(i),(t/1000-hours[i-1])/3600);
}

// A moving halo permits fetching the next row before reaching its cell.
// All deadlines use wall time. Sampling uses only the flight clock.
export function createRouteWeather(site,{fetcher=fetch,now=Date.now,groundMsl}={}){
 const nodes=new Map(),lonScale=111320*Math.cos(site.lat*Math.PI/180);
 const position=(x,z)=>({lat:site.lat-z/111320,lon:site.lon+x/lonScale});
 let generation,needToday=false,reportStatus='unavailable',reports=[],nextReports=0,retry=0,pending;
 async function json(url){
  const response=await fetcher(url,{signal:AbortSignal.timeout(250000)});
  if(!response.ok)throw Error('Weather service HTTP '+response.status);
  return response.json();
 }
 async function grid(p,time){
  if(time<retry)return;
  const missing=[];
  for(let i=Math.round(p.x/spacing)-radius;i<=Math.round(p.x/spacing)+radius;i++){
   for(let j=Math.round(p.z/spacing)-radius;j<=Math.round(p.z/spacing)+radius;j++){
    const key=i+','+j;
    if(!(nodes.get(key)?.until>time)||nodes.get(key).run!==generation)missing.push({key});
   }
  }
  if(!missing.length)return;
  const url=new URL('/api/weather/forecast',globalThis.location?.origin??'http://localhost');
  url.searchParams.set('cells',missing.map(v=>v.key).join(';'));
  if(needToday)url.searchParams.set('today','1');
  try{
   const {columns:data,run,stale}=await json(url);
   if(data.length!==missing.length)throw Error('Incomplete forecast grid.');
   for(const node of data){
    if(!Number.isFinite(node?.elevation))throw Error('Missing grid elevation.');
    atTime(node,time);
   }
   if(generation&&generation!==run&&missing.length<frontSize**2){
    // Avoid blending adjacent cells from different model cycles.
    for(const node of nodes.values())node.until=0;
    generation=run;
    return grid(p,time);
   }
   if(generation!==run)nodes.clear();
   generation=run;
   missing.forEach(({key},i)=>nodes.set(key,{data:data[i],run,stale,until:time+(stale?5:30)*minute}));
   // Evict distant history first, including on a return to the launch site.
   if(nodes.size>64){
    const cx=Math.round(p.x/spacing),cz=Math.round(p.z/spacing);
    const distance=key=>{const [i,j]=key.split(',').map(Number);return Math.max(Math.abs(i-cx),Math.abs(j-cz));};
    const ordered=[...nodes.keys()].sort((a,b)=>distance(a)-distance(b));
    for(const key of ordered.slice(64))nodes.delete(key);
   }
  }catch(error){retry=time+2*minute;throw error;}
 }
 function refresh(p,start){
  if(pending)return start===undefined?pending:pending.then(()=>refresh(p,start));
  if(start!==undefined){
   needToday=true;
   for(const node of nodes.values())if(node.data.hourly.time[0]*1000>start)node.until=0;
  }
  const time=now(),jobs=[grid({x:p.x,z:p.z},time)];
  if(time>=nextReports){
   nextReports=time+10*minute;
   jobs.push(json('/api/norway-observations').then(data=>{reports=parseReports(data);reportStatus=data.status??'ok';}).catch(()=>{reportStatus='unavailable';}));
  }
  pending=Promise.all(jobs).finally(()=>{pending=null;needToday=false;});
  return pending;
 }
 // A completed grid is anchored to forecast nodes, never to the camera.
 // While fetching a new row keep the last complete footprint.
 let footprint;
 function fronts(p,timestamp){
  const left=Math.round(p.x/spacing)-radius,top=Math.round(p.z/spacing)-radius;
  const points=[];
  const time=now();
  let stale=false;
  for(let j=0;j<frontSize;j++)for(let i=0;i<frontSize;i++){
   const x=left+i,z=top+j,node=nodes.get(x+','+z);
   if(!node)return footprint;
   if(node.stale||node.until<=time)stale=true;
   let column;
   try{column=atTime(node.data,timestamp);}catch{return footprint;}
   const s={...column,...position(x*spacing,z*spacing),timestamp};
   correctSurface(s,reports,time,undefined,groundMsl?.(x*spacing,z*spacing));
   const lcl=cloudBase(s.profile);
   const base=Math.max(50-site.elevationM,Math.min(3500,s.elevation-site.elevationM+lcl));
   const depth=Math.min(4000,Math.max(s.profile.inversion-lcl,350*s.cover/100));
   points.push({base,depth,radiation:s.profile.radiation,low:s.cover/100,mid:s.midCover/100,high:s.highCover/100});
  }
  footprint={x:left*spacing,z:top*spacing,spacing,points,timestamp,stale};
  return footprint;
 }
 function sampleSurface(p,timestamp,exclude){
  const x=p.x/spacing,z=p.z/spacing,i=Math.floor(x),j=Math.floor(z),time=now();
  let stale=false;
  function read(a,b){
   const node=nodes.get(a+','+b);
   if(!node)throw Error('Waiting for local forecast.');
   if(node.stale||time>=node.until)stale=true;
   return atTime(node.data,timestamp);
  }
  const row=b=>blend(read(i,b),read(i+1,b),x-i);
  const s={...blend(row(j),row(j+1),z-j),...position(p.x,p.z),timestamp,timezone,localHour:hourAt(timestamp),stale,mode:'route',provider:'MET Norway MEPS',run:generation};
  correctSurface(s,reports,time,exclude,groundMsl?.(p.x,p.z),p);
  s.reportStatus=reportStatus;
  const profile=s.profile,surface=profile.windLayers[0];
  s.wind=Math.hypot(surface.x,surface.z)/.514444;
  s.direction=(Math.atan2(-surface.x,surface.z)*180/Math.PI+360)%360;
  profile.surfaceOffset=s.elevation-site.elevationM;
  profile.inversion+=profile.surfaceOffset;
  for(const layer of [...profile.windLayers,...profile.sounding])layer.height+=profile.surfaceOffset;
  return s;
 }
 function sample(p,timestamp){
  const s=sampleSurface(p,timestamp),profile=s.profile;
  profile.live=liveForcing(profile);
  const field=fronts(p,timestamp);
  if(field){
   profile.fronts=field;
   if(field.timestamp===timestamp){
    s.cover=100*frontValue(field,p.x,p.z,'low');
    s.stale||=field.stale;
   }else s.stale=true;
  }
  return s;
 }
 return {refresh,sample,sampleSurface};
}
