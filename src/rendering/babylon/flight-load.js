// Govern optional preparation only. Never change render resolution, LOD,
// sample counts, visible draws, physics, or hard streaming deadlines.
export function createFlightLoad(limit){
 const stats={frames:0,level:0,cpuMs:0,gpuMs:null,constrained:0,critical:0,changes:0,worldMs:4.6};
 let cpu,lastGpu=-Infinity,stable=0,rising=0;
 function reset(){
  cpu=undefined;rising=stable=0;
  lastGpu=-Infinity;
  stats.level=0;stats.cpuMs=0;stats.gpuMs=null;stats.worldMs=4.6;
 }
 function observe(ms,gpu,pacing){
  if(!Number.isFinite(ms)||ms<0||ms>=150){reset();return;}
  stats.frames++;
  // Clip isolated startup spikes and decay more slowly on recovery.
  const cost=Math.min(ms,limit*2);
  cpu??=cost;
  cpu+=(cost-cpu)*(cost>cpu ? .25 : .1);

  stats.cpuMs=Math.round(cpu*100)/100;
  if(Number.isFinite(gpu)&&gpu>0){stats.gpuMs=gpu;lastGpu=stats.frames;}
  if(stats.frames-lastGpu>=120)stats.gpuMs=null;
  const ratio=Math.max(cpu,stats.gpuMs??0)/limit;
  // The CPU sample includes simulation and streaming before submission.
  // Steady moderate demand can never accumulate into critical pressure.
  const level=stats.level;
  const wanted=pacing||ratio>=1.12?2:ratio>=.98?1:0;
  rising=wanted>level?rising+1:0;
  const recovery=level===2?1.06:.93;
  stable=level&&!pacing&&ratio<recovery?stable+1:0;
  if(rising>=4){stats.level++;rising=0;}
  if(stable>=8){stats.level--;stable=0;}
  if(stats.level!==level)stats.changes++;
  if(stats.level)stats.constrained++;
  if(stats.level===2)stats.critical++;
  stats.worldMs=[4.6,3.8,3.1][stats.level];
 }
 return {stats,observe,reset};
}
