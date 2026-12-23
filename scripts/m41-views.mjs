import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const label=process.argv[2]??'candidate';
assert.match(label,/^[a-z0-9-]+$/);
const walls=process.argv.includes('--m42');
const paired=walls&&['m41','m42'].includes(label);
const prior=label==='prior'||(paired&&label==='m41');
const dir=paired?'tmp/m42/finish/'+label:(walls?'tmp/m42/':'tmp/m41/')+label;
const variants=walls?(prior?'&scenery42=0':'&scenery42=1'):label==='control'?'&scenery41=0':label==='opening'?'&rockGeometry=0':label==='soft-rock'?'&rockDetail=0':'&scenery42=0';
mkdirSync(dir,{recursive:true});
const server=await createServer({logLevel:'error',server:{hmr:false,watch:null,host:'127.0.0.1',port:4280}});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
 for(const mode of ['explorer','flight']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[],responses=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('console',m=>{if(/Regional rock detail unavailable|WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile/i.test(m.text())){if(!errors.length)console.error(m.text().slice(0,1200));errors.push(m.text().slice(-500));}});
  page.on('response',r=>{if(r.url().includes('bjorli-rock'))responses.push(r.status())});
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay'+variants+(mode==='explorer'?'&sceneryreview=explorer':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:150000});
  if(mode==='explorer')await page.keyboard.press('h');
  const row=reviewPose({...(walls?{x:36400,z:-42500,agl:597,pitch:4}:{x:75600,z:-46800,agl:1110,pitch:-32}),heading:0,view:mode==='flight'?'cockpit':'landscape'},{frame,elevationMsl:()=>583});
  await page.evaluate(row=>{
    const t=document.querySelector('#game').flightViewTrack;
    const load=t.load;window.pinRockView=pose=>{row=pose;t.load();};t.load=()=>load([row]);t.load();
  },row);
  await page.waitForTimeout(12000);
  await page.waitForFunction(()=>{
    const c=document.querySelector('#game'),s=c.readTerrainActivity();
    return !s.loadingRings&&!s.blends&&!s.pending&&!JSON.parse(c.dataset.vegetationStats||'{}').pending;
  },null,{timeout:150000});
  await page.waitForTimeout(2000);
  await page.screenshot({path:dir+'/'+mode+'.png'});
  assert.deepEqual(responses,!walls&&label==='control'?[]:[200]);
  const timing=(moving=false)=>page.evaluate(async ({moving,start})=>{
    const d=document.querySelector('#game').dataset,times=[];
    let last;
    for(let i=0;i<270;i++){
      if(moving){
        // Same south-to-north translation for the glider origin and eye.
        const pose=start.slice();
        pose[2]-=i*.6;
        pose[9]-=i*.6;
        window.pinRockView(pose);
      }
      const t=await new Promise(requestAnimationFrame);
      if(i>=30)times.push(t-last);
      last=t;
    }
    times.sort((a,b)=>a-b);
    const {gpuMedianMs,gpuSamples}=JSON.parse(d.flightPasses||'{}');
    return {gpuMedianMs,gpuSamples,renderer:d.renderer,profile:d.atmosphereProfile,quality:d.cloudQuality??document.querySelector('#cloud-quality').value,resolution:d.cloudResolution,march:d.cloudMarch,scale:d.renderScale,median:times[120],p95:times[228],over25ms:times.filter(t=>t>25).length};
  },{moving,start:row});
  const stats=await timing();
  stats.motion=await timing(true);
  stats.rocks=await page.evaluate(()=>document.querySelector('#game').rockStats);
  if(walls){
   stats.wallResolution=await page.locator('#game').getAttribute('data-wall-resolution');
   assert.equal(stats.wallResolution,prior?'1024':'2048');
   stats.cliffVertices=await page.evaluate(()=>JSON.parse(document.querySelector('#game').dataset.terrainGrid).cliffVertices??0);
   if(!prior)assert.ok(stats.cliffVertices>0,'Missing cliff relief');
  }else if(!['opening','control'].includes(label)){
   assert.ok(stats.rocks?.count>0,'Missing 3D rocks on the scree pass');
   stats.sweep=await page.evaluate(async start=>{
    const counts=[];
    for(let i=0;i<=160;i++){
     const pose=start.slice();
     pose[1]+=i*10;pose[8]+=i*10;
     window.pinRockView(pose);
     await new Promise(requestAnimationFrame);
     counts.push(document.querySelector('#game').rockStats.count);
    }
    return counts;
   },row);
   assert.equal(stats.sweep.at(-1),0);
   assert.ok(stats.sweep.some(n=>n>0&&n<stats.rocks.count/3));
  }
  console.log(mode,browser.version(),stats,errors.slice(0,2));
  assert.equal(stats.renderer,'webgpu');assert.deepEqual(errors,[]);
  writeFileSync(dir+'/'+mode+'.json',JSON.stringify({row,stats,browser:browser.version()},null,2));
  // Look across the exposed blocks and up towards a cliff instead of
  // looking down at the panel. Keep camera jumps outside timing windows.
  for(const [name,x,z,msl,pitch] of (walls?[...(paired?[['middle',36400,-40750,1650,-6]]:[]),['ridge',78800,34300,1880,-4],['scree',75600,-46800,1576,-12]]:[['apron',75600,-46800,1576,-12],['blocks',78800,34300,1880,-4],['face',36400,-42500,1180,4]])){
   const jump=reviewPose({x,z,agl:msl-583,heading:0,pitch,view:mode==='flight'?'cockpit':'landscape'},{frame,elevationMsl:()=>583});
   await page.evaluate(pose=>window.pinRockView(pose),jump);
   await page.waitForTimeout(6000);
   await page.waitForFunction(()=>{
    const s=document.querySelector('#game').readTerrainActivity();
    return !s.loadingRings&&!s.blends&&!s.pending;
   },null,{timeout:120000});
   console.log(mode,name,await page.evaluate(()=>document.querySelector('#game').rockStats));
   await page.screenshot({path:dir+'/'+mode+'-'+name+'.png'});
   assert.deepEqual(errors,[]);
  }
  await page.close();
 }
}finally{await browser?.close();await server.close();}
