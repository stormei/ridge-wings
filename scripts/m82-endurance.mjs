// Isolated production build. No benchmark hooks ship with the game.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,appendFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {build,preview} from 'vite';
import {chromium} from 'playwright';
import {powerSample} from './m10-power.mjs';
import {createRoutePilot} from './m82-pilot.mjs';

function instrument(code){
 const replace=(marker,sub)=>{
  assert.equal(code.split(marker).length,2,marker);
  code=code.replace(marker,()=>sub);
 };
 // Start a free flight directly over Molde. Only the initial condition
 // and control commands are supplied. Never write a pose during the leg.
 replace('const preview=replica?.live?contestStart:',`
  const preview=startFlight&&route ? route.initial : replica?.live?contestStart:`);
 replace(' updateWeather();aerotow?.step',`
  if(route){
   const c=route.pilot(worldPosition,get,ELEVATOR_NEUTRAL,fixedDt);
   for(const key of ['aileron','elevator','rudder'])set('fcs/'+key+'-cmd-norm',c[key]);
   set('fcs/speedbrake-cmd-norm',c.airbrake);
   route.ticks++;
   if(get('gear/wow')>.5)route.contact=true;
   if(Number.isFinite(groundMsl))route.clearance=Math.min(route.clearance,worldPosition.y+AIRPORT.elevationM-groundMsl);
  }
  updateWeather();aerotow?.step`);
 replace('function animate(now){',`
 let route;
 window.startRoute=rate=>{
  if(route||!ready)throw Error('Route not ready or already running');
  const site=scenerySites.bjorli;
  const x=(site.lon-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180);
  const z=(AIRPORT.lat-site.lat)*111320;
  route={x,z,pilot:(${createRoutePilot.toString()})({x,z}),ticks:0,frames:0,hidden:false,contact:false,
   clearance:Infinity,closest:Infinity,maxStep:0,previousX:0,previousZ:0,gaps:[],
   initial:{x:0,z:0,y:3900-AIRPORT.elevationM,groundMslM:AIRPORT.elevationM,headingDeg:Math.atan2(x,-z)*180/Math.PI}};
  for(const id of ['wind-speed-setting','turbulence-setting','ridge-setting']){
   const control=document.getElementById(id);
   control.value='0';control.dispatchEvent(new Event('input',{bubbles:true}));
  }
  launchFlight(false);
  rateInput.value=String(rate);rateInput.dispatchEvent(new Event('change'));
  if(simulationRate!==rate)throw Error('Unknown simulator speed');
  route.at=performance.now();
  return {distance:Math.hypot(x,z),initial:route.initial,rate,dt:fixedDt,trim:canvas.dataset.launchTrim};
 };
 window.readRoute=()=>{
  const r=route,d=canvas.dataset,{x,y,z}=worldPosition;
  const parse=key=>JSON.parse(d[key]||'null');
  const gaps=r.gaps.splice(0);
  return {wall:(performance.now()-r.at)/1000,sim:flightSeconds,ticks:r.ticks,frames:r.frames,
   x,z,msl:y+AIRPORT.elevationM,ias:get('velocities/vc-kts'),brake:get('fcs/speedbrake-pos-norm'),
   distance:Math.hypot(r.x-x,r.z-z),closest:r.closest,clearance:r.clearance,maxStep:r.maxStep,
   hidden:r.hidden,contact:r.contact,running,gaps,renderer:d.renderer,lods:d.terrainLods,
   coverage:imageryLods.filter(l=>l.mesh?.visible&&l.bounds&&x>=l.bounds.minX&&x<=l.bounds.maxX&&z>=l.bounds.minZ&&z<=l.bounds.maxZ).map(l=>l.zoom),
   cover:{...terrainCover.stats},availability:moldeAvailability?.stats,
   fallback:imageryLods.reduce((n,l)=>n+(l.fallbackTiles||0),0),
   phase:parse('sceneryRegions')?.bjorli,field:parse('arrivalAirfield'),lighting:parse('flightLighting'),
   coast:parse('coast'),water:parse('hydro'),mirror:parse('lakeMirror'),pipelinesFailed:Number(d.pipelinesFailed||0)};
 };
 function animate(now){
  if(route){
   const r=route,{x,z}=worldPosition;
   r.frames++;r.hidden||=document.hidden;
   if(r.last)r.gaps.push(now-r.last);
   r.last=now;
   r.closest=Math.min(r.closest,Math.hypot(r.x-x,r.z-z));
   r.maxStep=Math.max(r.maxStep,Math.hypot(x-r.previousX,z-r.previousZ));
   r.previousX=x;r.previousZ=z;
  }`);
 return code;
}

mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m82-route-'),outDir=dir+'/build';
console.log(dir);
let injected=false;
await build({logLevel:'error',build:{outDir},plugins:[{name:'m82-route',enforce:'pre',
 transform(code,id){
  if(!id.endsWith('/src/app/game.js'))return;
  injected=true;
  return {code:instrument(code),map:null};
 }}]});
assert.ok(injected);
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4290,strictPort:true}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[],failures={},samples=[];
const viewport={width:1440,height:900};
const meta={browser:browser.version(),power:powerSample(),errors,failures,viewport};
const save=()=>writeFileSync(dir+'/route.json',JSON.stringify({...meta,samples}));
try{
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 const cdp=await page.context().newCDPSession(page),host=await browser.newBrowserCDPSession();
 meta.gpu=(await host.send('SystemInfo.getInfo')).gpu.devices[0].deviceString;
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
 page.on('console',m=>{
  if(/WebGPU uncaptured error|SHADER ERROR|BJS .*Error|Flight startup failed/i.test(m.text())){
   const message=m.text().slice(0,350);console.error(message);errors.push(message);
  }
 });
 page.on('requestfailed',r=>{
  const url=new URL(r.url());
  const key=url.host+(url.pathname.match(/\/tile(?:map)?\/\d+\//)?.[0]??"")+' '+r.failure().errorText;
  failures[key]=(failures[key]||0)+1;
 });
 await page.goto(server.resolvedUrls.local[0]+'?location=molde&aircraft=as33me&cloudMode=m66',{waitUntil:'domcontentloaded'});
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:180000});
 meta.start=await page.evaluate(rate=>window.startRoute(rate),Number(process.env.M82_RATE||4));
 console.log(meta.start,meta.power);
 const captures=[74000,50000,25000,10000,4500,1000,250];
 let stagnant=0;
 for(;;){
  await page.waitForTimeout(1000);
  const s=await page.evaluate(()=>window.readRoute());
  if(samples.length%10===0){
   const heap=await cdp.send('Runtime.getHeapUsage');
   s.heap=heap.usedSize/1048576;s.backing=heap.backingStorageSize/1048576;
   for(const {id,type} of (await host.send('SystemInfo.getProcessInfo')).processInfo){
    if(!['renderer','GPU'].includes(type))continue;
    const rss=Number(execFileSync('ps',['-p',String(id),'-o','rss='],{encoding:'utf8'}))/1024;
    s[type+'RSS']=(s[type+'RSS']||0)+rss;
   }
   console.log(Math.round(s.sim),'sim s',Math.round(s.distance),'m left',Math.round(s.msl),'MSL',Math.round(s.ias),'kt',s.phase,s.water?.resident,'tiles',Math.round(s.heap),'MiB');
  }
  stagnant=s.sim===samples.at(-1)?.sim?stagnant+1:0;
  samples.push(s);
  appendFileSync(dir+'/samples.jsonl',JSON.stringify(s)+'\n');
  if(s.distance<=captures[0])await page.screenshot({path:dir+'/'+captures.shift()+'.png'});
  assert.deepEqual(errors.slice(0,3),[]);
  assert.equal(s.renderer,'webgpu');
  assert.ok(!s.hidden&&!s.contact&&s.running&&s.clearance>0&&stagnant<12&&s.wall<3700&&s.sim<3400&&s.ias>30&&s.ias<140,JSON.stringify(s).slice(0,460));
  if(s.closest<100&&s.distance>350)break;
 }
 const end=samples.at(-1);
 assert.equal(end.pipelinesFailed,0);
 assert.ok(end.maxStep<60&&Math.abs(end.ticks/120-end.sim)<.01);
 assert.ok(samples.some(s=>s.phase==='detail'&&s.field?.grounded&&s.field.loaded===3&&!s.field.errors.length&&s.lighting?.fieldGain===1));
 assert.ok(samples.some(s=>s.coast?.detail?.length>0));
 assert.ok(samples.some(s=>s.distance<5000&&s.water?.resident>0&&s.water.channels>0));
 meta.passed=true;
 console.log('PASS',end.sim,end.wall,end.closest,end.clearance,end.maxStep);
}finally{
 meta.endPower=powerSample();save();await browser.close();await server.close();
}
