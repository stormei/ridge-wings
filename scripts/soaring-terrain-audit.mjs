// Real DEM field audit. Prescribed circular tracks, NOT a JSBSim autopilot test.
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {runScenario} from './ls8-flight-suite.mjs';
const cache='/private/tmp/ridgewings-weather-dem';
await mkdir(cache,{recursive:true});
const tile=(lat,lon)=>({x:(lon+180)/360*2048,y:(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2048});
async function terrain(site){
 const center=tile(site.lat,site.lon),tiles=new Map(),hashes={};
 await Promise.all(Array.from({length:25},async(_,i)=>{
  const x=Math.floor(center.x)+i%5-2,y=Math.floor(center.y)+Math.floor(i/5)-2,key=`11-${x}-${y}`;
  let bytes;try{bytes=await readFile(`${cache}/${key}.png`);}catch{
   const response=await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/${x}/${y}.png`);
   if(!response.ok)throw Error(`${key}: ${response.status}`);
   bytes=Buffer.from(await response.arrayBuffer());await writeFile(`${cache}/${key}.png`,bytes);
  }
  hashes[key]=createHash('sha256').update(bytes).digest('hex');tiles.set(`${x}:${y}`,decodeRgbPng(bytes));
 }));
 return {hashes,height(x,z){
  const t=tile(site.lat-z/111320,site.lon+x/(111320*Math.cos(site.lat*Math.PI/180))),tx=Math.floor(t.x),ty=Math.floor(t.y),d=tiles.get(`${tx}:${ty}`);
  if(!d)throw Error('Audit exceeded downloaded terrain');
  const fx=(t.x-tx)*255,fy=(t.y-ty)*255,ix=Math.floor(fx),iy=Math.floor(fy),u=fx-ix,v=fy-iy;
  const h=(a,b)=>{const n=(Math.min(255,b)*d.width+Math.min(255,a))*d.channels;return d.out[n]*256+d.out[n+1]+d.out[n+2]/256-32768;};
  return (h(ix,iy)*(1-u)+h(ix+1,iy)*u)*(1-v)+(h(ix,iy+1)*(1-u)+h(ix+1,iy+1)*u)*v-site.elevation;
 }};
}
const report={limitations:'Actual z11 Terrarium DEM, airport-relative heights. Uniform unknown land class; water mask absent. Prescribed orbit follows the reported core, not a pilot/controller or JSBSim flight. Sink assumptions 0.8/1.1/1.4 m/s are sensitivity references, not a validated banked LS8 polar. FDM tests are separate uniform-air tests. Timings are Node CPU only.',sites:{}};
for(const site of [{name:'Bjorli',lat:62.235,lon:8.245278,elevation:583},{name:'Schänis',lat:47.1717,lon:9.03944,elevation:416}]){
 const dem=await terrain(site),cases={};
 for(const atmosphere of ['fair','blue','stable'])for(const night of [false,true]){
  const f=createSoaringWeather({height:dem.height});
  f.configure({atmosphere,windMps:4,windFrom:270,turbulence:0,cover:.3,hourOfDay:night?0:14,sun:night?{x:0,y:-1,z:0}:{x:.4,y:.8,z:.3}});f.setTime(900);
  const start=performance.now(),sources=f.sources({x:0,y:900,z:0}).filter(t=>t.ground<700&&t.top>1000);
  const ranked=sources.map(t=>({t,w:f.thermal({x:t.x,y:900,z:t.z})})).sort((a,b)=>b.w-a.w);
  const best=ranked[0];let orbit=null;
  if(best){
   const values=[];let missing=0;
   for(let s=0;s<180;s+=2){
    f.setTime(900+s);const t=f.sources({x:best.t.sourceX,y:900,z:best.t.sourceZ}).find(t=>t.id===best.t.id);
    if(!t){missing++;continue;}
    const a=s*25/80;values.push(f.thermal({x:t.x+80*Math.cos(a),y:900,z:t.z+80*Math.sin(a)}));
   }
   orbit={samples:values.length,missing,meanLift:values.reduce((a,b)=>a+b,0)/Math.max(1,values.length),minLift:Math.min(...values),maxLift:Math.max(...values)};
   orbit.netSensitivity={sink08:orbit.meanLift-.8,sink11:orbit.meanLift-1.1,sink14:orbit.meanLift-1.4};
  }
  cases[`${atmosphere}-${night?'night':'day'}`]={sources:sources.length,peak:best?.w??0,orbit,cpuMs:performance.now()-start};
 }
 const ridge=createSoaringWeather({height:dem.height});
 ridge.configure({atmosphere:'fair',windMps:8,turbulence:0,sun:{x:0,y:-1,z:0}});
 let best={lift:-Infinity};
 for(let x=-4000;x<=4000;x+=800)for(let z=-4000;z<=4000;z+=800)for(const direction of [0,90,180,270]){
  ridge.configure({windFrom:direction});const p={x,z,y:dem.height(x,z)+150},lift=ridge.sample(p).ridge;
  if(lift>best.lift)best={lift,direction,p};
 }
 ridge.configure({windFrom:(best.direction+180)%360});best.reverse=ridge.sample(best.p).ridge;
 ridge.configure({windFrom:best.direction});best.aloft=ridge.sample({...best.p,y:best.p.y+1500}).ridge;
 report.sites[site.name]={cases,ridge:best,demHashes:dem.hashes};
}
// Independent FDM sign/magnitude check, not the prescribed orbit above.
report.fdm={};
for(const up of [0,2,-2]){
 const samples=runScenario({duration:90,solveLaunch:true,events:[{start:0,end:100,properties:{'atmosphere/wind-down-fps':-up/.3048}}]});
 const late=samples.filter(s=>s.t>=60);
 report.fdm[up]={meanVerticalMps:late.reduce((a,s)=>a+s.vs*.3048,0)/late.length,meanCasKts:late.reduce((a,s)=>a+s.speed,0)/late.length};
}
report.checks={
 nightSuppression:Object.values(report.sites).every(s=>s.cases['fair-night'].peak===0),
 daytimeLiftPresent:Object.values(report.sites).every(s=>s.cases['fair-day'].orbit?.meanLift>0),
 ridgeDirection:Object.values(report.sites).every(s=>s.ridge.lift>0&&s.ridge.reverse<0),
 ridgeHeightDecay:Object.values(report.sites).every(s=>s.ridge.aloft<s.ridge.lift*.3),
 fdmUpdraft:report.fdm[2].meanVerticalMps-report.fdm[0].meanVerticalMps>1.5,
 fdmSink:report.fdm[-2].meanVerticalMps-report.fdm[0].meanVerticalMps< -1.5,
};
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('../docs/soaring-terrain-audit.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
if(Object.values(report.checks).includes(false))process.exitCode=1;
