// Read back the production temporal kernel against known subpixel edges.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {supportedHistoryWGSL} from '../src/rendering/babylon/scenery-resolve.js';

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto(new URL('flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4178/').href);
 const output=await page.evaluate(async kernel=>{
  const adapter=await navigator.gpu.requestAdapter(),device=await adapter.requestDevice();
  device.pushErrorScope('validation');
  const history=device.createTexture({size:[2,2],format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  const result=device.createTexture({size:[4,1],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  // Two depths, 10 and 100 m. Their bilinear average at the centre
  // would accept an unrelated point at 55 m.
  const one=0x3c00,near=0x4900,far=0x5640;
  device.queue.writeTexture({texture:history},new Uint16Array([
   one,0,0,near, 0,one,0,far,
   0,0,one,near, one,one,0,far
  ]),{bytesPerRow:16},[2,2]);
  const module=device.createShaderModule({code:`
   @group(0) @binding(0) var lastLandscape:texture_2d<f32>;
   @group(0) @binding(1) var lastLandscapeSampler:sampler;
   ${kernel}
   @vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
    return vec4f(array(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.))[i],0.,1.);
   }
   @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f{
    let i=u32(p.x);
    let uv=array(vec2f(.5),vec2f(.375,.625),vec2f(.375,.625),vec2f(.01,.25))[i];
    return supportedHistory(uv,array(55.,10.,100.,10.)[i],vec2i(2));
   }`});
  const pipe=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs'},
   fragment:{module,entryPoint:'fs',targets:[{format:'rgba8unorm'}]}});
  const group=device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[
   {binding:0,resource:history.createView()},{binding:1,resource:device.createSampler({magFilter:'linear',minFilter:'linear'})}]});
  const read=device.createBuffer({size:256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  const enc=device.createCommandEncoder();
  const pass=enc.beginRenderPass({colorAttachments:[{view:result.createView(),loadOp:'clear',storeOp:'store'}]});
  pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.draw(3);pass.end();
  enc.copyTextureToBuffer({texture:result},{buffer:read,bytesPerRow:256},[4,1]);
  device.queue.submit([enc.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const values=Array.from(new Uint8Array(read.getMappedRange(),0,16));
  const error=await device.popErrorScope();
  device.destroy();
  if(error)throw Error(error.message);
  return values;
 },supportedHistoryWGSL);
 console.log(output);
 assert.deepEqual(output,[0,0,0,0, 64,0,191,191, 191,255,0,64, 255,0,0,255]);
}finally{await browser.close();}
