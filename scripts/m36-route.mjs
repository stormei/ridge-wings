// Run after m31-cross-country.mjs --circle --msl=2300 --m36.
// For M40 use --circle --msl=2300 --m40 on the producer, then
// --m40=control or --m40=final here. Add --window=1829 for a normal-speed probe.
// For M39 low-sun checks use --evening on the producer. See docs/m39-clouds.md.
// For M38 use --m38 instead of --m36 on the producer, then pass
// --m38=before or --m38=after here for separate graphics reports.
// Replay each one-second position in a cockpit inspection frame and feed
// the corresponding archived weather field to the real browser renderer.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';

// M39 uses a separate flight and matched early/final M39 renderers.
// M54 reuses the M42 track, with full cliffs in both vegetation profiles.
// --m54=control and --m54=final always write to a separate review folder.
// M55 keeps M54 enabled on both passes.
// --m61=control and --m61=final replay M60 and M61 on the same track.
// Both M62 passes run the same Vanilla shaders. Only the map changes.
// --m63=control keeps M62, --m63=final adds the shared condensate volume.
const m63=process.argv.some(s=>s.startsWith('--m63='));
const m62=m63||process.argv.some(s=>s.startsWith('--m62='));
const m61=m62||process.argv.some(s=>s.startsWith('--m61='));
const m60=m61||process.argv.some(s=>s.startsWith('--m60='));
const m59=m60||process.argv.some(s=>s.startsWith('--m59='));
const m58=m59||process.argv.some(s=>s.startsWith('--m58='));
const m56=m58||process.argv.some(s=>s.startsWith('--m56='));
const m55=m56||process.argv.some(s=>s.startsWith('--m55='));
const m54=m55||process.argv.some(s=>s.startsWith('--m54='));
const m42=m54||process.argv.some(s=>s.startsWith('--m42='));
const m41=m42||process.argv.some(s=>s.startsWith('--m41='));
const timingOnly=m41&&process.argv.includes('--timing');
const m40=m41||process.argv.some(s=>s.startsWith('--m40='));
const m39=m40||process.argv.some(s=>s.startsWith('--m39='));
const label=process.argv.find(s=>s.startsWith(m63?'--m63=':m62?'--m62=':m61?'--m61=':m60?'--m60=':m59?'--m59=':m58?'--m58=':m56?'--m56=':m55?'--m55=':m54?'--m54=':m42?'--m42=':m41?'--m41=':m40?'--m40=':m39?'--m39=':'--m38='))?.slice(6);
if(label!==undefined)assert.match(label,/^[a-z0-9-]+$/);
if(m40)assert(['control','final'].includes(label));
const evening=m39&&label.startsWith('evening');
const recorded=process.argv.find(s=>s.startsWith('--recorded='))?.slice('--recorded='.length);
if(recorded!==undefined||label==='evening-realtime'){
 assert.equal(label,'evening-realtime');
 assert.match(recorded,/^tmp\/bjorli-molde-[a-zA-Z0-9]+$/);
}
const profile=label==='evening-profile',coast=evening&&label.endsWith('-coast');
const probe=process.argv.find(s=>s.startsWith('--window='))?.slice(9);
if(probe!==undefined)assert(m40&&/^\d+$/.test(probe));
const windows=probe!==undefined||evening&&label.includes('windows');
const broken=evening&&label.includes('broken');
const control=evening&&label.endsWith('-control');
// Compare the original spike sites even when the new route has no hitches.
const fixedSites=broken&&label.includes('-fixed-')?[326,741,1044,1250,1358,1553,1676]:null;
const source=m40?(m42?'tmp/m42/finish/':m41?'tmp/m41/finish/':'tmp/m40/finish/')+'route-06-11-2300/':recorded?recorded+'/':evening?'tmp/m39/low-sun/route/':m39?'tmp/m39/route-06-11-2300/':label?'tmp/m38/route-06-11-2300/':'tmp/m36/route-06-11-2300/';
const m37=!!label||process.argv.includes('--m37');
const closeReview=m55&&process.argv.includes('--close-flora');
const m54Dir=(m63?'tmp/m63/':m62?'tmp/m62/':m61?'tmp/m61/':m60?'tmp/m60/':m59?'tmp/m59/':m58?'tmp/m58/finish/':m56?'tmp/m56/':closeReview?'tmp/m55/finish/':m55?'tmp/m55/':'tmp/m54/')+(probe?'window-'+probe:timingOnly?'timing':'flight')+'-'+label+'/';
const dir=m54?m54Dir:m40?(m42?'tmp/m42/finish/':m41?'tmp/m41/finish/':'tmp/m40/finish/')+(probe?'window-'+probe+'-':timingOnly?'timing-':'flight-')+label+'/':recorded?source+'visual/':evening?'tmp/m39/low-sun/'+label+'/':m39?'tmp/m39/flight-'+label+'/':label?'tmp/m38/flight-'+label+'/':m37?'tmp/m37/route-06-11-2300/':source;
mkdirSync(dir,{recursive:true});
const read=name=>JSON.parse(readFileSync(source+name+'.json'));
const track=read(recorded?'poses':'track'),sky=read('sky');
const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
let distance=recorded?read('report').distance:0;
const rows=track.map(([x,y,z,heading],i)=>{
 if(recorded)return track[i].slice(4);
 if(i)distance+=Math.hypot(x-track[i-1][0],z-track[i-1][2]);
 return reviewPose({x,z,agl:y,heading:heading*180/Math.PI,pitch:evening?3:-7,view:'cockpit'},
  {frame,elevationMsl:()=>583});
});
assert.ok(distance>75000);
if(probe!==undefined)assert(+probe>=10&&+probe+10<rows.length);
if(recorded){
 const report=read('report');
 assert.ok(report.arrived&&report.hidden===0&&report.renderer==='webgpu');
 // An older recorder continued sampling while the finished run was saved.
 sky.splice(track.at(-1)[2]+1);
 assert.ok(sky.length>1&&report.seconds-sky.at(-1).time<15.2);
 assert.ok(sky.every(({time},i)=>Math.abs(time-i*15)<.2));
}else assert.ok(sky.length>100);
console.log('Route',distance,'m',rows.length,'poses',sky.length,'weather fields');
const server=await createServer({logLevel:'error',server:{hmr:false,watch:null,host:'127.0.0.1',port:4281},
 plugins:[{name:'m36-flight-replay',transform(s,id){
  // Record worker deliveries and atlas packing separately from normal timing.
  if(coast&&id.endsWith('/src/scenery/water/coast-mask-reader.js')){
   const marker='if(result||disposed)return result;';
   assert.ok(s.includes(marker));
   return s.replace(marker,`
    if(result)(window.coastJobs??=[]).push({url,width:result.width,height:result.height,at:performance.now()});
    ${marker}`).replace('return fallback(url);','throw Error("Unexpected main-thread coast decode "+url);');
  }
  if(coast&&id.endsWith('/src/rendering/babylon/coast.js')){
   const begin='if(coast.uploaded!==coast.revision){',end='coast.uploaded=coast.revision;';
   assert.ok(s.includes(begin)&&s.includes(end));
   return s.replace(begin,begin+'const start=performance.now();')
    .replace(end,end+'(window.coastUploads??=[]).push({start,end:performance.now()});');
  }
  if(m62&&id.endsWith('/src/rendering/babylon/sky.js'))
   return s.replace('weatherMap.update(thermalMap.data);','{weatherMap.update(thermalMap.data);window.mapUploads=(window.mapUploads||0)+1;}')
    .replace('moistTexture.update(moistGrid.bytes);','{moistTexture.update(moistGrid.bytes);window.moistUploads=(window.moistUploads||0)+1;}');
  if(m59&&id.endsWith('/src/rendering/babylon/sky.js'))
   return s.replace('waterTexture.update(waterGrid.bytes);','{waterTexture.update(waterGrid.bytes);window.guideUpdates=(window.guideUpdates||0)+1;}')
    .replace('guidance.update(activity);','{guidance.update(activity);window.guideUpdates=(window.guideUpdates||0)+1;}')
    .replace("clouds.material.setFloat('parcelWeight',parcelWeight);",
     "window.plumeProfile=selected;if(state.thermalWeather&&parcelWeight>0)window.coupled=(window.coupled||0)+1;clouds.material.setFloat('parcelWeight',parcelWeight);");
  if(m58&&id.endsWith('/src/rendering/babylon/sky.js'))
   return s.replace('banks.update(bytes);','banks.update(bytes);window.bankUploads=(window.bankUploads||0)+1;');
  if(!id.endsWith('/src/app/game.js'))return;
  // Refresh the thermal guide while cockpit replay holds JSBSim paused.
  if(m58)s=s.replace('if(exploring&&ready&&regionalTerrain)explorerAir','if(ready&&regionalTerrain)explorerAir');
  // No test controls are added to production. Advance the wind clock by
  // replay time, including when rendering runs below display refresh.
  return s.replace('let flightCloudTime=0;',`let flightCloudTime=0;
   let replayStart;
   canvas.m36Step=(second,s)=>{
    replayStart??=${evening||m40?'0':'flightCloudTime'};
    flightCloudTime=replayStart+second;
    if(s){ weatherSnapshot??={loadedAt:weatherTime,step:0};applyRouteWeather(s);
     ${broken?`// Fixed broken-cloud lighting stress case on the same flight track.
     environment.setWeatherFronts(null);
     environment.setCloudLayer(2680,1450,true);
     environment.setCloudCover(.42);
     environment.setHighCloudLayer(0,6500,0);`:''}
    }
    ${evening?'canvas.sunHeight=Math.asin(environment.sunDirection.y)*180/Math.PI;':''}
   };`).replace('flightCloudTime+=wallDt;', 'if(replayStart===undefined)flightCloudTime+=wallDt;');
 }}]});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
 page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile/i.test(m.text()))errors.push(m.text().slice(-500));});
 const testMode=m63?(label==='control'?'thermal-map':'moisture'):(label==='control'?'takram':'thermal-map');
 const vegetationProfile=m62?'&cloudMode='+testMode:m61?'&cloudMode='+(label==='control'?'plumes':'convection'):m60?'&cloudMode='+(label==='control'?'soaring':'plumes'):m59?'&cloudMode=soaring&scenery59='+(label==='control'?0:1):m58?'&cloudMode=soaring&scenery58='+(label==='control'?0:1):m54?(m56?'&scenery55=1&floraDetail=1&scenery56=':closeReview?'&scenery54=1&scenery55=1&floraDetail=':m55?'&scenery54=1&scenery55=':'&scenery54=')+(label==='control'?0:1):'';
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli'+vegetationProfile+'&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&scenery37='+(m37?1:0)+(m39?'':'&scenery39=0')+'&scenery42='+(m54||m42&&label==='final'?1:0)+(m42?'':m40?(label==='control'?(m41?'&rockGeometry=0':'&cloudCrowns=0'):''):'&scenery40=0')+(control?'&cloudBands=0':'')+(profile?'&perf=1':'')+(label?.split('-')[0]==='before'?(m39?'&cloudEdges=0':'&scenery38=0'):''),{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:150000});
 await page.evaluate(({rows,sky})=>{
  const c=document.querySelector('#game');
  window.route={rows,sky};
  c.flightViewTrack.load([rows[0]]);
  c.m36Step(0,sky[0].weather);
 },{rows,sky});
 await page.waitForTimeout(7000);
 await page.screenshot({path:dir+'bjorli.png'});
 if(recorded){
  const {inspectFlightSky}=await import('./m39-realtime-sky.mjs');
  await inspectFlightSky(page,dir,track,sky);
  assert.deepEqual(errors,[]);
 }else if(windows){
  const {sunWindow}=await import('./m39-sun-windows.mjs');
  const baseline=broken?'evening-broken':'evening';
  const spikes=probe?[Number(probe)]:fixedSites??JSON.parse(readFileSync('tmp/m39/low-sun/'+baseline+'/frames.json'))
   .filter(r=>r[1]>40&&r[0]>4&&r[0]+4<rows.length).map(r=>r[0]);
  const results=[];
  for(const centre of spikes){
   await page.evaluate(sunWindow,{centre,measure:false});
   await page.waitForTimeout(5000);
   const result=await page.evaluate(sunWindow,{centre,measure:true});
   console.log(centre,result.timing);
   results.push(result);
   writeFileSync(dir+'windows.json',JSON.stringify(results));
  }
  assert.deepEqual(errors,[]);
 }else await runRoute(page,errors,browser);
}finally{await browser?.close();await server.close();}

async function runRoute(page,errors,browser){
 const stats=await page.evaluate(async ({evening,m40})=>{
  const c=document.querySelector('#game'),d=c.dataset,{rows,sky}=window.route;
  const intervals=[],timeline=[];
  let last,updates=0,lowest=7,firstRock=null,rockFrames=0,peakRocks=0;
  for(let i=0;i<rows.length;i++){
   const sample=sky[updates];
   const weather=sample&&i>=sample.time?sky[updates++].weather:null;
   c.m36Step(i,weather);
   c.flightViewTrack.load([rows[i]]);
   const now=await new Promise(requestAnimationFrame);
   if(last){
    intervals.push(now-last);
    if(evening)timeline.push([i,now-last,c.sunHeight,d.cloudResolution,d.cloudMarch,d.renderScale,now,d.cloudHistory]);
    if(m40&&now-last>25)timeline.push({pose:i,ms:now-last,weather:!!weather});
   }
   if(c.rockStats?.count){
    firstRock??=i;rockFrames++;peakRocks=Math.max(peakRocks,c.rockStats.count);
   }
   last=now;
   lowest=Math.min(lowest,d.terrainLods.split(',').length);
  }
  intervals.sort((a,b)=>a-b);
  return {...(evening?{timeline}:m40?{slowFrames:timeline}:{}),frames:rows.length,updates,lowest,firstRock,rockFrames,peakRocks,renderer:d.renderer,median:intervals[Math.floor(intervals.length*.5)],
   p95:intervals[Math.floor(intervals.length*.95)],p99:intervals[Math.floor(intervals.length*.99)],peakMs:intervals.at(-1),over25:intervals.filter(ms=>ms>25).length,
   over40:intervals.filter(ms=>ms>40).length,profile:d.atmosphereProfile,resolution:d.cloudResolution,quality:d.cloudQuality??document.querySelector('#cloud-quality').value,lastWeather:JSON.parse(d.liveWeather)};
 },{evening,m40});
 if(evening){
  const timeline=stats.timeline;
  delete stats.timeline;
  writeFileSync(dir+'frames.json',JSON.stringify(timeline));
  stats.peakMs=timeline.reduce((max,row)=>Math.max(max,row[1]),0);
  stats.sunDeg=[timeline[0][2],timeline.at(-1)[2]];
  stats.settings=[...new Set(timeline.map(r=>r.slice(3,6).join('/')))];
  assert.ok(timeline.every(r=>r[2]>0&&r[2]<7));
 }
 if(m42){
  const rock=await page.evaluate(()=>{
   const d=document.querySelector('#game').dataset;
   return {wall:Number(d.wallResolution),cliffVertices:JSON.parse(d.terrainGrid).cliffVertices??0};
  });
  Object.assign(stats,rock);
  assert.equal(stats.wall,!m54&&label==='control'?1024:2048);
  if(m54||label==='final')assert.ok(stats.cliffVertices>0);
 }
 console.log(stats);
 await page.waitForFunction(()=>{
  const s=document.querySelector('#game').readTerrainActivity();
  return !s.loadingRings&&!s.pending&&!s.blends;
 },null,{timeout:120000});
 await page.screenshot({path:dir+'molde.png'});
 const activity=await page.evaluate(()=>document.querySelector('#game').readTerrainActivity());
 if(m62){
  stats.cloudMode=await page.locator('#cloud-comparison').inputValue();
  stats.shader=await page.getAttribute('#game','data-cloud-profile');
  stats.mapUploads=await page.evaluate(()=>window.mapUploads||0);
  const moist=m63&&label==='final';
  assert.equal(stats.cloudMode,moist?'moisture':m63||label==='final'?'thermal-map':'takram');
  assert.equal(stats.shader,moist?'moisture':'vanilla');
  assert.equal(stats.mapUploads>0,m63||label!=='control');
  if(m63){
   stats.moistUploads=await page.evaluate(()=>window.moistUploads||0);
   assert.equal(stats.moistUploads>0,moist);
  }
 }else if(m59){
  stats.guideUpdates=await page.evaluate(()=>window.guideUpdates||0);
  stats.coupled=await page.evaluate(()=>window.coupled||0);
  assert.ok(stats.guideUpdates>0);
  assert.equal(stats.coupled>0,m60||label==='final');
  if(m60){
   stats.cloudMode=await page.evaluate(()=>window.plumeProfile);
   assert.equal(stats.cloudMode,m61?(label==='control'?'plumes':'convection'):label==='control'?'thermal':'plumes');
  }
 }else if(m58){
  stats.bankUploads=await page.evaluate(()=>window.bankUploads||0);
  assert.equal(stats.bankUploads>0,label==='final');
 }
 writeFileSync(dir+'graphics.json',JSON.stringify({distance,stats,activity,errors,browser:browser.version()},null,2));
 assert.equal(stats.renderer,'webgpu');
 assert.equal(stats.updates,sky.length);
 if(label)assert.equal(stats.lowest,7);
 assert.equal(stats.lastWeather.timestamp,sky.at(-1).weather.timestamp);
 assert.equal(activity.failed,0);
 assert.deepEqual(errors,[]);
 if(coast){
  const {jobs,uploads}=await page.evaluate(()=>({jobs:window.coastJobs,uploads:window.coastUploads}));
  assert.ok(jobs?.some(j=>j.width===2050)&&uploads?.length);
  writeFileSync(dir+'uploads.json',JSON.stringify(uploads,null,2));
  writeFileSync(dir+'coast.json',JSON.stringify(jobs,null,2));
  // Compare identical short movements with an actual weather update
  // versus keeping the previous field for the last second.
  const {sunWindow,compareCoastMasks}=await import('./m39-sun-windows.mjs');
  const sites=fixedSites??JSON.parse(readFileSync('tmp/m39/low-sun/'+(broken?'evening-broken-windows':'evening-windows')+'/windows.json')).map(s=>s.centre);
  const checks=[];
  for(const centre of sites){
   await page.evaluate(sunWindow,{centre,measure:false});
   await page.waitForTimeout(1800);
   const current=await page.evaluate(sunWindow,{centre,measure:'visual'});
   const held=await page.evaluate(sunWindow,{centre,measure:'visual',hold:true});
   checks.push({current,held});
   console.log('Update',current.boundary,current.deltas[59],held.deltas[59]);
   writeFileSync(dir+'updates.json',JSON.stringify(checks));
  }
  const parity=await page.evaluate(compareCoastMasks,[...new Set(jobs.map(job=>job.url))]);
  console.log('Coast mask comparison',parity);
  writeFileSync(dir+'parity.json',JSON.stringify(parity));
  assert.equal(parity.differences,0);
  assert.deepEqual(errors,[]);
 }else if(profile){
  const stalls=await page.evaluate(()=>JSON.parse(document.querySelector('#game').dataset.flightStalls||'[]'));
  writeFileSync(dir+'stalls.json',JSON.stringify(stalls,null,2));
 }else if(evening||m40&&!timingOnly){
  // Independent, settled visual measurements at five points. A frozen
  // cloud clock removes advection from the temporal noise measurement.
  const stops=[0,450,900,1350,rows.length-1];
  for(const i of stops){
   await page.evaluate(i=>{
    const c=document.querySelector('#game'),{rows,sky}=window.route;
    c.m36Step(i,sky.findLast(s=>s.time<=i).weather);
    c.flightViewTrack.load([rows[i]]);
   },i);
   await page.waitForTimeout(5000);
   await page.screenshot({path:dir+i+'.png'});
   if(m40)continue;
   for(let n=0;n<8;n++){
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    await page.screenshot({path:dir+i+'-rim-'+n+'.png',clip:{x:0,y:0,width:1440,height:304}});
   }
   console.log('Captured',i);
  }
  assert.deepEqual(errors,[]);
  if(m40)return;
  const {routeSkyMetrics}=await import('./m39-edge-metrics.mjs');
  writeFileSync(dir+'sky-stats.json',JSON.stringify(routeSkyMetrics(dir,stops),null,2));
 }
}
