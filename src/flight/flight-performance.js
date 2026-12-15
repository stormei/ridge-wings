import {summarizeFrames} from '../rendering/frame-statistics.js';
export {summarizeFrames} from '../rendering/frame-statistics.js';
import {createFrameBenchmark} from '../rendering/frame-benchmark.js';
export function createFlightPerformance(canvas){
 const params=new URLSearchParams(location.search),enabled=params.get('perf')==='1'||params.get('airfieldinspect')==='1';
 if(!enabled)return {startBenchmark(){},cancelBenchmark(){},measure(name,fn){return fn();},begin(){},end(){},render(fn){return fn();}};
 const panel=document.createElement('output');panel.style.cssText='position:fixed;bottom:60px;left:16px;z-index:20000;background:#071c2eee;color:white;padding:12px;font:12px monospace;white-space:pre;pointer-events:none';document.body.append(panel);
 let stageTotals={},start=0,previous=null,gap=0,render=0,frames=[],benchmarkContext=null,nowMs=0,stages={},previousWork=null;
 const benchmark=createFrameBenchmark();
 function context(){const c=benchmarkContext?.()||{};return {...c,hidden:document.hidden,focused:typeof document.hasFocus==='function'?document.hasFocus():true,baseSignature:JSON.stringify([c.view,c.trees,c.photo,canvas.width,canvas.height,canvas.dataset.renderScale]),signature:JSON.stringify([c.view,c.trees,c.photo,canvas.width,canvas.height,canvas.dataset.renderScale,c.cloudResolution]),width:canvas.width,height:canvas.height};}
 return {startBenchmark(getContext){benchmarkContext=getContext;benchmark.start(performance.now(),context(),{prepareMs:canvas.dataset.flightBenchmarkState==='complete'?0:30000});canvas.dataset.flightBenchmarkState=benchmark.state.phase;delete canvas.dataset.flightBenchmark;},cancelBenchmark(){benchmark.cancel();},get lastFrame(){return previousWork;},measure(name,fn){const t=performance.now();try{return fn();}finally{stages[name]=(stages[name]||0)+performance.now()-t;}},begin(now){stages={};nowMs=now;start=performance.now();gap=previous===null?0:now-previous;previous=now;render=0;},
 render(fn){const t=performance.now();try{return fn();}finally{render+=performance.now()-t;}},
 end(){
 if(benchmarkContext){
  const state=benchmark.sample({now:nowMs,gap,cpu:previousWork?.cpu??0,render:previousWork?.render??0,stages:previousWork?.stages??{}},context());
  if(canvas.dataset.flightBenchmarkState!==state.phase)canvas.dataset.flightBenchmarkState=state.phase;
  if(state.phase==='complete'){canvas.dataset.flightBenchmark=JSON.stringify(state.result);benchmarkContext=null;}
  if(state.phase==='invalid'){canvas.dataset.flightBenchmark=JSON.stringify({invalid:true,reason:state.reason});benchmarkContext=null;}
 }
 previousWork={cpu:performance.now()-start,render,stages};
 if(document.hidden||gap<=0){frames=[];stageTotals={};return;}for(const [name,ms] of Object.entries(stages))stageTotals[name]=(stageTotals[name]||0)+ms;frames.push({gap,cpu:performance.now()-start,render});if(frames.length<120)return;
 const s=summarizeFrames(frames);canvas.dataset.flightPerformance=JSON.stringify({...s,stages:Object.fromEntries(Object.entries(stageTotals).map(([name,ms])=>[name,ms/frames.length]))});
 panel.textContent=`FLIGHT PERFORMANCE (${frames.length} frames)\n${s.fps.toFixed(1)} FPS · frame p95 ${s.p95.toFixed(1)} ms\nJS + render submission ${s.cpu.toFixed(1)} ms\nRender submission ${s.render.toFixed(1)} ms (not GPU timing)\nFrames >50 ms: ${s.stalls}\nLake terrain mask: ${new URLSearchParams(location.search).get('laketerrain')==='0'?'off':'on'}`;frames=[];stageTotals={};
 }};
}
