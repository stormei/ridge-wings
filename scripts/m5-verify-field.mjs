// Independent holdout. NOAA IGRA station launches throughout
// 2025, sampled at each station's own observed geopotential heights.
// Pass --fetch once to download the four rolling station archives.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createInterface} from 'node:readline';
import {once} from 'node:events';

const cwd=fileURLToPath(new URL('../',import.meta.url));
const ids=['1010','1241','1400','1415'],levels=[850,700,500];
const launches=new Map();
mkdirSync(cwd+'tmp',{recursive:true});
for(const id of ids){
 const path=cwd+'tmp/m5qa'+id+'.zip';
 if(!existsSync(path)&&process.argv.includes('--fetch')){
  const url='https://www.ncei.noaa.gov/pub/data/igra/data/data-por/NOM0000'+id+'-data.txt.zip';
  execFileSync('curl',['--fail','--silent','--show-error','--location','--remove-on-error',url,'-o',path]);
 }
 const unzip=spawn('unzip',['-p',path],{stdio:['ignore','pipe','inherit']});
 const closed=once(unzip,'close');
 let column;
 for await(const line of createInterface({input:unzip.stdout})){
  if(line.startsWith('#')){
   column=null;
   const [station,year,month,day,hour]=line.split(/\s+/);
   if(year!=='2025'||!['00','12'].includes(hour))continue;
   assert.equal(station,'#NOM0000'+id);
   const key=[year,month,day].join('-')+'T'+hour+':00:00Z';
   if(!launches.has(key))launches.set(key,{});
   const lat=Number(line.slice(55,62))/10000,lon=Number(line.slice(63,71))/10000;
   assert.ok(lat>55&&lat<71&&lon>2&&lon<18);
   column=launches.get(key)[id]={lat,lon};
  }else if(column){
   const p=Number(line.slice(9,15))/100,h=Number(line.slice(16,21));
   const from=Number(line.slice(40,45)),speed=Number(line.slice(46,51))/10;
   if(levels.includes(p)&&h>0&&from>=0&&from<=360&&speed>=0)column[p]={h,from,speed};
  }
 }
 assert.equal((await closed)[0],0);
}
const cases=[...launches].filter(([,row])=>ids.every(id=>levels.every(p=>row[id]?.[p])));
const digest=createHash('sha256').update(JSON.stringify(cases)).digest('hex');
console.log({launches:cases.length,digest});
assert.equal(cases.length,538);
assert.equal(digest,'80ea5332785827495ece911f4694b6e45a31a127fbd5bf7adda6b3b3e05cc96d',
 'NOAA records changed. Review input changes before comparing to the M5 results.');
async function evaluate(dir,current){
 const load=name=>import(pathToFileURL(dir+'/src/atmosphere/'+name+'.js'));
 const {decodeWeather,weatherProfileAt}=await load('weather-import');
 const {setImportedAtmosphere}=await load('atmosphere-profile');
 const {createSoaringWeather}=await load('soaring-weather');
 const errors=[],temporal=[];
 const reports=new Map(cases);
 for(const [time,columns] of cases)for(const held of ids){
  const origin=columns[held];
  function profile(id,top,data=columns){
   // Supply calm placeholders at 10 m. Only the 850 hPa level and above
   // enter these probes. All columns share a sea-level height datum.
   const hourly={time:[Date.parse(time)/1000],wind_speed_10m:[0],wind_direction_10m:[0],
    temperature_2m:[5],dew_point_2m:[2],cloud_cover:[0],cloud_cover_low:[0],
    cloud_cover_mid:[0],cloud_cover_high:[0],visibility:[12000]};
   for(const p of levels.slice(0,top)){
    const {h,from,speed}=columns[id][p],suffix='_'+p+'hPa';
    hourly['wind_speed'+suffix]=[speed*3600/1852];
    hourly['wind_direction'+suffix]=[from];
    hourly['geopotential_height'+suffix]=[h];
   }
   return decodeWeather({hourly},{mode:'historical',date:time.slice(0,10),hour:Number(time.slice(11,13)),elevation:0}).profile;
  }
  const regions=ids.filter(id=>id!==held).map(id=>{
   const {lat,lon}=columns[id];
   return {x:111320*(lon-origin.lon)*Math.cos((lat+origin.lat)*Math.PI/360),
    z:111320*(origin.lat-lat),windLayers:profile(id,3).windLayers};
  });
  for(const retained of [1,3]){
   setImportedAtmosphere({...profile(held,retained),regions});
   const model=createSoaringWeather({height:()=>0});
   model.configure({atmosphere:'imported',windMps:0,windFrom:0,turbulence:0,terrainFlow:false});
   for(const p of [700,500]){
    const {h,from,speed}=origin[p];
    const {x,z}=model.ridgeAt({x:0,y:h,z:0}).w;
    const radians=from*Math.PI/180;
    const error=Math.hypot(x+speed*Math.sin(radians),z-speed*Math.cos(radians));
    assert.ok(Number.isFinite(error));
    if(retained===3)assert.ok(error<.001,'complete column control');
    else errors.push({held,p,error,time});
   }
  }
  // Withhold the middle observation across all sites. Compose a 24 h
  // timeline directly since production imports stop on missing hours.
  const now=Date.parse(time),dt=43200000;
  const previous=reports.get(new Date(now-dt).toISOString().replace('.000',''));
  const next=reports.get(new Date(now+dt).toISOString().replace('.000',''));
  if(!previous||!next)continue;
  function timeline(id,top){
   const rows=[{timestamp:now-dt,profile:profile(id,top,previous)},
    {timestamp:now+dt,profile:profile(id,top,next)}];
   return {...rows[0],timeline:rows};
  }
  const stations=ids.filter(id=>id!==held).map((id,i)=>({x:regions[i].x,z:regions[i].z,snapshot:timeline(id,3)}));
  const center=timeline(held,1);
  const result=current?weatherProfileAt({...center,regions:stations},43200):{
   ...weatherProfileAt(center,43200),regions:stations.map(({x,z,snapshot})=>({x,z,windLayers:weatherProfileAt(snapshot,43200).windLayers}))};
  setImportedAtmosphere(result);
  const model=createSoaringWeather({height:()=>0});
  model.configure({atmosphere:'imported',windMps:0,windFrom:0,turbulence:0,terrainFlow:false});
  for(const p of [700,500]){
   const {h,from,speed}=origin[p];
   const {x,z}=model.ridgeAt({x:0,y:h,z:0}).w;
   const angle=from*Math.PI/180;
   temporal.push({held,p,time,error:Math.hypot(x+speed*Math.sin(angle),z-speed*Math.cos(angle))});
  }
 }
 return {errors,temporal};
}
const revisions=['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','working'];
const all=[],metrics=[];
for(const rev of revisions){
 const dir=rev==='working'?cwd:mkdtempSync(cwd+'tmp/m5-wind-');
 try{
  if(rev!=='working'){
   const path=dir+'/source.tar';
   execFileSync('git',['archive','--output='+path,rev,'src/atmosphere'],{cwd});
   execFileSync('tar',['-xf',path,'-C',dir]);
  }
  const {errors:rows,temporal}=await evaluate(dir,rev==='working'||rev==='2dca4e0');
  all.push(rows);
  const rms=values=>Math.sqrt(values.reduce((sum,r)=>sum+r.error**2,0)/values.length);
  const winter=r=>r.time.slice(5,7)<='02';
  const months=Array.from({length:12},(_,i)=>rms(rows.filter(r=>Number(r.time.slice(5,7))===i+1)));
  assert.equal(rows.length,4304);
  assert.equal(rows.filter(winter).length,680);
  assert.equal(temporal.length,2656);
  assert.equal(temporal.filter(winter).length,408);
  const stats={
   rev,months,janFeb:rms(rows.filter(winter)),janFebTemporal:rms(temporal.filter(winter)),
   janFebTemporalN:temporal.filter(winter).length,temporal:rms(temporal),temporalN:temporal.length,
   n:rows.length,rms:rms(rows),byStation:ids.map(id=>rms(rows.filter(r=>r.held===id))),
   byPressure:[700,500].map(p=>rms(rows.filter(r=>r.p===p))),worst:Math.max(...rows.map(r=>r.error))
  };
  metrics.push(stats);
  console.log(JSON.stringify(stats));
 }finally{if(rev!=='working')rmSync(dir,{recursive:true});}
}
console.log('Improved vs M4',all[5].filter((r,i)=>r.error<all[4][i].error).length);

for(const metric of ['rms','temporal','janFeb','janFebTemporal']){
 for(const baseline of metrics.slice(0,-1))assert.ok(metrics[5][metric]<baseline[metric],metric);
}
for(const group of ['months','byStation']){
 metrics[5][group].forEach((value,i)=>assert.ok(value<metrics[4][group][i],group+' '+i));
}
