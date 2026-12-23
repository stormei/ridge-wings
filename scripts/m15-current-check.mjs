// Render the production river fragment function on a level test quad. The
// two halves use opposite ELVIS directions over the same bed at both times.
import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {currentWGSL,reflectedCurrentWGSL,integratedCurrentWGSL} from '../src/rendering/babylon/bjorli-river.js';

const integrated=process.argv.includes('--m17');
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto(process.argv.slice(2).find(arg=>!arg.startsWith('--'))??'http://127.0.0.1:4173/');
 const results=await page.evaluate(async ({source,integrated})=>{
  const device=await (await navigator.gpu.requestAdapter()).requestDevice();
  device.pushErrorScope('validation');
  const shader=device.createShaderModule({code:source+`
   @vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
    let xy=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
    return vec4f(xy[i],0,1);
   }
   @fragment fn fs(@builtin(position) pixel:vec4f)->@location(0) vec4f{
    let row=floor(pixel.y/64.);
    let p=vec3f(pixel.x*.05,0.,fract(pixel.y/64.)*3.2);
    let dir=vec2f(1.-floor(row*.5),0.);
    return channelWater(p,vec3f(0.,10.,0.),normalize(vec3f(.3,.8,.2)),
     .25*fract(row*.5)*2.,dir,.003,1.,1.${integrated?',12.':''});
   }`});
  const pipeline=device.createRenderPipeline({layout:'auto',vertex:{module:shader,entryPoint:'vs'},
   fragment:{module:shader,entryPoint:'fs',targets:[{format:'rgba8unorm'}]}});
  const texture=device.createTexture({size:[512,384],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  const buffer=device.createBuffer({size:512*384*4,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const encoder=device.createCommandEncoder();
  const pass=encoder.beginRenderPass({colorAttachments:[{view:texture.createView(),loadOp:'clear',storeOp:'store'}]});
  pass.setPipeline(pipeline);pass.draw(3);pass.end();
  encoder.copyTextureToBuffer({texture},{buffer,bytesPerRow:2048},[512,384]);
  device.queue.submit([encoder.finish()]);
  const error=await device.popErrorScope();
  if(error)throw Error(error.message);
  await buffer.mapAsync(GPUMapMode.READ);
  const pixels=new Uint8Array(buffer.getMappedRange());
  const scores=[1,0,-1].map((direction,i)=>{
   const errors=[];
   for(let dx=-12;dx<=12;dx++){
    let sum=0;
    for(let y=0;y<64;y++)for(let x=12;x<500;x++){
     const k=4*((128*i+y)*512+x)+1;
     sum+=(pixels[k]-pixels[k+4*(512*64+dx)])**2;
    }
    errors.push({dx,mse:sum/(64*488)});
   }
   const best=errors.slice().sort((a,b)=>a.mse-b.mse)[0];
   return {direction,...best,stationary:errors[12].mse};
  });
  buffer.unmap();device.destroy();
  return scores;
 },{integrated,source:integrated||process.argv.includes('--m16')?`
 fn riverReflection(p:vec3f,ray:vec3f,tilt:vec2f,rough:f32,fallback:vec3f)->vec3f{return fallback;}
 `+(integrated?integratedCurrentWGSL:reflectedCurrentWGSL):currentWGSL});
 console.table(results);
 for(const {direction,dx,mse,stationary} of results){
  assert.equal(Math.sign(dx),direction);
  if(direction)assert.ok(mse<stationary*.75);
  else assert.equal(stationary,0);
 }
}finally{await browser.close();}
