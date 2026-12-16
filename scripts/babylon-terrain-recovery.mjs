import {chromium} from 'playwright';
import {preview} from 'vite';
import {strict as assert} from 'node:assert';
// Exercise the main-thread and full-upload paths while a missing tile recovers.
// Keep the glider stationary so demand for the missing image cannot move away.
const server=await preview({preview:{host:'127.0.0.1',port:4189}});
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
}finally{await browser?.close();await server.close();}
