// Read back only the two production shader functions in an isolated GPU test.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';
import {clipReprojectedWGSL} from '../src/rendering/babylon/reprojection.js';

const {cloudMarchWGSL}=cloudMarchSources(3,{regional:true});
const centroid=cloudMarchWGSL.match(/fn extinctionCentre\([^]*?\n\}/)[0];
const values=[0,.000001,.01,.1,.249,.25,.5,1,5,25,100];
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto(new URL('/flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4173').href);
 const out=await page.evaluate(async({values,code})=>{
  const device=await (await navigator.gpu.requestAdapter()).requestDevice();
  device.pushErrorScope('validation');
  const module=device.createShaderModule({code:code+`
   @group(0) @binding(0) var<storage,read_write> result:array<vec4f>;
   @compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id:vec3u){
    let i=id.x;
    let t=result[i].x;
    let c=clipReprojected(vec3f(.5),vec3f(.5)+t*vec3f(1.,-.5,.125),vec3f(.25),vec3f(.75));
    result[i]=vec4f(c,extinctionCentre(t,exp(-t)));
   }`});
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
  const size=16*values.length;
  const data=device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC});
  const read=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  device.queue.writeBuffer(data,0,new Float32Array(values.flatMap(t=>[t,0,0,0])));
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:data}}]}));
  pass.dispatchWorkgroups(values.length);pass.end();
  encoder.copyBufferToBuffer(data,0,read,0,size);
  device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const error=await device.popErrorScope();
  if(error)throw Error(error.message);
  const result=Array.from(new Float32Array(read.getMappedRange()));
  read.unmap();device.destroy();
  return result;
 },{values,code:centroid+'\n'+clipReprojectedWGSL});
 let maxError=0;
 for(const [i,t] of values.entries()){
  const [r,g,b,z]=out.slice(i*4,i*4+4),d=Math.min(t,.25);
  assert.ok(Math.abs(r-.5-d)<1e-6&&Math.abs(g-.5+.5*d)<1e-6&&Math.abs(b-.5-.125*d)<1e-6);
  const reference=t===0?.5:1/t-1/Math.expm1(t);
  maxError=Math.max(maxError,Math.abs(reference-z));
  assert.ok(z>0&&z<=.500001&&Math.abs(reference-z)<.00001);
 }
 console.log({samples:values.length,maxError});
}finally{await browser.close();}
