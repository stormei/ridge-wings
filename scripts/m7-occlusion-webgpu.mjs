// Exercise the shipping SSAO kernel on exact reverse-depth profiles.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {screenOcclusionWGSL} from '../src/rendering/babylon/screen-occlusion.js';

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto(new URL('flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4173/').href);
 const result=await page.evaluate(async kernel=>{
  const adapter=await navigator.gpu.requestAdapter();
  const device=await adapter.requestDevice();
  const module=device.createShaderModule({code:`
   @group(0) @binding(0) var<storage,read_write> outputValues:array<f32,12>;
   var<private> profile:u32;
   fn syntheticDepth(q:vec2i)->f32 {
    let dx=f32(q.x-32);
    if(profile==1u){return .1+.0004*dx;}
    if(profile==2u&&dx>0.){return .101;}
    if(profile==3u&&dx>0.){return .6;}
    if(profile==4u&&dx>0.){return 0.;}
    if(profile==5u&&dx>0.){return 1.;}
    return .1;
   }
   ${kernel}
   @compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id:vec3u){
    profile=id.x;
    let z=select(select(select(.1,0.,id.x==6u),1.,id.x==7u),.001,id.x==8u);
    let contact=screenOcclusion(vec2i(32),z,vec2i(64),vec4f(0.,1.,600.,1.));
    outputValues[id.x]=contact.w;
    if(id.x==2u){
     let rgb=contactLighting(vec3f(.1),contact);
     outputValues[9]=rgb.x;
     outputValues[10]=rgb.y;
     outputValues[11]=rgb.z;
    }
   }`});
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
  const size=48;
  const buffer=device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
  const read=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]});
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
  pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(9);pass.end();
  encoder.copyBufferToBuffer(buffer,0,read,0,size);
  device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const data=Array.from(new Float32Array(read.getMappedRange()));
  device.destroy();
  return data;
 },screenOcclusionWGSL('syntheticDepth(coord)','vec3f(.36,.12,0.)'));
 console.log(result);
 assert.ok(result[2]>.05&&result[2]<=.24);
 assert.ok(result[9]>result[10]&&result[10]>result[11]&&result[9]<.1);
 assert.ok(Math.abs(result[11]-.1*(1-result[2]))<1e-6);
 assert.ok(result.slice(0,9).every((value,index)=>index===2||value===0));
}finally{await browser.close();}
