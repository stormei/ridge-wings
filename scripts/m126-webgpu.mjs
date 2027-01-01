// Standalone GPU readback only. Test stable cross-workgroup compaction on a
// partial tail with overlapping dissolves, occlusion and mirror-only trees.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {farScanWGSL,farEmitWGSL,farConfigFloats,farScanBytes} from '../src/rendering/babylon/forest-far.js';

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto(new URL('flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4177/').href);
 const result=await page.evaluate(async ([plain,depth,emit,size,scanBytes])=>{
  const adapter=await navigator.gpu.requestAdapter(),gpu=await adapter.requestDevice();
  gpu.pushErrorScope('validation');
  const cfg=new Float32Array(size),words=new Uint32Array(cfg.buffer);
  for(const m of [0,16,36,52,80])for(let i=0;i<4;i++)cfg[m+i*5]=1;
  // Previous camera is a reverse-depth perspective. Current views use a
  // narrow orthographic window so the mirror sees an isolated column.
  cfg[48]=-300;cfg[68]=300;
  cfg[90]=0;cfg[91]=-1;cfg[94]=.1;cfg[95]=0;
  cfg.set([128,128,3,.001],96);
  cfg.set([1,1,980,0,1,3000,5000,0],72);
  const n=15719;
  words.set([n,12,0,0],100);
  const rows=new Float32Array(16384*14);
  for(let i=0;i<n;i++){
   const [x,z,rank,boost]=[[0,-800],[300,-800],[0,-200],[0,-6000],[0,-544],[0,-545,0,.25],[0,-850,1],[0,-1400]][i%8];
   rows.set([x,-5,z,10,1,0,0,0,i,0,0,rank??0,0,boost??0],i*14);
  }
  // The final row is outside the flat quad margin but inside the
  // displaced fan margin. It must never become visible through depth.
  rows.set([22,-5,-800,10,1,0,0,0,n-1,0,0,0,0,0],(n-1)*14);
  const buffer=size=>gpu.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});
  const config=buffer(cfg.byteLength),src=buffer(rows.byteLength),scan=buffer(scanBytes),
   dst=buffer(rows.byteLength),draw=buffer(20),cells=buffer(17*8*8*4);
  gpu.queue.writeBuffer(src,0,rows);
  gpu.queue.writeBuffer(cells,0,new Float32Array(17*8*8).fill(.1/650));
  async function stage(code,buffers){
   const pipeline=await gpu.createComputePipelineAsync({layout:'auto',compute:{module:gpu.createShaderModule({code}),entryPoint:'main'}});
   const group=gpu.createBindGroup({layout:pipeline.getBindGroupLayout(0),
    entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))});
   return encoder=>{
    const pass=encoder.beginComputePass();
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(1,8);pass.end();
   };
  }
  const a=await stage(plain,[config,src,scan]),b=await stage(depth,[config,src,scan,cells]),
   c=await stage(emit,[config,src,scan,dst,draw]),out=[];
  for(const level of [2,3])for(const hiz of [false,true])for(const mirror of [false,true]){
   words[103]=level;
   cfg[75]=Number(mirror);
   gpu.queue.writeBuffer(config,0,cfg);
   const read=gpu.createBuffer({size:20+rows.byteLength,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
   const encoder=gpu.createCommandEncoder();
   (hiz?b:a)(encoder);c(encoder);
   encoder.copyBufferToBuffer(draw,0,read,0,20);encoder.copyBufferToBuffer(dst,0,read,20,rows.byteLength);
   gpu.queue.submit([encoder.finish()]);
   await read.mapAsync(GPUMapMode.READ);
   const mapped=read.getMappedRange(),args=new Uint32Array(mapped,0,5),actual=new Float32Array(mapped,20);
   const kept=Array.from({length:n},(_,i)=>i).filter(i=>i%8===4||(!hiz&&(i%8===0||i%8===7))||(mirror&&i%8===1));
   if(level===2&&!hiz)kept.push(n-1);
   if(args[0]!==12||args[1]!==kept.length||args[2]||args[3]||args[4])throw Error('draw '+[hiz,mirror,...args,kept.length]);
   for(let i=0;i<kept.length;i++)for(let j=0;j<14;j++)if(actual[i*14+j]!==rows[kept[i]*14+j])throw Error('order '+i);
   out.push({level,hiz,mirror,kept:args[1]});
   read.unmap();read.destroy();
  }
  const error=await gpu.popErrorScope();
  if(error)throw Error(error.message);
  gpu.destroy();
  return out;
 },[farScanWGSL(false),farScanWGSL(true),farEmitWGSL,farConfigFloats,farScanBytes]);
 assert.equal(result.length,8);console.log(result);
}finally{await browser.close();}
