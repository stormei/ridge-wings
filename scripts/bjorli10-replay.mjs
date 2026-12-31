// Paused simulator with wall-clock camera motion. Keep separate from live flight.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {makeTrack} from './bjorli10-track.mjs';
import {evaluateFlight} from './bjorli10-pacing.mjs';

const [, ,outDir,label,route]=process.argv;
assert.ok(outDir&&label&&/^[\w-]+$/.test(label));
const track=makeTrack(route);
const trial=process.env.B10_TRIAL??'';
assert.ok(['','forest','ground','exterior','scenery','combined'].includes(trial));
const folder='tmp/bjorli10/'+label;
await mkdir(folder,{recursive:true});
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
const errors=[],report={trial,outDir,route,version:track.version,errors};
try{
 browser=await chromium.launch({channel:'chrome'});
 report.chrome=browser.version();
 const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='error'||/GPUValidationError|invalid shader module|device lost/i.test(m.text()))errors.push(m.text().slice(0,300));
 });
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&bjorli10=native&b10trial='+trial);
 await page.waitForFunction(()=>{
  const g=document.querySelector('#game');
  return g?.flightViewTrack&&g.dataset.terrainLods?.split(',').length===7&&JSON.parse(g.dataset.as33Me||'{}').station==='cockpit';
 },null,{timeout:120000});
 await page.evaluate(row=>document.querySelector('#game').flightViewTrack.load([row]),track.poses[0]);
 await page.waitForTimeout(30000);
 const {gaps,sizes,samples}=await page.evaluate(async({poses,seconds})=>{
  const canvas=document.querySelector('#game'),d=canvas.dataset;
  const tick=()=>new Promise(requestAnimationFrame);
  const gaps=[],sizes=[],samples=[],row=poses[0].slice(),one=[row];
  const start=await tick();
  let last=start;
  while(last-start<seconds*1000){
   const now=await tick(),t=now-start;
   gaps.push(now-last);sizes.push(d.meResolution);last=now;
   if(t>=samples.length*1000)samples.push([t,d.renderer,d.sceneryTaa,d.cloudMarch,JSON.parse(d.vegetationStats||'{}').visible]);
   const k=Math.min(t/100,poses.length-1),i=Math.min(Math.floor(k),poses.length-2);
   const a=poses[i],b=poses[i+1],u=k-i;
   for(let j=0;j<14;j++)row[j]=a[j]+u*(b[j]-a[j]);
   for(const j of [3,10]){
    const norm=Math.hypot(row[j],row[j+1],row[j+2],row[j+3]);
    for(let l=j;l<j+4;l++)row[l]/=norm;
   }
   canvas.flightViewTrack.load(one);
  }
  return {gaps,sizes,samples};
 },track);
 report.samples=samples;
 report.gaps=gaps;
 report.quality=evaluateFlight(gaps,sizes,'native');
 delete report.quality.cuts;
 delete report.quality.legs;
 console.log(route,report.quality);
 await page.screenshot({path:folder+'/'+route+'.png'});
 assert.deepEqual(errors,[]);
 assert.ok(samples.every(s=>s[1]==='webgpu'));
 assert.ok(report.quality.passed);
}finally{
 await writeFile(folder+'/'+route+'.json',JSON.stringify(report,null,2));
 await browser?.close();
 await server.close();
}
