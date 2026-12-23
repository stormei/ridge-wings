// Capture real provider imagery locally. Never regenerate references on a check.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {preview} from 'vite';
import {chromium} from 'playwright';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const [outDir='dist',label='candidate']=process.argv.slice(2);
assert.match(label,/^[a-z0-9-]+$/);
const dir='tmp/m27/visual/'+label;
if(existsSync(dir)&&!process.argv.includes('--resume'))throw Error('Choose a new capture label or explicitly resume an incomplete set');
mkdirSync(dir,{recursive:true});
const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
const {x,z}=frame.toLocal(61.6856,9.5200);
const views=[
 ['airfield',0,0,850,300,-24],
 ['fjord',16140,-101080,165,350,-22],
 ['village',31750,13250,210,240,-25],
 ['inland',x,z,196,121,-24],
 ['sjoa',frame.toLocal(61.6855,9.5204).x,frame.toLocal(61.6855,9.5204).z,605,124,-25],
 ['cockpit',67330,53500,800,121,-12]
];
function pose([name,x,z,agl,heading,pitch]){
 const i=Math.floor(x/8000),j=Math.floor(z/8000);
 const {channels,out}=decodeRgbPng(readFileSync('public/terrain/alpine/'+i+'_'+j+'.png'));
 const u=Math.round(x/10)-800*i,v=Math.round(z/10)-800*j;
 const h=(out.readUInt16BE((v*801+u)*channels)-1000)/10;
 return reviewPose({x,z,agl,heading,pitch,view:name==='cockpit'?'cockpit':'landscape'},{frame,elevationMsl:()=>h});
}
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4198,strictPort:true}});
const browser=await chromium.launch({channel:'chrome'});
try{
 const errors=[];
 for(const cockpit of [false,true]){
  const batch=views.filter(([name])=>(name==='cockpit')===cockpit&&!existsSync(dir+'/'+name+'.png'));
  if(!batch.length)continue;
  const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed/.test(m.text()))errors.push(m.text().slice(0,160));});
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli'+(process.argv.includes('--m42')?'&scenery42=1':'')+'&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay'+(cockpit?'':'&sceneryreview=explorer'),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:150000});
  if(!cockpit)await page.keyboard.press('h');
  for(const view of batch){
   const [name]=view;
   console.log('visiting',name);
   await page.evaluate(row=>{
    const t=document.querySelector('#game').flightViewTrack;
    // Pin the eye to a survey sample, independent of arrival order.
    t.pin??=t.load;
    t.load=()=>t.pin([row]);
    t.load();
   },pose(view));
   await page.waitForTimeout(15000);
   await page.waitForFunction(()=>{
    const c=document.querySelector('#game'),s=c.readTerrainActivity();
    return !s.loadingRings&&!s.blends&&!s.pending&&!JSON.parse(c.dataset.vegetationStats||'{}').regionalForest?.pending;
   },null,{timeout:120000});
   await page.waitForTimeout(2000);
   const result=await page.evaluate(()=>{
    const c=document.querySelector('#game'),d=c.dataset;
    return {renderer:d.renderer,lods:d.terrainLods,grid:JSON.parse(d.terrainGrid),stream:c.readTerrainActivity(),
     forest:JSON.parse(d.vegetationStats||'{}').regionalForest,alpine:JSON.parse(d.alpineDetail)};
   });
   console.log(name,result.lods,result.stream.failed,result.grid.workerJobs,errors);
   assert.equal(result.renderer,'webgpu');
   assert.equal(result.lods.split(',').length,7);
   assert.equal(result.grid.fallbackJobs,0);
   assert.equal(result.alpine.failed,0);
   assert.deepEqual(errors,[]);
   const path=dir+'/'+name;
   writeFileSync(path+'.json',JSON.stringify({view,browser:browser.version(),...result}));
   await page.screenshot({path:path+'.png'});
  }
  await page.close();
 }
}finally{await browser.close();await server.close();}
