// Exercise two simultaneous terrain draws through the actual WebGPU path.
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
  const {withFlightEngine}=await import('/src/rendering/babylon/flight-engine.js');
  const {createSceneryVisibility}=await import('/src/rendering/babylon/scenery-visibility.js');
  const {FlightView}=await import('/src/rendering/babylon/camera.js');
  const canvas=document.createElementNS('http://www.w3.org/1999/xhtml','canvas');
  return withFlightEngine(canvas,{},async engine=>{
   const visibility=createSceneryVisibility(engine,canvas);
   const camera=new FlightView(),target={activeCamera:camera,renderPassId:3};
   const position={array:new Float32Array([0,0,0,6,0,0]),version:0};
   const index={count:768,array:new Uint16Array(768)};
   index.array.fill(1,192,576);
   const clipMin={x:-5,y:-5},clipMax={x:5,y:5};
   const base={world:camera.world,userData:{baseTerrain:true},material:{userData:{clipMin,clipMax}},geometry:{attributes:{position},index}};
   const ring={...base,userData:{compactTerrain:true}};
   const addresses=[];
   let buffer,frame=0;
   function mesh(count){
    return {subMeshes:[{indexStart:0,indexCount:count,setIndirectDrawBuffer(b,offset,pass){
     if(b){buffer=b;addresses.push([offset,pass]);}
    }}]};
   }
   const a=mesh(768),b=mesh(1200);
   function bands(x){
    return {count:1200,width:3,bands:[0,201,903,1200],visible:[1,0,0,1,0,0,1,0,0],
     boxes:[-40,x,40].flatMap(x=>[{min:{x,y:0,z:0},max:{x,y:0,z:0}},null,null])};
   }
   async function draw(rows){
    for(let i=0;i<100;i++){
     addresses.length=0;buffer=null;
     visibility.add(a,base);visibility.add(b,ring,rows);
     visibility.submit(target,++frame,1);
     if(buffer)return [...await engine.readFromStorageBuffer(buffer,0,40,new Uint32Array(10),true)];
     await new Promise(resolve=>setTimeout(resolve,20));
    }
    throw Error('terrain indirect pipeline not ready');
   }
   try{
    const before=await draw(bands(0));
    clipMax.x=-6;
    const hidden=bands(32);
    const after=await draw(hidden);
    b.subMeshes[0].indexCount=768;
    const fixed=await draw();
    b.subMeshes[0].indexCount=1200;
    const restored=await draw(hidden);
    return {before,after,fixed,restored,addresses};
   }finally{visibility.dispose();engine.dispose();}
  });
 });
 assert.deepEqual(errors,[]);
 assert.deepEqual(result,{
  before:[384,1,192,0,0,702,1,201,0,0],
  after:[768,1,0,0,0,0,0,0,0,0],
  fixed:[768,1,0,0,0,768,1,0,0,0],
  restored:[768,1,0,0,0,0,0,0,0,0],
  addresses:[[0,3],[20,3]]
 });
 console.log(result);
}finally{await browser.close();}
