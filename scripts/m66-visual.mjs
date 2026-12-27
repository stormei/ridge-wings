// Fixed flight and Explorer references. Each run owns a new local directory.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {signature} from './m35-signature.mjs';

const label=process.argv[2]??'candidate';
assert.match(label,/^[a-z0-9-]+$/);
assert.notEqual(label,'frozen','Frozen M66 captures are read-only');
const root='tmp/m66-freeze',dir=root+'/'+label;
mkdirSync(root,{recursive:true});
mkdirSync(dir);
const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
const weather={'weather-preset':'soaring','atmosphere-model':'strong','condition-date':'2026-06-21',
 'time-of-day':14,'wind-speed-setting':9,'wind-direction-setting':135,'trees-setting':'high',
 'lift-guide-setting':'off','cloud-quality':'cinematic'};
const poses={
 bjorli:{x:0,z:0,msl:883,heading:300,pitch:-24,view:'landscape'},
 romsdalen:{x:-24648,z:-26160,msl:2000,heading:331,pitch:-10,view:'landscape'},
 cockpit:{x:0,z:0,msl:1900,heading:320,pitch:2,view:'cockpit'}
};
const server=await createServer({server:{hmr:false,watch:null,host:'127.0.0.1',port:4278},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({channel:'chrome'});
 const result={browser:browser.version(),views:{}};
 for(const [name,pose] of Object.entries(poses)){
  const page=await browser.newPage({viewport:{width:1100,height:700},deviceScaleFactor:1});
  console.log('Opening',name);const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  page.on('console',m=>{
   if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|terrain imagery unavailable/i.test(m.text()))
    errors.push(m.text().slice(0,160));
  });
  if(pose.view==='cockpit')await page.addInitScript(w=>localStorage.setItem('flightline-weather-v10',JSON.stringify(w)),weather);
  const explorer=pose.view==='landscape';
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&cloudMode=m66'+(explorer?'&sceneryreview=explorer':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:150000});
  console.log('Rings loaded',name);if(explorer)await page.keyboard.press('h');
  await page.evaluate(row=>{
   const t=document.querySelector('#game').flightViewTrack;
   const pin=t.load.bind(t);
   t.load=()=>pin([row]);
   t.load();
  },reviewPose({...pose,agl:0},{frame,elevationMsl:()=>pose.msl}));
  await page.waitForTimeout(15000);
  await page.waitForFunction(()=>{
   const c=document.querySelector('#game'),s=c.readTerrainActivity();
   return !s.loadingRings&&!s.blends&&!s.pending&&!JSON.parse(c.dataset.vegetationStats||'{}').regionalForest?.pending;
  },null,{timeout:150000});
  await page.waitForTimeout(2000);
  const info=await page.evaluate(()=>{
   const c=document.querySelector('#game'),d=c.dataset;
   const settings=Object.fromEntries(['condition-date','cloud-comparison','atmosphere-model','cloud-base','cloud-depth','cloud-cover','high-cloud-cover','wind-speed-setting','wind-direction-setting','time-of-day','trees-setting','cloud-quality'].map(id=>[id,document.getElementById(id).value]));
   return {renderer:d.renderer,lods:d.terrainLods,grid:d.cloudResolution,profile:d.cloudProfile,settings,
    failed:c.readTerrainActivity().failed+JSON.parse(d.alpineDetail).failed+JSON.parse(d.terrainGrid).fallbackJobs};
  });
  console.log(name,info,errors);
  assert.equal(info.renderer,'webgpu');
  assert.equal(info.settings['cloud-comparison'],'m66');
  assert.equal(info.settings['atmosphere-model'],explorer?'fair':'strong');
  assert.equal(info.profile,'moisture');
  assert.equal(info.lods.split(',').length,7);
  assert.equal(info.failed,0);
  const png=await page.screenshot({path:dir+'/'+name+'.png'});
  assert.deepEqual(errors,[]);
  result.views[name]={pose,...info,...signature(png)};
  await page.close();
 }
 writeFileSync(dir+'/views.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});
}finally{await browser?.close();await server.close()}
