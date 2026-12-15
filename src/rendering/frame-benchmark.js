import {summarizeFrames} from './frame-statistics.js';
// Timed windows, rather than opportunistic 120-frame snapshots. A benchmark
// never mixes camera views, render sizes or tree settings, or hidden tabs.
export function createFrameBenchmark({warmupMs=5000,durationMs=12000}={}){
 let state=null;
 return {
  start(now,context,{prepareMs=0}={}){state={phase:prepareMs?'preparing':'warming',signature:context.signature,baseSignature:context.baseSignature??context.signature,context,stableSince:now,frames:[],warmupMs,durationMs,prepareMs};return state;},
  sample(frame,context){
   if(!state||['complete','invalid'].includes(state.phase))return state;
   if(context.hidden||context.focused===false||(state.phase==='preparing'?(context.baseSignature??context.signature)!==state.baseSignature:context.signature!==state.signature)){state.phase='invalid';state.reason=context.hidden?'Tab became hidden':context.focused===false?'Simulator window lost focus':'View, resolution or tree setting changed';return state;}
   if(state.phase==='preparing'){
    if(!context.ready)state.stableSince=frame.now;
    else if(frame.now-state.stableSince>=state.prepareMs){state.phase='warming';state.signature=context.signature;state.stableSince=frame.now;}
    return state;
   }
   if(!context.ready){state.phase='warming';state.stableSince=frame.now;state.frames=[];return state;}
   if(state.phase==='warming'){
    if(frame.now-state.stableSince<warmupMs)return state;
    state.phase='measuring';state.context={...context};state.startedAt=frame.now;state.frames=[];return state;
   }
   if(frame.gap>0)state.frames.push(frame);
   if(frame.now-state.startedAt<durationMs)return state;
   state.phase='complete';state.result={...summarizeFrames(state.frames),frames:state.frames.length,elapsedMs:frame.now-state.startedAt,warmupMs,context:state.context,frameTimesMs:state.frames.map(frame=>frame.gap),slowFrames:state.frames.filter(frame=>frame.gap>40).map(frame=>({atMs:frame.now-state.startedAt,frameMs:frame.gap,previousCpuMs:frame.cpu,renderSubmissionMs:frame.render,stages:frame.stages})),contextAtEnd:context};
   return state;
  },
  cancel(){if(state){state.phase='invalid';state.reason='Stopped by user';}},
  get state(){return state;},
 };
}
