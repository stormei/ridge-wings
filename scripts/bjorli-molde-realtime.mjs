// Opt-in wall-clock run. The local Vite server injects the air start and
// stick controller into this browser only. No pose replay or time scaling.
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {visibleBase,visualPilot,clearsDiversion} from './m51-cockpit-pilot.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {createLocalFrame} from '../src/simulation/local-frame.js';

const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
const {x,z}=frame.toLocal(62.745594,7.267617);
const start={x,z,course:360+Math.atan2(x,-z)*180/Math.PI,msl:4000,cas:95};
const evening=process.argv.includes('--evening');
const visual=process.argv.includes('--visual');
assert.ok(!(visual&&evening));
if(visual)Object.assign(start,{msl:2280,cas:68,base:1750,leg:0,until:30,turns:[],scans:[],
 route:[[-14000,-21800],[-20200,-22100],[-24800,-27500],[-26000,-32000],[-28500,-37000],[-37500,-38000],[-39200,-47000],[x,z]]});
if(evening)Object.assign(start,{msl:3050,cas:70});
const weather={'condition-date':'2026-06-21','time-of-day':14,'weather-preset':'soaring',
 'wind-direction-setting':138,'wind-speed-setting':18,'trees-setting':'high','lift-guide-setting':'off'};
if(visual)Object.assign(weather,{'wind-direction-setting':140,'wind-speed-setting':8,'cloud-cover':48,
 'atmosphere-model':'strong','cloud-base':1750,'cloud-depth':1250,'high-cloud-cover':0});
const archive=evening&&JSON.parse(readFileSync('tmp/weather-cache/2026-06-04.json'));
if(evening)Object.assign(weather,{'condition-date':'2026-06-04','time-of-day':21.7,
 forecast:archive.run,'cloud-quality':'cinematic'});
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/bjorli-molde-');
console.log('Output',dir,start,weather);

// Negative elevator raises the nose. Bank to follow the ground track,
// leaving the model to determine wind drift, speed, sink and altitude.
function pilot(goal,p,get,stick,trim){
 const limit=(v,max)=>Math.min(max,Math.max(-max,v));
 const bearing=Math.atan2(goal.x-p.x,p.z-goal.z);
 const track=Math.atan2(get('velocities/v-east-fps'),get('velocities/v-north-fps'));
 const bank=limit(1.6*Math.sin(bearing-track),.32);
 stick.aileron=limit((bank-get('attitude/phi-rad')-.27*get('velocities/p-rad_sec'))/.9,.38);
 const theta=get('attitude/theta-rad'),speed=get('velocities/vc-kts');
 const pitch=(trim.alphaDeg+trim.gammaDeg)*Math.PI/180+limit((speed-goal.cas)*.007,.16);
 stick.elevator=limit((.92*(theta-pitch)+.38*get('velocities/q-rad_sec'))/.72,.5);
}

function transform(source,id){
 function insert(marker,replacement){
  assert.equal(source.split(marker).length,2,marker);
  source=source.replace(marker,()=>replacement);
 }
 // Wall-clock boundaries only. Leave normal GPU sampling, render passes
 // and the frame budget in place for the entire flight.
 if(evening&&id.endsWith('/src/rendering/babylon/coast.js')){
  insert('if(coast.uploaded!==coast.revision){','if(coast.uploaded!==coast.revision){const begin=performance.now();');
  insert('coast.uploaded=coast.revision;', 'coast.uploaded=coast.revision;(window.routeUploads??=[]).push([begin,performance.now()]);');
  return source;
 }
 if(id.endsWith('/src/rendering/babylon/renderer.js')){
  insert('    root.updateMatrixWorld();',`
    const timing=this.domElement.routeTiming??={};
    timing.start=performance.now();
    root.updateMatrixWorld();
    timing.transforms=performance.now()-timing.start;`);
  insert('      scene.render(false);',`
      timing.sceneStart=performance.now();
      scene.render(false);
      timing.scene=performance.now()-timing.sceneStart;`);
  return source;
 }
 if(!id.endsWith('/src/app/game.js'))return;
 if(evening){
  // Prime the archived grid before launch. Keep the actual aircraft's
  // position, weather sampling cadence and 120 Hz flight clock throughout.
  insert('requestAnimationFrame(()=>launchFlight(false))',`requestAnimationFrame(async()=>{
   const start=Date.parse('2026-06-04T19:42:00Z');
   const {cells,run}=window.routeForecast;
   const session=createRouteWeather(AIRPORT,{groundMsl:(x,z)=>regionalTerrain.atmosphereMsl(x,z),
    now:()=>start+flightSeconds*1000,fetcher:async url=>({ok:true,json:()=>typeof url==='string'?
     {reports:[],status:'unavailable'}:{run,stale:false,columns:url.searchParams.get('cells').split(';').map(key=>cells[key])}})});
   await session.refresh({x:0,z:0});
   launchFlight(false);
   weatherSnapshot={session,start,loadedAt:weatherTime,step:0};
   soaringWeather.configure({atmosphere:'legacy'});
   applyRouteWeather(session.sample({x:0,z:0},start));
  })`);
  insert('function applyRouteWeather(s){',`function applyRouteWeather(s){
   if(!canvas.routeRun?.arrived)(canvas.routeSky??=[]).push({time:flightSeconds,weather:s});`);
 }
 insert('function resetFlight(startFlight=false,advanced=false){',`
 const goal=${JSON.stringify(start)};
 const steer=${(visual?visualPilot:pilot).toString()};
 let solved;
 function resetFlight(startFlight=false,advanced=false){`);
 insert("set('ic/h-sl-ft',(AIRPORT.elevationM+dropoff.y)*3.28084);",`
  dropoff.y=goal.msl-AIRPORT.elevationM;dropoff.headingDeg=goal.course;
  set('ic/h-sl-ft',goal.msl/.3048);`);
 insert("if(isAS33||selectedAircraft==='arcus'){const solution=solveArcusTrim({set,get,runIc:()=>fdm.runIc(),speedKts:AIRCRAFT.initialSpeedKts});",`
  if(isAS33){
   as33Flap=as33FlapPosition=0;
   set('fcs/flap-cmd-norm',-1);
   const solution=solved=solveArcusTrim({set,get,runIc:()=>fdm.runIc(),speedKts:goal.cas});
   if(!solved.converged)throw Error('Air start trim failed');`);
 insert(' const keyboardElevator=',`
  steer(goal,worldPosition,get,meInput,solved,flightSeconds);
  const keyboardElevator=`);
 // Hold a level roll and known upward gaze while scanning through the canopy.
 if(visual)insert('if(cockpitView)viewTrack?.apply(aircraft,camera,worldPosition);',`
  if(cockpitView&&running&&!goal.aim&&flightSeconds>=goal.until&&worldPosition.y<goal.base-130&&worldPosition.y>goal.base-550){
   camera.rotation.set(.45,-goal.heading,0,'YXZ');
   canvas.scan={x:worldPosition.x,z:worldPosition.z,altitude:worldPosition.y,heading:goal.heading,
    pitch:.45,fov:camera.fov,base:goal.base,time:flightSeconds,windFrom:140*Math.PI/180,windMps:8*.514444};
  }else canvas.scan=null;
  canvas.acceptCue=(pose,choice)=>{
   if(!canvas.scan||flightSeconds-pose.time>2)return;
   const veto=choice&&!(${clearsDiversion.toString()})(pose,choice,goal.route[goal.leg],physicsTerrainMsl,AIRPORT.elevationM);
   goal.scans.push({pose,choice,veto});
   goal.until=flightSeconds+30;
   if(choice&&!veto)goal.aim={x:pose.x+choice.east,z:pose.z+choice.south,time:flightSeconds};
   return {veto,turns:goal.turns};
  };
  if(cockpitView)viewTrack?.apply(aircraft,camera,worldPosition);`);
 insert('function animate(now){',`
 const run=canvas.routeRun={goal,frames:[],track:[],quality:[],minAgl:Infinity,distance:0,hidden:0,
  lx:{samples:0,missing:0,solutions:0,gaps:0}};
 canvas.readRouteMap=()=>{
  const d=as33Visual.navigation,screen=document.createElement('canvas');
  screen.width=d.profile.width;screen.height=d.profile.height;
  d.draw(screen.getContext('2d'));
  return screen.toDataURL();
 };
 let previousX=0,previousZ=0,previousTime,previousRevision,previousWork;
 function measureRoute(now){
  if(!running||!ready||flightSeconds<=0||run.arrived)return;
  if(simulationRate!==1||!cockpitView||canopyInspectionPaused)throw Error('Invalid flight mode');
  const {x,y,z}=worldPosition;
  if(!Number.isFinite(x+y+z))throw Error('Invalid flight state');
  if(!run.start){
   run.start=performance.now()-flightSeconds*1000;
   run.initial=canvas.readTerrainActivity();
   run.trim=solved;
  }
  const revision=morphTerrain.revision;
  if(previousTime!==undefined)run.frames.push([now-previousTime,...previousWork]);
  previousTime=now;
  const t=canvas.routeTiming;
  previousWork=[performance.now()-nativeFlightCpuStart,Number(imageryLods.some(l=>l.loading)),Number(previousRevision!==undefined&&previousRevision!==revision),
   t.start-nativeFlightCpuStart,t.transforms,t.sceneStart-t.start-t.transforms,t.scene];
  previousRevision=revision;
  run.seconds=flightSeconds;
  run.elapsed=(performance.now()-run.start)/1000;
  run.distance+=Math.hypot(x-previousX,z-previousZ);
  previousX=x;previousZ=z;
  run.remaining=Math.hypot(goal.x-x,goal.z-z);
  run.minAgl=Math.min(run.minAgl,y+AIRPORT.elevationM-get('position/terrain-elevation-asl-ft')*.3048);
  if(document.hidden)run.hidden++;
  run.arrived=run.remaining<=500;
  ${evening?`
  const d=canvas.dataset,second=flightSeconds%15;
  const sky=canvas.routeSky,idx=sky.length-1;
  const changed=idx!==run.field;
  if(changed||d.cloudHistory!=='reproject'){
   (run.events??=[]).push([flightSeconds,run.frames.length,idx,d.cloudHistory,Math.asin(environment.sunDirection.y)*180/Math.PI]);
   run.field=idx;
  }
  // Record camera motion at updates for a separate pixel check. Never
  // read the GPU or capture a screenshot during the timed crossing.
  if(second<.85||second>14.25||flightSeconds>=run.track.length||run.arrived){
   (canvas.routePoses??=[]).push([flightSeconds,flightCloudTime,idx,d.cloudHistory,
    ...aircraft.position,...aircraft.quaternion,...camera.position,...camera.quaternion]);
  }
  (run.settings??=new Set()).add([d.cloudResolution,d.cloudMarch,d.renderScale,d.terrainLods,d.atmosphereProfile].join('/'));
  `:''}
  if(flightSeconds>=run.track.length||run.arrived){
   const {renderScale,cloudResolution,frameBudget}=canvas.dataset;
   run.quality.push([flightSeconds,renderScale,cloudResolution,JSON.parse(frameBudget||'{}').gpuMs]);
   const {provider,solution}=as33Visual.navigation.config;
   const ground=provider.height(x,z);
   run.lx.samples++;
   if(!Number.isFinite(ground))run.lx.missing++;
   if(solution){
    run.lx.solutions++;
    if(solution.gap)run.lx.gaps++;
   }
   run.track.push([flightSeconds,x,y+AIRPORT.elevationM,z,get('velocities/vc-kts'),run.remaining,canvas.dataset.terrainLods,
    ground,solution?.status,solution?.gap]);
  }
 }
 function animate(now){`);
 insert(' flightStalls.frame({now,cpu:', ' measureRoute(now);\n flightStalls.frame({now,cpu:');
 return source;
}

function summary(rows){
 if(!rows.length)return {frames:0};
 const sorted=i=>rows.map(r=>r[i]).sort((a,b)=>a-b);
 const intervals=sorted(0),cpu=sorted(1);
 const q=(v,f)=>+v[Math.floor((v.length-1)*f)].toFixed(2);
 return {frames:rows.length,median:q(intervals,.5),p95:q(intervals,.95),p99:q(intervals,.99),
  cpuMedian:q(cpu,.5),preRendererMedian:q(sorted(4),.5),transformsMedian:q(sorted(5),.5),
  prepareMedian:q(sorted(6),.5),sceneMedian:q(sorted(7),.5),
  max:q(intervals,1),cpuP95:q(cpu,.95),over40:intervals.filter(t=>t>40).length,over75:intervals.filter(t=>t>75).length};
}

function minuteSummaries(frames){
 const minutes=[];
 let elapsed=0;
 for(const row of frames){
  (minutes[Math.floor(elapsed/60000)]??=[]).push(row);
  elapsed+=row[0];
 }
 return minutes.map(summary);
}

const server=await createServer({server:{host:'127.0.0.1',port:4293,hmr:false,watch:null},
 logLevel:'error',plugins:[{name:'real-time-route',transform}]});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const viewport={width:1440,height:900};
 const page=await browser.newPage({viewport});
 const errors=[];
 page.on('framenavigated',f=>{if(f===page.mainFrame())console.log('Navigation',f.url());});
 page.on('pageerror',e=>{if(!errors.length)console.error(e.message);errors.push(e.message);});
 page.on('console',m=>{
  if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile|terrain imagery unavailable/i.test(m.text()))
   errors.push(m.text().slice(-240));
 });
 await page.addInitScript(w=>localStorage.setItem('flightline-weather-v10',JSON.stringify(w)),weather);
 if(evening)await page.addInitScript(data=>window.routeForecast=data,archive);
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#game')?.routeRun?.seconds>=1,null,{timeout:180000});
 const began=Date.now();
 let next=0,last=0,reported=0;
 for(;;){
  const status=await page.evaluate(()=>{
   const c=document.querySelector('#game'),r=c.routeRun;
   return {seconds:r.seconds,elapsed:r.elapsed,arrived:r.arrived,remaining:r.remaining,minAgl:r.minAgl,
    latest:r.events?.at(-1),resets:r.events?.filter(e=>e[3]==='reset').length,uploads:window.routeUploads?.length,
    row:r.track.at(-1),lx:r.lx,frames:r.frames.length,loaded:c.readTerrainActivity().loaded,renderer:c.dataset.renderer};
  });
  assert.equal(status.renderer,'webgpu');
  if(visual&&!status.arrived){
   const pose=await page.evaluate(()=>document.querySelector('#game').scan);
   if(pose){
    const png=await page.screenshot({path:dir+'/sky-'+Math.round(pose.time)+'.png'});
    const choice=visibleBase(decodeRgbPng(png),pose);
    const decision=await page.evaluate(([p,c])=>document.querySelector('#game').acceptCue(p,c),[pose,choice]);
    if(decision)writeFileSync(dir+'/turns.json',JSON.stringify(decision.turns));
    console.log('scan',pose.time,pose.altitude,decision?.veto?'terrain veto':'',choice??'no cue');
   }
  }
  if(status.seconds>=next||status.arrived){
   const windowRows=JSON.parse(await page.evaluate(([from,to])=>
    JSON.stringify(document.querySelector('#game').routeRun.frames.slice(from,to)),[reported,status.frames]));
   reported=status.frames;
   console.log(new Date().toISOString(),JSON.stringify({...status,window:summary(windowRows)}));
   next+=60;
  }
  if(status.arrived)break;
  assert.ok(status.seconds>last&&status.seconds<(visual?3600:2700)&&status.minAgl>0,'Flight stopped or outside course limits');
  assert.ok(Date.now()-began<(visual?3700000:2800000),'Wall time exceeded');
  assert.equal(errors.length,0,errors[0]);
  last=status.seconds;
  await page.waitForTimeout(5000);
 }
 const wallSeconds=(Date.now()-began)/1000;
 const result=await page.evaluate(()=>{
  const c=document.querySelector('#game');
  return {...c.routeRun,settings:c.routeRun.settings&&[...c.routeRun.settings],uploads:window.routeUploads,
   activity:c.readTerrainActivity(),stream:JSON.parse(c.dataset.terrainStream),renderer:c.dataset.renderer};
 });
 const {frames,track,quality,...metadata}=result;
 const report={...metadata,wallSeconds,viewport,weather,errors,browser:browser.version(),end:track.at(-1),minutes:minuteSummaries(frames),
  all:summary(frames),loading:summary(frames.filter(r=>r[2])),publication:summary(frames.filter(r=>r[3]))};
 writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
 writeFileSync(dir+'/track.json',JSON.stringify(track));
 writeFileSync(dir+'/quality.json',JSON.stringify(quality));
 writeFileSync(dir+'/frames.json',JSON.stringify(frames));
 if(evening){
  for(const [file,key] of [['poses','routePoses'],['sky','routeSky']]){
   writeFileSync(dir+'/'+file+'.json',await page.evaluate(k=>JSON.stringify(document.querySelector('#game')[k]),key));
  }
 }
 const map=await page.evaluate(()=>document.querySelector('#game').readRouteMap());
 writeFileSync(dir+'/lx9070.png',Buffer.from(map.split(',')[1],'base64'));
 await page.screenshot({path:dir+'/molde.png'});
 console.log(JSON.stringify(evening?{all:report.all,settings:report.settings,errors}:report));
 assert.ok(Math.abs(result.elapsed/result.seconds-1)<.01&&Math.abs(wallSeconds/result.seconds-1)<.01);
 assert.ok(result.arrived&&result.distance>74000&&result.minAgl>0&&result.hidden===0);
 assert.ok(report.publication.frames>0&&result.activity.loaded>result.initial.loaded);
 assert.equal(result.activity.failed,0);
 assert.equal(report.lx.missing,0);
 assert.equal(report.lx.gaps,0);
 assert.ok(report.lx.solutions>=report.lx.samples*.99);
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
