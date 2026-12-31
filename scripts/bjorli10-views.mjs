// Static review only. Do not time the screenshot or terrain settling frames.
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {preview} from 'vite';
import {chromium} from 'playwright';
import manifest from './bjorli10-routes.json' with {type:'json'};
import {presets} from '../src/ui/scenery-review/presets.js';

const [, ,outDir,label,...selected]=process.argv;
assert.ok(outDir&&label&&/^[\w-]+$/.test(label));
const trial=process.env.B10_TRIAL??'';
assert.ok(['','forest','ground','exterior','scenery','combined'].includes(trial));
const folder='tmp/bjorli10/'+label;
await mkdir(folder,{recursive:true});
// Test the verge from above and across the strip without adding buttons
// to the in-flight review UI. The highest pose crosses the old 34 m gate.
const checks={
 shingle:{...presets.current,label:'Rauma gravel',agl:6,heading:74,pitch:-22},
 cove:{...presets.shore,label:'Lake cove',agl:11,heading:355,pitch:-10},
 raised:{...presets.verge,label:'Raised verge',agl:36,pitch:-34},
 across:{...presets.verge,label:'Across verge',agl:12,heading:158,pitch:-32}
};
const {lights}=manifest;
const views=selected.length?selected:manifest.views;
const forest=process.env.B10_FOREST==='0'?'0':'1';
const viewport={width:1280,height:800};
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
const errors=[],report={trial,forest,version:manifest.version,outDir,viewport,errors,frames:[]};
try{
 browser=await chromium.launch({channel:'chrome'});
 report.chrome=browser.version();
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
 page.on('console',m=>{
  if(m.type()==='error'||/GPUValidationError|invalid shader module|device lost|Using procedural (station|bjorliheimen)|Yard coverage unavailable/i.test(m.text())){
   if(!errors.length)console.error(m.text().slice(0,1800));
   errors.push(m.text().slice(0,300));
  }
 });
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=valley&wind=12&foundation=1&b10trial='+trial+'&bjorliForest='+forest);
 const panel=page.locator('#scenery-review');
 await panel.waitFor({state:'attached',timeout:120000});
 if(await panel.isVisible())await page.keyboard.press('h');
 for(const view of views){
  const override=Object.hasOwn(checks,view);
  const preset=view==='shingle'?'current':view==='cove'?'shore':override?'verge':view;
  assert.ok(Object.hasOwn(presets,preset));
  const pose=override?checks[view]:presets[view];
  // The westernmost mapped shore of Lesjaskogsvatnet is 6.28 km east.
  // Allow only the two named lake views outside the settlement square.
  assert.ok(['mirror','shore'].includes(preset)||Math.max(Math.abs(pose.x),Math.abs(pose.z))<=5000);
  await panel.locator('[data-preset="'+preset+'"]').evaluate(b=>b.click());
  if(override)await page.evaluate(pose=>{
   for(const key of ['agl','heading','pitch']){
    const el=document.getElementById('review-'+key);
    el.value=String(pose[key]);
    el.dispatchEvent(new Event('input',{bubbles:true}));
   }
  },pose);
  await page.waitForTimeout(1800);
  for(const [light,[time,cover]] of Object.entries(lights)){
   await page.evaluate(({time,cover})=>{
    for(const [key,value] of [['review-time',time],['cloud-cover',cover],['cloud-quality','cinematic']]){
     const el=document.getElementById(key);
     if(el.value===String(value))continue;
     el.value=value;
     el.dispatchEvent(new Event('input',{bubbles:true}));
     el.dispatchEvent(new Event('change',{bubbles:true}));
    }
   },{time,cover});
   await page.waitForTimeout(900);
   const info=await page.evaluate(async ({view,first})=>{
    const g=document.querySelector('#game'),d=g.dataset;
    let idle=0;
    for(let i=0;i<600;i++){
     const a=g.readTerrainActivity(),v=JSON.parse(d.vegetationStats||'null');
     idle=d.sceneryReview===view&&d.terrainLods&&v&&!v.pending&&!a.active&&!a.pending&&!a.heightRequests&&!a.heightUpdates&&!a.loadingRings&&!a.blends?idle+1:0;
     // Idle counters can precede the last vegetation bank's fade-in.
     // Require a continuous quiet period after each camera jump.
     if(idle>=(first?32:6))return {renderer:d.renderer,lods:d.terrainLods,resolution:d.meResolution,visible:v.visible,terrain:JSON.parse(d.terrainStream||'null'),
      settings:Object.fromEntries(['time-of-day','condition-date','cloud-cover','cloud-quality','trees-setting','wind-speed-setting'].map(k=>[k,document.getElementById(k).value]))};
     await new Promise(resolve=>setTimeout(resolve,150));
    }
    throw Error('Unsettled '+view+' '+JSON.stringify(g.readTerrainActivity()));
   },{view:preset,first:light===Object.keys(lights)[0]});
   assert.deepEqual(errors.slice(0,1),[]);
   assert.equal(info.renderer,'webgpu');
   assert.equal(info.resolution,'1280x800 / 1280x800');
   assert.equal(info.lods.split(',').length,7);
   assert.equal(info.terrain.failed,0);
   assert.equal(info.settings['trees-setting'],'high');
   assert.equal(+info.settings['time-of-day'],time);
   assert.equal(+info.settings['cloud-cover'],cover);
   assert.equal(info.settings['cloud-quality'],'cinematic');
   const file=view+'-'+light+'.png';
   await page.screenshot({path:folder+'/'+file});
   report.frames.push({file,pose,...info});
   await writeFile(folder+'/views.json',JSON.stringify(report,null,2));
   console.log(file,info.resolution,info.visible);
  }
 }
 assert.ok(report.frames.length);
 assert.deepEqual(errors,[]);
}finally{
 await writeFile(folder+'/views.json',JSON.stringify(report,null,2));
 await browser?.close();
 await server.close();
}
