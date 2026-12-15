// Synthetic CPU baseline: excludes rendering, network and real terrain lookup.
import {performance} from 'node:perf_hooks';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
const scenarios={flat:()=>0,ridge:x=>400*Math.exp(-((x/550)**2)),valley:(x,z)=>300+250*Math.sin(x/1200)+100*Math.cos(z/900)};
for(const [scenario,height] of Object.entries(scenarios))for(const atmosphere of ['legacy','fair','blue','stable']){
 const f=createSoaringWeather({height});f.configure({atmosphere,windFrom:270,windMps:8,sun:{x:.6,y:.8,z:0}});f.setTime(230);
 const durations=[];let min=Infinity,max=-Infinity;
 for(let i=0;i<600;i++){
  const p={x:(i%23-11)*140,y:1000,z:(Math.floor(i/23)-11)*140};
  const start=performance.now(),air=f.sample(p);durations.push(performance.now()-start);
  min=Math.min(min,air.up);max=Math.max(max,air.up);
 }
 durations.sort((a,b)=>a-b);
 console.log(JSON.stringify({scenario,atmosphere,samples:600,p50Ms:+durations[300].toFixed(3),p95Ms:+durations[570].toFixed(3),maxMs:+durations[599].toFixed(3),airRange:[+min.toFixed(2),+max.toFixed(2)],...f.stats()}));
}
