// Opt-in CPU profiling; no simulation or rendering changes.
export function createWeatherPerformance(){
 if(new URLSearchParams(location.search).get('weatherperf')!=='1')return {measure:(_name,fn)=>fn(),status(){}};
 const panel=document.createElement('div');panel.style.cssText='position:fixed;top:130px;left:15px;z-index:20000;background:#071c2eee;color:white;padding:10px;font:12px monospace';
 const button=document.createElement('button');button.textContent='Restart weather profile (30 seconds)';
 const output=document.createElement('pre');panel.append(button,output);document.body.append(panel);
 let start=performance.now(),last=0,rows=new Map(),workerStatus={};
 button.onclick=()=>{start=performance.now();last=0;rows.clear();};
 for(const type of ['keydown','pointerdown','pointerup'])panel.addEventListener(type,e=>e.stopPropagation());
 function report(){
  const elapsed=Math.min(30,(performance.now()-start)/1000);
  output.textContent=`CPU WEATHER PROFILE · ${elapsed.toFixed(1)} / 30 seconds\nRidge worker: ${JSON.stringify(workerStatus)}\nNested timings overlap; not GPU timing\nname | calls | mean ms | p95 ms | max ms | ms/second\n`+[...rows].map(([name,a])=>{
   const sorted=[...a].sort((x,y)=>x-y),sum=a.reduce((x,y)=>x+y,0);
   return `${name} | ${a.length} | ${(sum/a.length).toFixed(3)} | ${sorted[Math.ceil(a.length*.95)-1].toFixed(3)} | ${sorted.at(-1).toFixed(3)} | ${(sum/Math.max(.001,elapsed)).toFixed(2)}`;
  }).join('\n');
 }
 return {status(value){workerStatus={...value};},measure(name,fn){
  const now=performance.now();if(now-start>30000){if(last!==Infinity){report();last=Infinity;}return fn();}
  const t=performance.now();try{return fn();}finally{
   const a=rows.get(name)||[];a.push(performance.now()-t);rows.set(name,a);
   if(now-last>1000){last=now;report();}
  }
 }};
}
