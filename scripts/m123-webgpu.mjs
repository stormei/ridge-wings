// Standalone readback on the local Vite origin. No readbacks in flight.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 const errors=[];
 await page.route('**/favicon.ico',route=>route.fulfill({status:204}));
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'||/GPUValidationError/.test(m.text()))errors.push(m.location().url+' '+m.text());});
 await page.goto(new URL('flightline-glider.svg',process.argv[2]??'http://127.0.0.1:4177/').href);
 const bytes=await page.evaluate(async()=>{
  const [{withFlightEngine},{syncForestSlot},{StorageBuffer}]=await Promise.all([
   import('/src/rendering/babylon/flight-engine.js'),
   import('/src/rendering/babylon/forest-visibility.js'),
   import('/node_modules/@babylonjs/core/Buffers/storageBuffer.js')
  ]);
  const canvas=document.createElementNS('http://www.w3.org/1999/xhtml','canvas');
  return withFlightEngine(canvas,{},async engine=>{
   const slotBytes=2048*64;
   const trees=new StorageBuffer(engine,slotBytes*2);
   const page={version:1,array:Float32Array.from({length:2048*16},(_,i)=>i+.25)};
   const slot={},writes=[];
   async function check(){
    writes.push(syncForestSlot(trees,slot,1,page,2048));
    const actual=new Float32Array(page.array.length);
    await trees.read(slotBytes,slotBytes,actual,true);
    const bad=actual.findIndex((value,i)=>value!==page.array[i]);
    if(bad!==-1)throw Error('mismatch at word '+bad+' on step '+writes.length);
   }
   try{
    await check();
    page.version++;
    page.delta={from:1,to:2,ranges:[{start:16,count:16},{start:2047*16,count:16}]};
    page.array[17]=-10;page.array[2047*16+13]=.38;
    await check();
    await check();
    page.version=4;
    page.array[0]=999;
    page.delta={from:3,to:4,ranges:[{start:16,count:16}]};
    await check();
    return writes;
   }finally{trees.dispose();engine.dispose();}
  });
 });
 assert.deepEqual(errors,[]);
 assert.deepEqual(bytes,[131072,128,0,131072]);
 console.log('WebGPU source slot verified, bytes written',bytes);
}finally{await browser.close();}
