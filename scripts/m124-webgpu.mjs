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
  const canvas=document.createElementNS('http://www.w3.org/1999/xhtml','canvas');
  return withFlightEngine(canvas,{},async engine=>{
   const visibility=createSceneryVisibility(engine,canvas);
   const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
   const target={renderPassId:3,activeCamera:{
    view:{multiplyToRef(projection,out){for(let i=0;i<16;i++)out.m[i]=projection[i];out.markAsUpdated();}},projection:identity
   }};
   const array=new Float32Array(15);
   function batch(centres){
    for(let i=0;i<5;i++)array[i*3]=centres[i];
   }
   batch([0,5000,0,5000,0]);
   const pos={version:1,array};
   const indices=Uint16Array.from({length:4*192+3},(_,i)=>Math.floor(i/192));
   const g={attributes:{position:pos},index:{count:indices.length,array:indices,version:1},
    boundingSphere:{center:{x:0,y:0,z:0},radius:1}};
   const part={world:{m:[2,0,0,0,0,1,0,0,0,0,1,0,-10000,0,0,1]},geometry:g,material:{}};
   const matrices=new Float32Array(32*16);
   for(let i=0;i<32;i++)matrices.set(identity,i*16);
   matrices[7*16+12]=5000;
   matrices[16*16+12]=5000;
   const cars={...part,instances:{array:matrices,version:1},count:32};
   function mesh(){
    const passes=new Map();
    return {passes,subMeshes:[{indexCount:indices.length,indexStart:0,
     setIndirectDrawBuffer(buffer,offset,pass){
      if(buffer)passes.set(pass,{buffer,offset});else passes.delete(pass);
     }}]};
   }
   const roads=mesh(),traffic=mesh();
   async function render(){
    for(let attempt=0;attempt<100;attempt++){
     visibility.add(roads,part);visibility.add(traffic,cars);
     visibility.submit(target);
     const r=roads.passes.get(target.renderPassId),t=traffic.passes.get(target.renderPassId);
     if(r&&t){
      if(r.offset!==0||t.offset!==20||r.buffer!==t.buffer)throw Error('draw offsets');
      return [...await engine.readFromStorageBuffer(r.buffer,0,40,new Uint32Array(10),true)];
     }
     await new Promise(resolve=>setTimeout(resolve,20));
    }
    throw Error('scenery shader did not produce both draws');
   }
   try{
    const initial=await render();
    target.renderPassId=4;
    batch([0,0,0,0,5000]);pos.version++;
    cars.count=16;cars.instances.version++;
    const revised=await render();
    if(roads.passes.has(3)||traffic.passes.has(3))throw Error('previous pass still bound');
    part.world.m[12]=-20000;
    const outside=await render();
    visibility.submit(target);
    if(roads.passes.size||traffic.passes.size)throw Error('direct fallback still bound');
    return {initial,revised,outside};
   }finally{visibility.dispose();engine.dispose();}
  });
 });
 assert.deepEqual(errors,[]);
 assert.deepEqual(result.initial,[576,1,192,0,0,771,17,0,0,0]);
 assert.deepEqual(result.revised,[3,1,768,0,0,771,8,0,0,0]);
 assert.deepEqual(result.outside,[0,0,0,0,0,771,0,0,0,0]);
 console.log(result);
}finally{await browser.close();}
