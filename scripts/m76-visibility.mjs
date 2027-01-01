// Read back only in this standalone GPU correctness check, never in flight.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {forestVisibilityWGSL,forestConfigFloats,forestDensityOffset} from '../src/rendering/babylon/forest-visibility.js';

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto(new URL('flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4277/').href);
 const runs=await page.evaluate(async ([code,configSize,densityOffset])=>{
  const adapter=await navigator.gpu.requestAdapter();
  const device=await adapter.requestDevice();
  device.pushErrorScope('validation');
  const pipeline=await device.createComputePipelineAsync({layout:'auto',
   compute:{module:device.createShaderModule({code}),entryPoint:'main'}});
  const buffer=size=>device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});
  const cfg=new Float32Array(configSize),words=new Uint32Array(cfg.buffer);
  for(const start of [0,36]){
   for(const m of [start,start+16])for(let i=0;i<4;i++)cfg[m+i*5]=1;
  }
  // The second view sees a separate group 300 m to the right.
  cfg[36+12]=-300;cfg[36+32]=300;
  cfg.set([1,1,980,0],72);
  const trees=new Float32Array(4096*16);
  for(let i=0;i<4096;i++){
   const [x,z]=[[0,-300],[300,-300],[0,-20],[0,-900],[0,-104],[0,-662],[0,-730],[0,-400]][i%8];
   trees.set([x,-5,z,10,1,0,0,0,i,0,0,0,0,i%8===6?.25:0,0,0],16*i);
  }
  const bindings=[buffer(cfg.byteLength),buffer(trees.byteLength),buffer(trees.byteLength),buffer(40)];
  const bindGroup=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
   entries:bindings.map((buffer,binding)=>({binding,resource:{buffer}}))});
  device.queue.writeBuffer(bindings[1],0,trees);
  const runs=[];
  for(const near of [false,true])for(const density of [false,true])for(const mirror of [false,true]){
   // A mirror-only stem and ground cover either side of the padded fade.
   if(!density){
    cfg.fill(0,densityOffset);
    for(let i=0;i<4096;i++)trees[16*i+11]=0;
   }
   if(density){
    cfg.set([1,1000,700,0],densityOffset);
    for(let i=0;i<4096;i++)trees[16*i+11]=i%3===0?1.1:0;
    device.queue.writeBuffer(bindings[1],0,trees);
   }
   if(near){
    trees[0]=300; trees[2]=-20;
    trees[16]=0; trees[18]=-170; trees[22]=6;
    trees[34]=-171; trees[38]=6;
    device.queue.writeBuffer(bindings[1],0,trees);
   }
   cfg[75]=Number(mirror);
   words.set([2048,51,1,0,137,63,0,Number(near)],76);
   device.queue.writeBuffer(bindings[0],0,cfg);
   const read=device.createBuffer({size:40+trees.byteLength,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
   const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
   pass.setPipeline(pipeline);pass.setBindGroup(0,bindGroup);pass.dispatchWorkgroups(2);pass.end();
   encoder.copyBufferToBuffer(bindings[3],0,read,0,40);
   encoder.copyBufferToBuffer(bindings[2],0,read,40,trees.byteLength);
   device.queue.submit([encoder.finish()]);
   await read.mapAsync(GPUMapMode.READ);
   const raw=read.getMappedRange(),args=new Uint32Array(raw,0,10),out=new Float32Array(raw,40);
   for(const page of [0,1]){
    const draw=[...args.slice(page*5,page*5+5)];
    runs.push({density,near,mirror,page,draw,ids:Array.from({length:draw[1]},(_,i)=>out[(page*2048+i)*16+8])});
   }
   read.unmap();read.destroy();
  }
  const error=await device.popErrorScope();
  if(error)throw Error(error.message);
  device.destroy();
  return runs;
 },[forestVisibilityWGSL,forestConfigFloats,forestDensityOffset]);
 for(const {density,page,near,mirror,draw,ids} of runs){
  const expected=Array.from({length:page?137:2048},(_,i)=>i+(1-page)*2048)
   .filter(i=>near&&page?(i<3?(i===1||mirror&&i===0):[2,4].includes(i%8)):[0,4,5,6,7].includes(i%8)||(mirror&&i%8===1))
   .filter(i=>!density||(i%3!==0&&i%8!==6));
  assert.deepEqual(draw,[page?63:51,expected.length,0,0,0]);
  assert.deepEqual(ids,expected);
  console.log({density,page,mirror,kept:ids.length});
 }
}finally{await browser.close();}
