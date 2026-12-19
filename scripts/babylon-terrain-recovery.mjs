import {chromium} from 'playwright';
import {preview} from 'vite';
import {strict as assert} from 'node:assert';
// Exercise the main-thread and full-upload paths while a missing tile recovers.
// Keep the glider stationary so demand for the missing image cannot move away.
const server=await preview({build:{outDir:process.argv[2]||'dist'},preview:{host:'127.0.0.1',port:4189}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:960,height:600}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/uncaptured|SHADER ERROR|Validation Error|terrain imagery unavailable/i.test(m.text()))errors.push(m.text().slice(0,320));});
 let missing,requests=0;
 await page.route('**/MapServer/tile/18/**',async route=>{
  const url=route.request().url();
  if(!missing){
   missing=url;requests++;
   console.log('Injecting one missing tile',url);
   return route.fulfill({status:404,headers:{'Access-Control-Allow-Origin':'*'},body:''});
  }
  if(url===missing)requests++;
  return route.continue();
 });
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&terrainaltitude=0&terrainworker=0&terrainatlas=0&cockpitinspect=1');
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:180000});
 const state=()=>page.evaluate(()=>{
  const d=document.querySelector('#game').dataset;
  return {layers:d.terrainLods,grid:d.terrainGrid,stream:JSON.parse(d.terrainStream),atlas:JSON.parse(d.terrainAtlas)};
 });
 const first=await state();console.log('At ready',first);
 assert.ok(missing);
 assert.equal(first.stream.fallbackTiles,1);
 assert.equal(first.grid,undefined);
 await page.locator('#start-free').click();
 await page.waitForFunction(()=>{
  const d=document.querySelector('#game').dataset;
  return d.terrainLods?.split(',').length===7&&JSON.parse(d.terrainStream).fallbackTiles===0&&
   JSON.parse(d.terrainAtlas).full>=8;
 },null,{timeout:150000});
 const last=await state();console.log('Recovered',last,'requests',requests);
 assert.ok(requests>1);
 assert.equal(last.atlas.partial,0);
 assert.deepEqual(errors,[]);
 console.log('Recovery check passed.');
 if(process.argv.includes('--endurance')){
  // A fresh navigation tears down the fallback path. Use normal workers,
  // partial uploads and live JSBSim for the next two flights.
  await page.unrouteAll({behavior:'wait'});
  const url=server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=overlay&preview=cockpit';
  for(let flight=0;flight<2;flight++){
   if(flight)await page.reload({waitUntil:'domcontentloaded'});
   else await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
   await page.waitForFunction(()=>document.querySelector('#game').dataset.physicsGround);
   await page.locator('#simulation-rate').selectOption('4',{force:true});
   const initial=await state();
   for(const quality of ['low','high','low']){
    await page.locator('#trees-setting').selectOption(quality,{force:true});
    await page.locator('#cloud-quality').selectOption(quality,{force:true});
    await page.waitForTimeout(10000);
    const {stream,atlas}=await state();
    const {ground,resources}=await page.evaluate(()=>{
     const d=document.querySelector('#game').dataset;
     return {ground:JSON.parse(d.physicsGround),resources:JSON.parse(d.foundation)};
    });
    console.log({flight,quality,ground,resources,decoded:stream.decodedBytes,evictions:stream.evictions,partial:atlas.partial});
    assert.ok(stream.decodedBytes<=48*1024**2);
    assert.ok(Number.isFinite(ground.altitudeMslM)&&Number.isFinite(ground.terrainMslM));
    assert.ok(Math.abs(ground.terrainMslM-ground.physicsTerrainMslM)<.01);
    assert.deepEqual(errors,[]);
   }
   const final=await state();
   assert.ok(final.atlas.partial>initial.atlas.partial);
   assert.ok(final.stream.evictions>initial.stream.evictions);
  }
  console.log('Reload and quality checks passed.');
 }
}finally{await browser?.close();await server.close();}
