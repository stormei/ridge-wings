// Standalone WebGPU readback. No profiling or readback in the simulator.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {forestScanSource,forestConfigFloats} from '../src/rendering/babylon/forest-visibility.js';

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto(new URL('flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4285/').href);
 const result=await page.evaluate(async ({code,size})=>{
  const adapter=await navigator.gpu.requestAdapter();
  if(!adapter||adapter.info.isFallbackAdapter)throw Error('No hardware WebGPU adapter');
  const gpu=await adapter.requestDevice();
  gpu.pushErrorScope('validation');
  const cfg=new Float32Array(size),words=new Uint32Array(cfg.buffer);
  const perspective=[1,0,0,0,0,1,0,0,0,0,0,-1,0,0,.1,0];
  for(const i of [0,36]){
   for(let j=0;j<4;j++)cfg[i+5*j]=1;
   cfg.set(perspective,i+16);
  }
  cfg.set([1,1,980,0],72);
  cfg.set([1,3000,5000,0],236);
  for(const i of [240,244])cfg.set([Math.SQRT2,1,0,1],i);
  cfg.set(perspective,size-20);
  cfg.set([128,128,3,.001],size-4);
  // Width 4 + growth guard .4. At 304 m the front of the crown
  // straddles 300 m and at 305 m it is entirely beyond the guard.
  const distances=[200,300,304,305,480,50,800,400,400];
  const n=distances.length,rows=new Float32Array(16*n);
  distances.forEach((d,i)=>rows.set([i===7?500:0,-5,-d,10,4,0,0,i,0,0,0,i===8?1:0],16*i));
  const fitted=2|(1024<<2);
  words.set([n,99,0,fitted],76);
  const storage=size=>gpu.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});
  const config=storage(cfg.byteLength),src=storage(rows.byteLength),dst=storage(2*rows.byteLength),draw=storage(41*20);
  const depths=new Float32Array(17*8*8),cells=storage(depths.byteLength);
  gpu.queue.writeBuffer(src,0,rows);
  const pipeline=await gpu.createComputePipelineAsync({layout:'auto',compute:{module:gpu.createShaderModule({code})}});
  const group=gpu.createBindGroup({layout:pipeline.getBindGroupLayout(0),
   entries:[config,src,dst,draw,cells].map((buffer,binding)=>({binding,resource:{buffer}}))});
  const results=[];
  for(const [mode,flags,depth,diagonal] of [[0,fitted,0],[0,fitted,.1/200],[1,fitted,.1/200],[2,fitted,.1/200],[0,2,.1/200],[0,fitted,.1/480],[0,fitted,.1/200,true],[2,5,0]]){
   if(diagonal){
    // Turn both cameras 45 degrees. A box would protect the 305 m
    // stem because its corner reaches 6.22 m. The disk reaches 4.4 m.
    const c=Math.SQRT1_2;
    const view=[c,0,c,0,0,1,0,0,-c,0,c,0,0,0,0,1];
    cfg.set(view,0);
    cfg.set([c,0,0,-c,0,1,0,0,-c,0,0,-c,0,0,.1,0],size-20);
    distances.forEach((d,i)=>{
     const x=rows[i*16];
     rows[i*16]=c*(x-d);
     rows[i*16+2]=-c*(x+d);
    });
    gpu.queue.writeBuffer(src,0,rows);
   }
   if(flags===5){
    // Both sides of each guarded floor fade, an off-axis tuft, a
    // mirror-only tuft and one which is retained by its slope support.
    cfg.copyWithin(0,36,52);
    cfg[48]=-100;cfg[68]=100;
    [40,41,64,65,133,134,10,10,10].forEach((d,i)=>{
     const x=i===6?50:i===7?100:0;
     rows.set([x,i===8?14.5:-.5,-d,1,1,0,i===2||i===3?8:7,i,i===8?3:0,0,0,0,0,i<2?1:0,0,0],16*i);
    });
    gpu.queue.writeBuffer(src,0,rows);
   }
   cfg[75]=mode;words[79]=flags;
   gpu.queue.writeBuffer(config,0,cfg);
   gpu.queue.writeBuffer(cells,0,depths.fill(depth));
   const read=gpu.createBuffer({size:draw.size+dst.size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
   const encoder=gpu.createCommandEncoder(),pass=encoder.beginComputePass();
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(1,mode===2?2:1);pass.end();
   encoder.copyBufferToBuffer(draw,0,read,0,draw.size);
   encoder.copyBufferToBuffer(dst,0,read,draw.size,dst.size);
   gpu.queue.submit([encoder.finish()]);
   await read.mapAsync(GPUMapMode.READ);
   const mapped=read.getMappedRange(),trees=new Float32Array(mapped,draw.size);
   for(const view of mode===2?[0,1]:[0]){
    const args=new Uint32Array(mapped,view*40*20,5);
    if(args[0]!==99||args[1]>n||args[2]||args[3]||args[4]!==view*n)throw Error('Invalid draw '+args);
    results.push(Array.from({length:args[1]},(_,i)=>trees[(args[4]+i)*16+7]));
   }
   read.unmap();read.destroy();
  }
  const error=await gpu.popErrorScope();gpu.destroy();
  if(error)throw Error(error.message);
  return {vendor:adapter.info.vendor,results};
 },{code:forestScanSource(true,true,true),size:forestConfigFloats});
 const full=[0,1,2,3,4],blocked=[0,1,2];
 assert.deepEqual(result.results,[full,blocked,full,blocked,full,full,full,blocked,[0,2,4,8],[7]]);
 console.log(result);
}finally{await browser.close();}
