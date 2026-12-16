// Babylon publishes completed WebGPU timestamps in nanoseconds. This is a
// whole-frame measurement, including all passes between beginFrame/endFrame.
// Reuse one capture when multiple diagnostics observe the same device.
const observers=new WeakMap();

export function createWaterGpuTimer(renderer,{
 metric='waterFrameGpuMs',sampleEvery=30,statusKey='waterGpuTiming',samplesKey='waterGpuSamples'
}={}){
 const {engine}=renderer,data=renderer.domElement.dataset;
 delete data[metric];
 data[samplesKey]='0';
 if(!engine?.isWebGPU||!engine.getCaps().timerQuery||
    // A whole frame cannot be reported as a single reflection or named pass.
    metric==='waterReflectionGpuMs'||/^pass\d+GpuMs$/.test(metric)){
  data[statusKey]='unavailable';
  return {begin(){},end(){},dispose(){}};
 }
 // A whole-frame Babylon capture also enables timestamps on every
 // intermediate render pass. Suspend it between diagnostic samples when
 // there is no other observer that needs the same capture.
 let sampling=false;
 function capture(enabled){
  if(sampling===enabled)return;
  sampling=enabled;
  const users=observers.get(engine)??0;
  const next=users+(enabled?1:-1);
  if(next)observers.set(engine,next);
  else observers.delete(engine);
  if(!engine.isDisposed&&(!users||!next))engine.captureGPUFrameTime(enabled);
 }
 capture(true);
 const counter=engine.getGPUFrameTimeCounter();
 const interval=Math.max(1,Math.floor(sampleEvery));
 let last=counter.count,wait=0,samples=0,average=0,disposed=false,unusable=0;
 data[statusKey]='pending';
 return {
  begin(){
   // The result normally arrives several frames later. Poll without
   // waiting for a query or counting the same result across frames.
   if(disposed)return;
   if(wait>0){
    if(--wait===0&&!sampling){
     last=counter.count;
     capture(true);
    }
    return;
   }
   if(counter.count===last)return;
   last=counter.count;
   const ms=counter.current/1e6;
   // Some adapters advertise timestamps yet repeatedly resolve to zero.
   // Exclude unusable readings and stop paying for permanently empty queries.
   if(!Number.isFinite(ms)||ms<.005){
    if(++unusable>=4){
     delete data[metric];
     data[statusKey]='unavailable';
     disposed=true;
     capture(false);
    }
    return;
   }
   unusable=0;
   average=samples?average*.8+ms*.2:ms;
   data[metric]=average.toFixed(2);
   data[samplesKey]=String(++samples);
   data[statusKey]='available';
   wait=interval-1;
   if(metric==='flightGpuMs'&&wait>1)capture(false);
  },
  // Babylon submits and resolves the query in engine.endFrame().
  end(){},
  dispose(){
   if(disposed)return;
   disposed=true;
   capture(false);
  }
 };
}
