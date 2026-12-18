// Compare the four startup profiles without advancing the flight model.
// The flight smoke script covers moving views and adaptive resolution.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {atmosphereProfiles} from '../src/rendering/babylon/atmosphere-profile.js';
import {cloudCascadeSize} from '../src/rendering/babylon/cloud-shadow.js';
import {temporalSize} from '../src/rendering/babylon/cloud-resolve.js';
import {summarizeFrames} from '../src/rendering/frame-statistics.js';

// With --lighting, record the same positions in each production bundle,
// separate from the interactive flight benchmark and its adaptive settings.
const args=process.argv.slice(2);
const lighting=args.includes('--lighting');
const option=(name,fallback)=>args.find(a=>a.startsWith(name+'='))?.slice(name.length+1)??fallback;
const width=1100,height=680,root=option('--output','tmp/atmosphere-branch');
const server=await preview({build:{outDir:option('--build','dist')},preview:{host:'127.0.0.1',port:4194}});
const results=[];
const views=[['forward',0,-10],['clouds',0,16],['valley',-48,-15]];
const cases=lighting&&args.includes('--quick')?[['midday',[views[0]]]]:lighting?[
 ['midday',[...views,['panel',0,-20,38]]],
 ['lowSun',[['evening',0,-10],['ridge',-48,-15]]],
 ['overcast',[['overcast',0,-10]]]
]:[['',views]];
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 for(const [tier,profile] of atmosphereProfiles.entries())for(const [weather,shots] of cases){
  if(args.some(a=>!a.startsWith('--'))&&!args.includes(profile))continue;
  const path=root+'/'+profile;
  await mkdir(path,{recursive:true});
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2});
  const errors=[];
  function report(text){
   if(errors.length>=8)return;
   errors.push(text.slice(0,1200));
   console.error(text.slice(0,1200));
  }
  page.on('pageerror',e=>report(e.message));
  page.on('console',m=>{
   if(/WebGPU uncaptured|SHADER ERROR|Validation Error|BJS .*Error|Flight startup failed/i.test(m.text()))
    report(m.text());
  });
  const url=new URL('/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&reflectioncompare=1',server.resolvedUrls.local[0]);
  if(tier)url.searchParams.set('atmosphere',profile);
  if(weather)url.searchParams.set('meacceptance',weather);
  console.log('Loading',profile,weather);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>{
   const d=document.querySelector('#game')?.dataset;
   return d?.terrainLods?.split(',').length===7&&JSON.parse(d.as33Me||'{}').station==='cockpit';
  },null,{timeout:150000});
  for(const [id,value] of [['trees-setting','high'],['lift-guide-setting','off'],['cloud-quality','cinematic']]){
   await page.locator('#'+id).selectOption(value,{force:true});
  }
  const expected=temporalSize(width*1.5,height*1.5,'cinematic',true,true,tier);
  for(const [name,yaw,pitch,fov=78] of shots){
   const data=await page.evaluate(async view=>{
    postMessage({type:'discus-reflection-camera',...view},location.origin);
    const d=document.querySelector('#game').dataset;
    // Allow camera changes and at least three complete Bayer cycles.
    for(let i=0;i<64;i++)await new Promise(requestAnimationFrame);
    return {profile:d.atmosphereProfile,renderer:d.renderer,output:d.meResolution,
     history:d.cloudHistory,resolution:d.cloudResolution,march:d.cloudMarch,taa:d.sceneryTaa,
     weather:JSON.parse(d.meAcceptance||'{}').name,ridge:d.ridgeLight,
     fallbacks:JSON.parse(d.terrainStream||'{}').fallbackTiles,
     cascades:d.cloudCascades,terrain:d.terrainLods,station:JSON.parse(d.as33Me).station};
   },{yaw,pitch,fov});
   if(weather){
    assert.equal(data.weather,weather);
    assert.equal(data.taa,'reproject');
    assert.equal(data.fallbacks,0);
   }
   if(lighting&&name==='forward'){
    const gaps=await page.evaluate(async()=>{
     const gaps=[];
     let last=await new Promise(requestAnimationFrame);
     for(let k=0;k<160;k++){
      const next=await new Promise(requestAnimationFrame);
      gaps.push(next-last);
      last=next;
     }
     return gaps;
    });
    const {fps,p95}=summarizeFrames(gaps.map(gap=>({gap})));
    data.fixed={fps,p95,gaps};
    console.log('Fixed view',fps,p95);
   }
   console.log(profile,name,data.resolution,data.march,data.cascades,data.history);
   assert.deepEqual(errors.slice(0,3),[]);
   assert.equal(data.profile,profile);
   assert.equal(data.station,'cockpit');
   assert.equal(data.renderer,'webgpu');
   assert.equal(data.history,'reproject');
   assert.equal(data.resolution,expected.output.width+'x'+expected.output.height);
   assert.equal(data.march,expected.width+'x'+expected.height);
   assert.equal(data.cascades,'2x'+cloudCascadeSize(tier));
   results.push({...data,name});
   await page.screenshot({path:path+'/'+name+'.png',style:'body > :not(#game){visibility:hidden!important}'});
  }
  await writeFile(path+'/views.json',JSON.stringify(results.filter(v=>v.profile===profile),null,2));
  await page.close();
 }
 assert.ok(results.length,'Specify standard, high, ultra or cinematic');
}finally{await browser?.close();await server.close();}
