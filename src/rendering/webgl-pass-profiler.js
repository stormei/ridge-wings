import {createWaterGpuTimer} from '../scenery/water/water-gpu-timer.js';

// Opt-in asynchronous queries. Measure one named pass per frame so nested
// scene/reflection renders never create overlapping TIME_ELAPSED queries.
const profiles=new WeakMap();
export function webglPassProfiler(renderer){
 if(profiles.has(renderer))return profiles.get(renderer);
 const enabled=new URLSearchParams(location.search).get('passprofile')==='1';
 const timers=new Map(),results={},names=[];let selected=null,frame=0,sample=0;
 const profile={
  begin(){selected=names.length&&frame++%8===0?names[sample++%names.length]:null;},
  measure(name,draw){
   if(!enabled)return draw();
   if(!timers.has(name)){
    names.push(name);timers.set(name,createWaterGpuTimer(renderer,{metric:`pass${names.length}GpuMs`,statusKey:`pass${names.length}Timing`,samplesKey:`pass${names.length}Samples`,sampleEvery:1}));
   }
   if(selected!==name)return draw();
   const timer=timers.get(name),index=names.indexOf(name)+1;timer.begin();
   try{return draw();}finally{
    timer.end();const data=renderer.domElement.dataset;
    results[name]={gpuMs:Number(data[`pass${index}GpuMs`])||null,samples:Number(data[`pass${index}Samples`])||0,status:data[`pass${index}Timing`]};
    data.webglPassProfile=JSON.stringify(results);
   }
  },
  dispose(){for(const timer of timers.values())timer.dispose();profiles.delete(renderer);}
 };
 profiles.set(renderer,profile);return profile;
}
