// Standalone production shader check. Read back arguments outside timed flight.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage(),errors=[];
 await page.route('**/favicon.ico',route=>route.fulfill({status:204}));
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'||/GPUValidationError|Error while parsing WGSL/.test(m.text()))errors.push(m.text());});
 await page.goto(new URL('flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4177/').href);
 const result=await page.evaluate(async()=>{
  const [{withFlightEngine},{createSceneryVisibility}]=await Promise.all([
   import('/src/rendering/babylon/flight-engine.js'),
   import('/src/rendering/babylon/scenery-visibility.js')
  ]);
  const {FlightView}=await import('/src/rendering/babylon/camera.js');
  const canvas=document.createElementNS('http://www.w3.org/1999/xhtml','canvas');
  return withFlightEngine(canvas,{},async engine=>{
   const visibility=createSceneryVisibility(engine,canvas,false,true);
   const camera=new FlightView(),device=engine._device;
   camera.projection.constructor.FromArrayToRef([1,0,0,0,0,1,0,0,0,0,.000001,-1,0,0,.1,0],0,camera.projection);
   const width=257,height=193;
   const texture=device.createTexture({size:[width,height],format:'depth32float',
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
   const view=texture.createView();
   const target={renderPassId:3,activeCamera:camera,samples:1,depthStencilTexture:{width,height,_hardwareTexture:{view}}};
   const index={count:768,array:Uint16Array.from({length:768},(_,i)=>i%2)};
   const position={array:new Float32Array(6),version:0};
   const part={world:camera.world,material:{},geometry:{attributes:{position},index}};
   let buffer,frame=0;
   const mesh={subMeshes:[{indexStart:0,indexCount:768,setIndirectDrawBuffer(b){buffer=b;}}]};
   // A single sky pixel must invalidate both levels, even if all other
   // samples in the rectangle would hide the batch.
   const holePipeline=device.createRenderPipeline({
    layout:'auto',
    vertex:{module:device.createShaderModule({code:`
     @vertex fn main(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
      let corner=array(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));
      return vec4f(corner[i],0.,1.);
     }`}),entryPoint:'main'},
    depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'always'}
   });
   async function draw(depth,z=-800,r=5,x=0,hole=false,y=0,holeRow=96,holeColumn=128){
    const encoder=device.createCommandEncoder();
    const pass=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{
     view,depthClearValue:depth,depthLoadOp:'clear',depthStoreOp:'store'}});
    if(hole){
     pass.setPipeline(holePipeline);
     pass.setScissorRect(holeColumn,holeRow,1,1);
     pass.draw(3);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
    position.array.set([x-r,y-r,z-r,x+r,y+r,z+r]);position.version++;
    visibility.add(mesh,part);
    visibility.submit(target,++frame,1);
    if(buffer)return (await engine.readFromStorageBuffer(buffer,0,20,new Uint32Array(5),true))[0];
   }
   try{
    const ridge=.1/400-.000001;
    for(let i=0;i<100;i++){
     if(await draw(ridge)===0)break;
     await new Promise(resolve=>setTimeout(resolve,20));
    }
    const fine=await draw(ridge),coarse=await draw(ridge,-800,90);
    const gap=await draw(ridge,-800,5,0,true),wideGap=await draw(ridge,-800,90,0,true);
    // Babylon offscreen depth places clip Y=+0.5 at row 144 of 193.
    const above=await draw(ridge,-800,5,0,true,400,144);
    const below=await draw(ridge,-800,5,0,true,-400,144);
    // Each of the four gathers must include every corner of its 2x2 footprint.
    for(let i=0;i<16;i++){
     if(await draw(ridge,-800,5,0,true,0,96+(i>>2),128+(i&3))!==768)throw Error('lost depth sample '+i);
    }
    const sky=await draw(0),mask=await draw(1),near=await draw(.0009);
    const self=await draw(.1/800),front=await draw(ridge,-350),edge=await draw(ridge,-800,5,795);
    camera.position.x=20;
    const cut=await draw(ridge);
    return {fine,coarse,gap,wideGap,above,below,sky,mask,near,self,front,edge,cut};
   }finally{visibility.dispose();texture.destroy();engine.dispose();}
  });
 });
 assert.deepEqual(errors,[]);
 assert.deepEqual(result,{fine:0,coarse:0,gap:768,wideGap:768,above:768,below:0,sky:768,mask:768,near:768,self:768,front:768,edge:768,cut:768});
 console.log(result);
}finally{await browser.close();}
