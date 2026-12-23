import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const label=process.argv[2]??'candidate';
assert.match(label,/^[a-z0-9-]+$/);
const crowns=process.argv.includes('--crowns');
const m40=crowns||process.argv.includes('--m40');
const bands=m40||process.argv.includes('--bands');
const edges=bands||process.argv.includes('--edges');
const m39=edges||process.argv.includes('--m39');
// Keep timestamp readbacks separate from normal timing and captures.
const paired=crowns&&process.argv.includes('--paired');
const gpu=paired||m39&&process.argv.includes('--gpu');
// Repeat just the cockpit timing windows without replacing the visual pair.
const cockpit=bands&&process.argv.includes('--cockpit');
// Repeat frame pacing in either order without overwriting the M40 images.
const pacing=m40&&process.argv.includes('--timing');
const m38=m39||process.argv.includes('--m38');
const m37=m38||process.argv.includes('--m37');
const root=crowns?'tmp/m40/finish/':m40?'tmp/m40/':m39?'tmp/m39/':m38?'tmp/m38/':m37?'tmp/m37/':'tmp/m36/';
const dir=root+(m40?'':bands?'bands/':edges?'edges/':'')+(cockpit?'cockpit-':'')+(paired?'paired-':gpu?'gpu-':pacing?'timing-':m38?'views-':'')+label;
const control=crowns?'&cloudCrowns=0':m40?'&scenery40=0':bands?'&cloudBands=0':edges?'&cloudEdges=0':m39?'&scenery39=0':'&scenery38=0';
const variants=(!m40?'&scenery40=0':!crowns?'&cloudCrowns=0':'')+(edges&&!bands?'&cloudBands=0':'')+(m39&&!edges?'&cloudEdges=0':'')+(gpu?'&passprofile=gpu':'')+(m39?'':'&scenery39=0')+
 (m38&&label==='control'?control:'')+'&scenery36='+(!m37&&label==='control'?0:1)+
 '&scenery37='+(m38||m37&&label!=='control'?1:0);
mkdirSync(dir,{recursive:true});
// Pin only the inspection cloud clock so sunward boundaries align
// across captures even when the initial terrain load takes longer.
const plugins=m38?[{name:'m38-views',transform(s,id){
 if(!id.endsWith('/src/app/game.js'))return;
 assert.ok(s.includes('flightCloudTime+=wallDt;'));
 return s.replace('flightCloudTime+=wallDt;', 'flightCloudTime=30;');
}}]:[];
if(paired)plugins.push((await import('./m40-cloud-pair.mjs')).pairedCloudPass());
const server=await createServer({plugins,logLevel:'error',server:{hmr:false,watch:null,host:'127.0.0.1',port:4280}});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
 for(const mode of cockpit?['flight']:gpu?['explorer']:['explorer','flight']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile/i.test(m.text())){if(!errors.length)console.error(m.text().slice(0,1200));errors.push(m.text().slice(-500));}});
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay'+variants+(mode==='explorer'?'&sceneryreview=explorer':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:150000});
  if(mode==='explorer')await page.keyboard.press('h');
  const row=reviewPose({x:-24648,z:-26160,agl:1417,heading:331,pitch:-7,view:mode==='flight'?'cockpit':'landscape'},{frame,elevationMsl:()=>583});
  await page.evaluate(row=>{
    const t=document.querySelector('#game').flightViewTrack;
    const load=t.load;window.pinCloudView=pose=>{row=pose;t.load();};t.load=()=>load([row]);t.load();
  },row);
  await page.waitForTimeout(12000);
  await page.waitForFunction(()=>{
    const c=document.querySelector('#game'),s=c.readTerrainActivity();
    return !s.loadingRings&&!s.blends&&!s.pending&&!JSON.parse(c.dataset.vegetationStats||'{}').pending;
  },null,{timeout:150000});
  await page.waitForTimeout(2000);
  await page.screenshot({path:dir+'/'+mode+'.png'});
  const timing=(moving=false)=>page.evaluate(async moving=>{
    const d=document.querySelector('#game').dataset,times=[];
    let last;
    for(let i=0;i<270;i++){
      if(moving)window.pinCloudView(window.cloudPath[i+1]);
      const t=await new Promise(requestAnimationFrame);
      if(i>=30)times.push(t-last);
      last=t;
    }
    times.sort((a,b)=>a-b);
    const {gpuMedianMs,gpuSamples}=JSON.parse(d.flightPasses||'{}');
    return {gpuMedianMs,gpuSamples,renderer:d.renderer,profile:d.atmosphereProfile,quality:d.cloudQuality??document.querySelector('#cloud-quality').value,resolution:d.cloudResolution,march:d.cloudMarch,scale:d.renderScale,median:times[120],p95:times[228],over25ms:times.filter(t=>t>25).length};
  },moving);
  const stats=await timing();
  // Fixed cloud clock and camera. Sample separate presentation frames
  // outside the timing window to measure reconstruction flicker.
  async function captureStrip(name,y,height){
   for(let i=0;i<8;i++){
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    await page.screenshot({path:dir+'/'+mode+'-'+name+'-'+i+'.png',clip:{x:0,y,width:1440,height}});
   }
  }
  if(edges&&!gpu&&!cockpit&&!pacing)await captureStrip('sky',96,248);
  if(m38){
   // Broken low clouds, looking towards the sun across the same valley.
   const evening=reviewPose({x:-24648,z:-26160,agl:680,heading:305,pitch:5,view:mode==='flight'?'cockpit':'landscape'},{frame,elevationMsl:()=>583});
   await page.evaluate(pose=>{
    for(const [id,value] of Object.entries({'condition-date':'2026-06-21','time-of-day':20,'cloud-cover':42,'cloud-base':1650,'cloud-depth':1450,'high-cloud-cover':0})){
     const el=document.getElementById(id);
     el.value=String(value);
     el.dispatchEvent(new Event('input'));
    }
    window.pinCloudView(pose);
   },evening);
   await page.waitForTimeout(6000);
   await page.screenshot({path:dir+'/'+mode+'-sun.png'});
   stats.sunward=await timing();
   // Measure the same backlit bank over multiple presentations outside timing.
   if(bands&&!gpu&&!cockpit&&!pacing)await captureStrip('rim',0,304);
  }
  if(m39){
   // A sunlit flank near cloud base. Keep the same weather and eye in
   // both versions, including a short translation to check edge stability.
   const poses=Array.from({length:271},(_,i)=>reviewPose({
    x:-24648+i*.50,z:-26160+i*.25,agl:1820,heading:116,pitch:9,
    view:mode==='flight'?'cockpit':'landscape'
   },{frame,elevationMsl:()=>583}));
   await page.evaluate(rows=>{
    for(const [id,value] of Object.entries({'time-of-day':14,'cloud-cover':49,'cloud-base':1550,'cloud-depth':2150})){
     const el=document.getElementById(id);
     el.value=String(value);
     el.dispatchEvent(new Event('input'));
    }
    window.cloudPath=rows;
    window.pinCloudView(rows[0]);
   },poses);
   await page.waitForTimeout(6000);
   await page.screenshot({path:dir+'/'+mode+'-near.png'});
   stats.near=await timing();
   stats.moving=await timing(true);
   await page.screenshot({path:dir+'/'+mode+'-end.png'});
  }
  if(gpu){
   for(const [name,view] of Object.entries({day:stats,sunward:stats.sunward,near:stats.near,moving:stats.moving})){
    const samples=Object.entries(view.gpuMedianMs||{}).filter(([key])=>bands&&!m40?/Cumulus history/.test(key):/motion/i.test(key));
    console.log(label,mode,name,samples);
    assert.ok(samples.length,'No cloud timestamps');
    if(paired)for(const pass of ['Cumulus','Alternate']){
     for(const suffix of [' motion',' history 0',' history 1']){
      assert.ok(view.gpuSamples[pass+suffix]>=60,'Insufficient samples for '+pass+suffix);
     }
    }
   }
  }else console.log(mode,browser.version(),stats,errors.slice(0,2));
  assert.equal(stats.renderer,'webgpu');assert.deepEqual(errors,[]);
  writeFileSync(dir+'/'+mode+'.json',JSON.stringify({row,stats,browser:browser.version()},null,2));
  await page.close();
 }
}finally{await browser?.close();await server.close();}
