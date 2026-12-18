// Capture matching Bjorli production views without flying during tile loading.
// node scripts/babylon-land-detail-check.mjs --build=dist --output=tmp/cinematic-land/after
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';

const option=(key,fallback)=>process.argv.slice(2).find(a=>a.startsWith(key+'='))?.slice(key.length+1)??fallback;
const outDir=option('--build','dist'),output=option('--output','tmp/cinematic-land/after');
const viewport={width:1100,height:680},deviceScaleFactor=2;
const cockpit=[
 {name:'valley',yaw:-48,pitch:-15,fov:78},
 {name:'canopy',yaw:-60,pitch:-20,fov:24},
 {name:'slope',yaw:-60,pitch:-6,fov:20}
];
const field=[
 {name:'forest-edge',camera:'Forest edge'},
 {name:'woodland',camera:'Woodland canopy'},
 {name:'approach',camera:'Approach'}
];
await mkdir(output,{recursive:true});
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4195}});
const results=[],errors=[];
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 for(const [query,shots] of [['preview=cockpit&reflectioncompare=1',cockpit],['airfieldinspect=1',field]]){
  const page=await browser.newPage({viewport,deviceScaleFactor});
  const report=message=>{if(errors.length<5){errors.push(message.slice(0,900));console.error(message.slice(0,1000));}};
  page.on('pageerror',e=>report(e.message));
  page.on('console',m=>{
   if(/WebGPU uncaptured|SHADER ERROR|Validation Error|BJS .*Error|Flight startup failed|Vegetation resources unavailable/i.test(m.text()))report(m.text());
  });
  const url=new URL('/?location=bjorli&aircraft=as33me&atmosphere=cinematic&cockpitinspect=1&meacceptance=midday&'+query,server.resolvedUrls.local[0]);
  console.log('Loading',outDir,query);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(airfield=>{
   const d=document.querySelector('#game').dataset;
   if(d.terrainLods?.split(',').length!==7)return false;
   if(!airfield)return JSON.parse(d.as33Me||'{}').station==='cockpit';
   const s=JSON.parse(d.bjorliAirfield||'{}');
   return s.grounded&&s.loaded===s.total;
  },shots===field,{timeout:180000});
  for(const [id,value] of [['trees-setting','high'],['lift-guide-setting','off'],['cloud-quality','cinematic']]){
   await page.locator('#'+id).selectOption(value,{force:true});
  }
  for(const view of shots){
   if(view.camera)await page.getByRole('button',{name:view.camera,exact:true}).click();
   else await page.evaluate(v=>postMessage({type:'discus-reflection-camera',...v},location.origin),view);
   const data=await page.evaluate(async v=>{
    const canvas=document.querySelector('#game'),d=canvas.dataset;
    const read=key=>JSON.parse(d[key]||'null');
    // The forest reports when each packed bank is published. Wait through
    // camera damping, at least four cloud cycles and the 480 ms tree fade.
    const begin=performance.now();
    let last,stable=0,changed=begin;
    for(;;){
     const now=await new Promise(requestAnimationFrame);
     const signature=[d.vegetationStats,d.terrainLods,d.terrainGrid,d.cockpitFov,d.bjorliInspection,d.cloudResolution,d.terrainFocus].join('|');
     if(last!==signature){changed=now;stable=0;last=signature;}
     const aimed=v.camera?d.bjorliInspection===v.camera:d.cockpitFov?.endsWith('/'+v.fov.toFixed(1)+'h');
     // An inspection camera move can keep all seven old layers visible
     // during a new strip upload. Wait for a recenter check and its fade.
     if(aimed&&++stable>=64&&now-changed>=1300&&now-begin>=(v.camera?6200:3500)&&
      d.terrainLods?.split(',').length===7&&!read('terrainFocus')?.settling&&read('terrainStream')?.active===0&&read('terrainBlends')?.active===0&&
      Number(d.vegetationTreeTriangles)>0&&!read('vegetationStats')?.pending&&d.cloudHistory==='reproject')break;
     if(now-begin>45000)throw Error('View did not settle: '+v.name+' '+signature);
    }
    return {profile:d.atmosphereProfile,renderer:d.renderer,output:canvas.width+'x'+canvas.height,
     scenery:d.meResolution,clouds:d.cloudResolution,taa:d.sceneryTaa,weather:read('meAcceptance'),
     inspection:d.bjorliInspection,airfield:read('bjorliAirfield'),cockpitFov:d.cockpitFov,
     terrain:d.terrainLods,focus:read('terrainFocus'),ridge:read('ridgeLight'),slopes:d.terrainSlopes,terrainGrid:read('terrainGrid'),terrainStream:read('terrainStream'),
     terrainAtlas:read('terrainAtlas'),trees:document.querySelector('#trees-setting').value,
     vegetationStats:read('vegetationStats')};
   },view);
   assert.deepEqual(errors,[]);
   assert.equal(data.renderer,'webgpu');
   assert.equal(data.profile,'cinematic');
   assert.equal(data.weather.name,'midday');
   assert.equal(data.trees,'high');
   assert.equal(data.terrainGrid.fallbackJobs,0);
   assert.equal(data.terrainStream.fallbackTiles,0);
   if(data.focus)assert.equal(data.focus.key,data.focus.wanted);
   if(data.focus?.patches){
    assert.ok(data.focus.tiles<=16);
    assert.equal(data.ridge.patches.filter(Boolean).length,data.focus.patches);
    assert.equal(data.ridge.patches[0],data.focus.segments);
   }
   if('canopyUpdates' in data.vegetationStats)assert.ok(data.vegetationStats.canopyUpdates>0);
   if(view.camera)assert.deepEqual(data.airfield.errors,[]);
   console.log(view.name,data.output,data.terrain,data.focus,data.vegetationStats.canopyTiles,data.vegetationStats.lod,data.vegetationStats.treeTriangles);
   await page.screenshot({path:output+'/'+view.name+'.png',style:'body > :not(#game){visibility:hidden!important}'});
   results.push({...view,...data});
   await writeFile(output+'/views.json',JSON.stringify(results,null,2));
  }
  await page.close();
 }
}finally{await browser?.close();await server.close();}
