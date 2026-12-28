// Matched inspection only. Camera tracks pause JSBSim, unlike m74-flight.
import {chromium} from 'playwright';
import {mkdirSync,mkdtempSync} from 'node:fs';
import assert from 'node:assert/strict';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const terrain={frame:createLocalFrame({lat:62.235,lon:8.245278,elevationM:583}),elevationMsl:()=>583};
const pose=(x,z,agl,heading,pitch)=>reviewPose({x,z,agl,heading,pitch,view:'landscape'},terrain);
const views={
 apron:[pose(270,165,8,212,-12)],
 hangar:[pose(243,204,4,205,-4)],
 approach:Array.from({length:121},(_,i)=>pose(700-i*.5,400-i*.29,45,300,-10))
};
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m75-views-');
console.log(dir);
const originals=new Map();
const [reference,candidate]=process.argv.includes('--m76')?['m75','m76']:['m73','m75'];
const browser=await chromium.launch({channel:'chrome'});
try{
 for(const [label,base] of [[reference,process.argv[2]],[candidate,process.argv[3]]]){
  const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Error compiling/.test(m.text()))errors.push(m.text())});
  await p.goto(new URL('?location=bjorli&aircraft=as33me&cloudMode=m66&m73=1&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=runway',base).href,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#scenery-review',{timeout:120000});
  await p.keyboard.press('h');
  await p.waitForFunction(()=>{
   const c=document.querySelector('#game');
   return c.flightViewTrack&&c.readTerrainActivity&&c.dataset.terrainLods?.split(',').length===7;
  },null,{timeout:150000});
  await p.evaluate(()=>{
   const t=document.querySelector('#game').flightViewTrack;
   t.pin=t.load;
   t.load=()=>{};
  });
  for(const [name,rows] of Object.entries(views)){
   await p.evaluate(track=>document.querySelector('#game').flightViewTrack.pin(track),rows);
   await p.waitForTimeout(5500);
   await p.waitForFunction(()=>{
    const c=document.querySelector('#game'),s=c.readTerrainActivity(),v=JSON.parse(c.dataset.vegetationStats||'null');
    return v&&!v.pending&&c.dataset.terrainLods?.split(',').length===7&&!s.pending&&!s.active&&!s.blends&&!s.loadingRings;
   },null,{timeout:90000});
   const capture=async suffix=>{
    const key=name+suffix;
    const image=decodeRgbPng(await p.screenshot({path:dir+'/'+label+'-'+key+'.png'}));
    if(label===reference)originals.set(key,image);
    else{
     const ref=originals.get(key);
     assert.equal(image.out.length,ref.out.length);
     let sum=0;
     for(let i=0;i<ref.out.length;i++)sum+=Math.abs(ref.out[i]-image.out[i]);
     console.log(key,'mean absolute channel difference',sum/ref.out.length);
    }
   };
   await capture('');
   if(rows.length>1){
    await p.evaluate(()=>document.querySelector('#game').flightViewTrack.play());
    await p.waitForFunction(()=>!document.querySelector('#game').flightViewTrack.playing);
    await capture('-end');
   }
   const mirror=await p.evaluate(()=>JSON.parse(document.querySelector('#game').dataset.lakeMirror));
   console.log(label,name,mirror.width,mirror.height,mirror.passes,mirror.reused);
   assert.deepEqual(errors,[]);
  }
  await p.close();
 }
}finally{await browser.close()}
