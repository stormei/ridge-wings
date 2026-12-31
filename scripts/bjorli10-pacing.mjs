// Use unrounded RAF timestamps. Count all complete 10 s windows ending
// immediately before a callback, including the gap to that callback.
export function intervals(gaps){
 if(!gaps.length||gaps.some(ms=>!Number.isFinite(ms)||ms<=0))throw Error('Invalid RAF intervals');
 const sorted=[...gaps].sort((a,b)=>a-b);
 const times=[0];
 let worst=Infinity,at=null,start=0,run=0,streak=0;
 for(const ms of gaps){
  const end=times.at(-1)+ms;
  times.push(end);
  streak=Math.max(streak,run=ms>25?run+1:0);
  if(end<10000)continue;
  while(times[start]<end-10000)start++;
  const fps=(times.length-1-start)/10;
  if(fps<worst){worst=fps;at=end;}
 }
 const quantile=p=>sorted[Math.ceil(sorted.length*p)-1];
 return {count:gaps.length,fps:gaps.length*1000/times.at(-1),p95:quantile(.95),p99:quantile(.99),
  max:sorted.at(-1),over25:gaps.filter(ms=>ms>25).length,over50:gaps.filter(ms=>ms>50).length,
  worst10s:at===null?null:worst,worstEndMs:at,streak};
}

export function evaluateFlight(gaps,sizes,mode){
 if(sizes.length!==gaps.length||!['native','adaptive'].includes(mode))throw Error('Invalid quality trace');
 const total=intervals(gaps),legs=[],cuts=[];
 let t=0,leg=[];
 for(const ms of gaps){
  const i=Math.floor((t+1e-6)/21000);
  leg.push(ms);t+=ms;
  if(t+1e-6>=(i+1)*21000){
   legs.push(intervals(leg));leg=[];
   if(i%3!==2)cuts.push({ms:t,gap:ms});
  }
 }
 if(leg.length)legs.push(intervals(leg));
 const native=sizes.filter(s=>s==='1280x800 / 1280x800').length/sizes.length;
 const floor=sizes.every(s=>{
  const match=/^(\d+)x(\d+) \/ 1280x800$/.exec(s);
  return match&&+match[1]>=1152&&+match[2]>=720;
 });
 const checks={
  duration:t+1e-6>=63000,fps:total.fps>=59.5,p99:total.p99<=17.5,misses:total.over25/total.count<=.005,
  maximum:total.max<=50,rolling:total.worst10s>=58,native:native>=(mode==='native'?1:.95),floor
 };
 return {mode,total,legs,cuts,native,checks,passed:Object.values(checks).every(Boolean)};
}
