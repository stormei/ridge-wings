import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const label=process.argv[2]??'current';
assert.match(label,/^[a-z0-9-]+$/);
assert.notEqual(label,'reference','Frozen M35 captures are read-only');
const control=label.startsWith('control');
const dir='tmp/m35/'+label;
mkdirSync(dir,{recursive:true});
// Limit the refresh hook to this dev server. Production exposes no layer controls.
const server=await createServer({server:{hmr:false,host:'127.0.0.1',port:4278},plugins:[{name:'forest-probe',transform(s,id){
 if(id.endsWith('/src/app/game.js'))return s.replace('vegetation=createFlightForest();','vegetation=window.probe=createFlightForest();');
}}]});
await server.listen();
const browser=await chromium.launch({channel:'chrome'});
console.log(browser.version(),label);
try{
 for(const mode of ['explorer','flight']){
  const page=await browser.newPage({viewport:{width:1100,height:700}});
  const errors=[];
  page.on('console',m=>{
   if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed/.test(m.text()))errors.push(m.text().slice(0,160));
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli'+(process.argv.includes('--m42')?'&scenery42=1':'')+'&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&scenery35='+(control?0:1)+(mode==='explorer'?'&sceneryreview=explorer':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:150000});
  await page.evaluate(row=>{
   const t=document.querySelector('#game').flightViewTrack;
   t.pin=t.load;
   t.load=()=>t.pin([row]);t.load();t.startPose=row;
   window.probe.setSettings({adaptive:false});
  },reviewPose({x:0,z:0,agl:300,heading:300,pitch:-24,view:mode==='flight'?'cockpit':'landscape'},{frame:createLocalFrame({lat:62.235,lon:8.245278,elevationM:583}),elevationMsl:()=>583}));
  await page.waitForFunction(()=>window.probe?.stats.submitted>100,null,{timeout:120000});
  await page.waitForTimeout(5000);
  await page.waitForFunction(()=>{
    const c=document.querySelector('#game'),s=c.readTerrainActivity();
    return !s.loadingRings&&!s.blends&&!s.pending&&!window.probe.stats.pending;
  },null,{timeout:150000});
  assert.equal(await page.locator('#game').getAttribute('data-renderer'),'webgpu');
  await page.waitForTimeout(2000);
  const result=await page.evaluate(async()=>{
   const counts=[],timing=[],work=[];
   let last;
   for(let i=0;i<270;i++){
    const now=await new Promise(requestAnimationFrame);
    if(i>=30)timing.push(now-last);
    last=now;
   }
   const quantiles=a=>{a.sort((a,b)=>a-b);return [.5,.95].map(q=>+a[Math.floor(q*a.length)].toFixed(2))};
   for(let i=0;i<90;i++){
    if(i===1||i===6||i===19)window.probe.refresh();
    await new Promise(requestAnimationFrame);
    work.push(window.probe.stats.workMs);
    counts.push(window.probe.stats.submitted);
   }
   return {instances:[counts[0],Math.min(...counts),Math.max(...counts),counts.at(-1)],frameMs:quantiles(timing),refreshMs:quantiles(work),triangles:window.probe.stats.treeTriangles};
  });
  console.log(mode,JSON.stringify(result));
  assert.deepEqual(errors,[]);
  assert.ok(result.instances[1]>=result.instances[0]*.99);
  await page.screenshot({path:dir+'/'+mode+'.png'});
  const moving=await page.evaluate(async()=>{
   const t=document.querySelector('#game').flightViewTrack;
   const rows=Array.from({length:180},(_,i)=>{
    const row=t.startPose.slice();
    for(const k of [0,7])row[k]-=i*1.3;
    for(const k of [2,9])row[k]-=i*.75;
    return row;
   });
   // Explorer normally loads its interactive pose on every frame. Keep
   // that input from restarting the replay while the track is playing.
   t.load=()=>{};
   t.pin(rows);t.play();
   let previous=window.probe.stats.submitted,minRatio=1,frames=0;
   do{
    await new Promise(requestAnimationFrame);
    if(++frames%45===0)window.probe.refresh();
    const current=window.probe.stats.submitted;
    minRatio=Math.min(minRatio,current/previous);previous=current;
   }while(t.playing&&frames<600);
   return {frames,minRatio};
  });
  console.log(mode,'motion',moving);
  writeFileSync(dir+'/'+mode+'.json',JSON.stringify({
   browser:browser.version(),control,mode,...result,moving
  },null,2)+'\n');
  assert.ok(moving.frames>45&&moving.frames<600&&moving.minRatio>.8);
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();await server.close()}
