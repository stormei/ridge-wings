// Confirm the actual indexed indirect draw selects the second compacted page.
// No buffer copy between the production WGSL dispatch and vertex fetch.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {forestScanSource,forestConfigFloats} from '../src/rendering/babylon/forest-visibility.js';
import {farEmitSource,farConfigFloats,farScanBytes} from '../src/rendering/babylon/forest-far.js';

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto(new URL('flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4177/').href);
 const result=await page.evaluate(async({near,far,scanBytes})=>{
  const adapter=await navigator.gpu.requestAdapter();
  if(!adapter.features.has('indirect-first-instance'))return null;
  const device=await adapter.requestDevice({requiredFeatures:['indirect-first-instance']});
  device.pushErrorScope('validation');
  const usage=GPUBufferUsage;
  const buffer=(size,extra=0)=>device.createBuffer({size,usage:usage.STORAGE|usage.COPY_DST|extra});
  const module=device.createShaderModule({code:`
   struct Output { @builtin(position) p:vec4f, @location(0) @interpolate(flat) value:u32 }
   @vertex fn vert(@builtin(vertex_index) i:u32,@location(0) v:vec4f)->Output{
    let pos=array(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));
    return Output(vec4f(pos[i],0.,1.),u32(v.x));
   }
   @fragment fn frag(input:Output)->@location(0) u32{return input.value;}`});
  const result=[];
  for(const [code,size,stride,capacity] of [near,far]){
   const distant=stride===14;
   const data=new Float32Array(size),words=new Uint32Array(data.buffer);
   data.set([1,1,900,0],72);
   words.set([1,3,1,1,1,3,0,1],distant?100:76);
   const config=buffer(data.byteLength),stems=buffer(capacity*stride*8);
   device.queue.writeBuffer(config,0,data);
   for(const i of [0,1])device.queue.writeBuffer(stems,i*capacity*stride*4,new Float32Array([17+i,0,0,12,1,0,6]));
   const vertex=buffer(capacity*stride*8,usage.VERTEX),draw=buffer(40,usage.INDIRECT);
   const index=buffer(12,usage.INDEX);
   device.queue.writeBuffer(index,0,new Uint32Array([0,1,2]));
   const buffers=[config,stems,vertex,draw];
   if(distant){
    const scan=buffer(scanBytes),rows=new Uint32Array(scanBytes/4);
    // One survivor in the first lane of each page.
    for(const i of [0,1]){
     rows[i*2048]=1;
     for(let j=0;j<128;j++)rows[i*2048+j*2+1]=1;
    }
    device.queue.writeBuffer(scan,0,rows);buffers.splice(2,0,scan);
   }
   const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:device.createShaderModule({code})}});
   const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
    entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))});
   const raster=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vert',
    buffers:[{arrayStride:stride*4,stepMode:'instance',attributes:[{shaderLocation:0,offset:0,format:'float32x4'}]}]},
    fragment:{module,entryPoint:'frag',targets:[{format:'r32uint'}]}});
   const texture=device.createTexture({size:[2,1],format:'r32uint',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
   const read=device.createBuffer({size:8,usage:usage.MAP_READ|usage.COPY_DST});
   const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(2,distant?8:1);pass.end();
   const render=encoder.beginRenderPass({colorAttachments:[{view:texture.createView(),loadOp:'clear',storeOp:'store'}]});
   render.setPipeline(raster);render.setIndexBuffer(index,'uint32');render.setVertexBuffer(0,vertex);
   for(const i of [0,1]){render.setScissorRect(i,0,1,1);render.drawIndexedIndirect(draw,i*20);}
   render.end();
   encoder.copyTextureToBuffer({texture},{buffer:read},[2,1]);
   device.queue.submit([encoder.finish()]);
   await read.mapAsync(GPUMapMode.READ);
   result.push([...new Uint32Array(read.getMappedRange())]);
   read.unmap();
  }
  const error=await device.popErrorScope();device.destroy();
  if(error)throw Error(error.message);
  return result;
 },{near:[forestScanSource(true),forestConfigFloats,16,2048],far:[farEmitSource(true),farConfigFloats,14,16384],scanBytes:farScanBytes});
 if(result===null)console.log('SKIP — indirect-first-instance unavailable');
 else{
  assert.deepEqual(result,[[18,17],[18,17]]);
  console.log(result);
 }
}finally{await browser.close();}
