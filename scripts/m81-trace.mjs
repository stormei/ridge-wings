// Opt-in only. Keep allocation and pipeline diagnostics out of pace runs.
export async function traceTransitions(page){
 await page.addInitScript(()=>{
  const counts={},trace=[],events=[];
  window.transitionTrace={trace,events};
  for(const key of ['createRenderPipeline','createRenderPipelineAsync','createTexture','createBindGroup','createBuffer']){
   const fn=GPUDevice.prototype[key];
   counts[key]=0;
   GPUDevice.prototype[key]=function(...args){
    counts[key]++;
    if(key.startsWith('createRenderPipeline')){
     const d=args[0];
     events.push([performance.now(),key,d.label,d.vertex.module.label,d.multisample?.count]);
    }
    return fn.apply(this,args);
   };
  }
  let last=0;
  function tick(t){
   const d=document.querySelector('#game')?.dataset;
   if(d)trace.push([t,t-last,document.querySelector('#me-leg')?.textContent??'setup',
    counts.createRenderPipeline,counts.createRenderPipelineAsync,counts.createTexture,
    counts.createBindGroup,counts.createBuffer,d.renderScale,d.cloudResolution,d.pipelinesWarm,d.pipelinesFailed,d.meResolution]);
   last=t;
   requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
 });
}
