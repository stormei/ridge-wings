// Shared by both revisions. The camera retraces the same 601 poses in
// reverse with no jump between legs. Physics stays paused in scenery review.
import {evaluateFlight,intervals} from './bjorli10-pacing.mjs';
export function assessReplay({gaps,sizes,hidden,renderer,legs,diagnostic}){
 const quality=evaluateFlight(gaps,sizes,'native');
 // The live driver cuts at 21 seconds. This driver reverses at 20 seconds.
 const groups=Array.from({length:legs},()=>[]);
 let time=0;
 for(const gap of gaps){
  const i=Math.min(legs-1,Math.floor((time+1e-6)/20000));
  groups[i].push(gap);
  time+=gap;
 }
 const checks={...quality.checks,duration:time+1e-6>=20000*legs&&time-gaps.at(-1)<20000*legs&&time>=63000,
  visible:!hidden,webgpu:renderer==='webgpu',uninstrumented:!diagnostic};
 const sorted=[...gaps].sort((a,b)=>a-b);
 return {total:quality.total,median:sorted[Math.ceil(sorted.length*.5)-1],
  over33:gaps.filter(v=>v>33.33).length,legs:groups.map(g=>g.length?intervals(g):null),
  native:quality.native,checks,passed:Object.values(checks).every(Boolean)};
}

// Serialized into Playwright. Avoid per-frame screenshots, sorting, or
// console calls. Use wall time to advance the path through missed frames.
export async function timeReplay({poses,legs,diagnostic}){
 const canvas=document.querySelector('#game'),data=canvas.dataset;
 const trace=diagnostic?canvas.stallTrace:null;
 if(diagnostic&&!trace)throw Error('Stall instrumentation unavailable');
 const row=poses[0].slice(),track=[row],gaps=[],sizes=[],frames=[];
 let hidden=document.hidden;
 const visibility=()=>{hidden=true;};
 document.addEventListener('visibilitychange',visibility);
 const tick=()=>new Promise(requestAnimationFrame);
 const start=await tick();
 trace?.reset(start);
 let last=start;
 while(last-start<20000*legs-1e-6){
  const now=await tick();
  gaps.push(now-last);
  sizes.push(data.meResolution);
  last=now;
  const t=Math.min(legs,(now-start)/20000);
  const k=600*(1-Math.abs(t%2-1)),i=Math.min(599,Math.floor(k));
  for(let j=0;j<14;j++)row[j]=poses[i][j]+(poses[i+1][j]-poses[i][j])*(k-i);
  for(const j of [3,10]){
   const norm=Math.hypot(...row.slice(j,j+4));
   for(let n=j;n<j+4;n++)row[n]/=norm;
  }
  canvas.flightViewTrack.load(track);
  if(now-start+1e-6>=1000*frames.length){
   const mirror=JSON.parse(data.lakeMirror||'null');
   frames.push({ms:now-start,x:row[7],y:row[8],z:row[9],
    clouds:data.cloudResolution,trees:data.vegetationMode,march:data.cloudMarch,
    mirror:mirror&&mirror.width+'x'+mirror.height,waterPasses:mirror?.passes,
    crowns:Number(data.sceneryShadowTrees),shadows:data.sceneryShadows,heap:performance.memory?.usedJSHeapSize});
  }
 }
 document.removeEventListener('visibilitychange',visibility);
 return {renderer:data.renderer,ktx:data.ktx2Maps,format:data.ktx2Format,frames,gaps,sizes,
  hidden,legs,diagnostic,start,end:last};
}
