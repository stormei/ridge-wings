import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {catalog,latestRun,readDAP,regionalPack,subsetURL} from './meps.js';

const minute=60000,hour=60*minute;
const osloDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Oslo'});
function archiveRun(date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid weather date');
 // 21 UTC on the preceding day includes midnight in both Oslo offsets.
 const day=new Date(Date.parse(date)-3*hour).toISOString().slice(0,10);
 return 'meps25epsarchive/'+day.replaceAll('-','/')+'/meps_det_2_5km_'+day.replaceAll('-','')+'T21Z.nc';
}
async function save(dir,file,data){
 await mkdir(dir,{recursive:true});
 const temp=file+'.'+process.pid+'.part';
 await writeFile(temp,JSON.stringify(data));await rename(temp,file);
}
export const identity='RidgeWings/1.0 ('+(process.env.RIDGE_WEATHER_CONTACT||'https://github.com/stormei/ridge-wings')+')';
export function cellKeys(input){
 const keys=input?.split(';');
 if(!keys?.length||keys.length>25||new Set(keys).size!==keys.length||
   keys.some(k=>!/^(-?[1-6]|0),(-?[1-6]|0)$/.test(k)))throw Error('Invalid weather cells');
 return keys;
}

export function mergeForecast(previous,current){
 if(!previous)return current;
 const time=current.hourly.time;
 const end=previous.hourly.time.indexOf(time[0]);
 if(end<1)return current;
 const hourly={};
 for(const key of Object.keys(current.hourly)){
  hourly[key]=previous.hourly[key].slice(Math.max(0,end-26),end).concat(current.hourly[key]);
 }
 return {...current,hourly};
}

// One publisher per deployment. Every cell in a generation comes from the
// same completed run. No partially downloaded field is served or persisted.
export function createWeatherCache({fetcher=fetch,now=Date.now,dir=process.env.RIDGE_WEATHER_DIR||'tmp/weather-cache',
 decode=bytes=>regionalPack(readDAP(bytes)),log=console.warn}={}){
 let active,pending,next=0,failed=false;
 let backfill;
 const file=dir&&join(dir,'meps-v1.json');
 const ready=(async()=>{
  if(!file)return;
  try{
   const data=JSON.parse(await readFile(file,'utf8'));
   if(data.cells?.['0,0']?.hourly?.time?.at(-1)*1000>now()&&Object.keys(data.cells).length===169){
    active=data;next=Math.min(data.checked+30*minute,now()+30*minute);
   }
  }catch(error){if(error.code!=='ENOENT')log('Weather cache unreadable, rebuilding');}
 })();
 async function request(url){
  const response=await fetcher(url,{headers:{'User-Agent':identity},signal:AbortSignal.timeout(240000)});
  if(!response.ok)throw Error('MET Norway archive HTTP '+response.status);
  return response;
 }
 async function download(run,last=30){
  return decode(new Uint8Array(await (await request(subsetURL(run,last))).arrayBuffer()));
 }
 // Historical downloads are an operator action. Player dates can only read
 // prepared days, so no arbitrary browsing can trigger upstream traffic.
 async function archive(date){
  const run=archiveRun(date);
  const cells=await download(run);
  await save(dir,join(dir,date+'.json'),{run,cells});
 }
 // An initial midday installation may not have an earlier model cycle
 // on disk. Fill the missing Oslo morning separately from the live path.
 async function addMorning(current){
  const date=osloDate.format(now());
  const run=archiveRun(date);
  const first=current.cells['0,0'].hourly.time[0]*1000;
  const start=Date.parse(date)-3*hour;
  if(first<=start||first-start>26*hour)return;
  let prior;
  try{prior=JSON.parse(await readFile(join(dir,date+'.json'),'utf8')).cells;}
  catch{prior=await download(run,Math.ceil((first-start)/hour));}
  if(current!==active)return;
  const cells={};
  for(const key in current.cells)cells[key]=mergeForecast(prior[key],current.cells[key]);
  active={...current,cells};
  await save(dir,file,active);
 }
 async function prepareDay(){
  const current=await warm();
  if(!file)return current;
  if(!backfill)backfill=addMorning(current).catch(e=>log('Earlier hours unavailable: '+e.message));
  await backfill;
  return active;
 }
 async function publish(){
  const run=latestRun(await (await request(catalog)).text());
  if(active?.run===run){
   active.checked=now();
  }else{
   const cells=await download(run);
   const hours=cells['0,0'].hourly.time;
   if(hours[0]*1000>now()||hours.at(-1)*1000<=now()||active&&run<active.run)throw Error('Unusable MET Norway cycle');
   const previous=active?.cells;
   for(const key in cells)cells[key]=mergeForecast(previous?.[key],cells[key]);
   active={run,cells,checked:now(),cycle:hours[0]*1000};backfill=null;
  }
  failed=false;
  next=now()+30*minute+Math.random()*2*minute;
  if(file){
   try{
    await save(dir,file,active);
   }catch{log('Weather disk cache unavailable, serving from memory');}
  }
 }
 async function warm({waitForRefresh=false}={}){
  await ready;
  if(now()>=next&&!pending){
   pending=publish().catch(e=>{
    failed=true;next=now()+5*minute;log('MET Norway refresh failed: '+e.message);
   }).finally(()=>{pending=null;});
  }
  if(waitForRefresh||!active||active.cells['0,0'].hourly.time.at(-1)*1000<=now())await pending;
  if(!active||active.cells['0,0'].hourly.time.at(-1)*1000<=now())throw Error('No valid MET Norway forecast');
  return active;
 }
 let history;
 async function read(keys,date,today=false){
  let data,stale=false;
  if(date){
   const run=archiveRun(date);
   if(history?.run!==run)history=JSON.parse(await readFile(join(dir,date+'.json'),'utf8'));
   data=history;
  }else{
   data=today?await prepareDay():await warm();
   const cycle=data.cycle??data.cells['0,0'].hourly.time.at(-1)*1000-30*hour;
   stale=failed||now()-data.checked>45*minute||now()-cycle>9*hour;
  }
  return {run:data.run,stale,columns:keys.map(key=>data.cells[key])};
 }
 return {read,warm,archive,prepareDay};
}
