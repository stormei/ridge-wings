import {uniformRange} from './uniform-range.js';
import {WebGPUEngine} from '@babylonjs/core/Engines/webgpuEngine.js';

const requirements='WebGPU is required. Open this page via HTTPS or localhost in a WebGPU-capable browser with hardware acceleration enabled.';

class FlightEngine extends WebGPUEngine {
  updateUniformBuffer(buffer,values,offset,count){
    const range=this.uniformCache&&uniformRange(this.uniformCache,buffer,values,offset,count);
    if(range===false)return;
    if(range)return super.updateUniformBuffer(buffer,range.values,range.offset);
    return super.updateUniformBuffer(buffer,values,offset,count);
  }
}

export async function withFlightEngine(canvas,policy,create) {
  if (!globalThis.navigator?.gpu) throw new Error(requirements);
  const engine=new FlightEngine(canvas,{
    // Only the full-screen AgX triangle writes to the swap chain.
    // The linear scene, pane and cockpit targets keep their explicit MSAA.
    antialias:false, powerPreference:'high-performance', stencil:true, adaptToDeviceRatio:false,
    // Babylon intersects these optional features with the selected adapter.
    useHighPrecisionMatrix:true, enableAllFeatures:false,
    deviceDescriptor:{requiredFeatures:['timestamp-query','indirect-first-instance','texture-compression-bc','texture-compression-astc']},
  });
  try {
    await engine.initAsync();
    engine.useReverseDepthBuffer=true;
    const settings=new URLSearchParams(globalThis.location?.search);
    if(policy.uniformCache)engine.uniformCache=new WeakMap();
    const mode=settings.get('bundles');
    canvas.dataset.renderBundles=mode==='0'?'off':mode==='all'?'all':'shadows';
    engine.compatibilityMode=mode!=='all';
    canvas.dataset.renderer='webgpu';
    canvas.dataset.engine='babylon';
    return await create(engine);
  } catch(error) {
    engine.dispose();
    throw new Error(requirements+' '+(error?.message||error), {cause:error});
  }
}
