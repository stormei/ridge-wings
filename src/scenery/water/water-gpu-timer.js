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
 const users=observers.get(engine)??0;
 if(!users)engine.captureGPUFrameTime(true);
 observers.set(engine,users+1);
 const counter=engine.getGPUFrameTimeCounter();
 const interval=Math.max(1,Math.floor(sampleEvery));
 let last=counter.count,wait=0,samples=0,average=0,disposed=false;
 data[statusKey]='pending';
 return {
  begin(){
   // The result normally arrives several frames later. Poll without
   // waiting for a query or counting the same result across frames.
   if(disposed)return;
   if(wait>0){wait--;return;}
   if(counter.count===last)return;
   last=counter.count;
   const ms=counter.current/1e6;
   if(!Number.isFinite(ms)||ms<0)return;
   average=samples?average*.8+ms*.2:ms;
   data[metric]=average.toFixed(2);
   data[samplesKey]=String(++samples);
   data[statusKey]='available';
   wait=interval-1;
  },
  // Babylon submits and resolves the query in engine.endFrame().
  end(){},
  dispose(){
   if(disposed)return;
   disposed=true;
   const left=observers.get(engine)-1;
   if(left)observers.set(engine,left);
   else{
    observers.delete(engine);
    if(!engine.isDisposed)engine.captureGPUFrameTime(false);
   }
  }
 };
}
