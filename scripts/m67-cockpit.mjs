// WebGPU systems check. Sensors are sampled after integration for assertions
// only. The separate cross-country pilot has no access to these probes.
import {chromium} from 'playwright';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync} from 'node:fs';

mkdirSync('tmp',{recursive:true});
// Use the existing M30 approach controller on a short straight final. Only
// command controls after the air start. Observe WOW independently of summary.
function landingSource(source){
 return source.replace('const terrainFt=(dropoff.groundMslM',`
  const course=BJORLI_RUNWAY.headingDeg*Math.PI/180;
  Object.assign(dropoff,{x:BJORLI_RUNWAY.centerX+1300*Math.sin(course),
   z:BJORLI_RUNWAY.centerZ-1300*Math.cos(course),headingDeg:180+BJORLI_RUNWAY.headingDeg,y:90});
  dropoff.groundMslM=physicsTerrainMsl(dropoff.x,dropoff.z);
  const terrainFt=(dropoff.groundMslM`)
 .replace('speedKts:AIRCRAFT.initialSpeedKts});ELEVATOR_NEUTRAL','speedKts:49});ELEVATOR_NEUTRAL')
 .replace(' updateWeather();aerotow?.step',`
  const course=BJORLI_RUNWAY.headingDeg*Math.PI/180;
  const dx=worldPosition.x-BJORLI_RUNWAY.centerX,dz=worldPosition.z-BJORLI_RUNWAY.centerZ;
  const along=dx*Math.sin(course)-dz*Math.cos(course),cross=-dx*Math.cos(course)-dz*Math.sin(course);
  const roll=get('attitude/phi-rad'),psi=get('attitude/psi-rad');
  const target=course+Math.PI+Math.atan2(-cross,clamp(along*.18,85,600));
  const drift=stationWindCorrection(target);
  function stationWindCorrection(track){
   const crossWind=(weatherFiltered?.east||0)*Math.cos(track)-(weatherFiltered?.north||0)*Math.sin(track);
   return Math.asin(clamp(crossWind/Math.max(get('velocities/vt-fps')*.3048,15),-.6,.6));
  }
  const error=target-drift-psi,limit=worldPosition.y<12?.08:.53;
  const touch=canvas.contact,vs=get('velocities/h-dot-fps')*.3048;
  const flare=clamp((8-worldPosition.y)/5,0,1);
  const desired=touch?0:clamp(1.55*Math.atan2(Math.sin(error),Math.cos(error)),-limit,limit);
  const pitch=.092+(get('velocities/vc-kts')-49)*.012+.018*Math.abs(roll)+flare*clamp(.095-.12*(vs+.6),0,.38);
  set('fcs/aileron-cmd-norm',clamp(desired-roll-.28*get('velocities/p-rad_sec'),-.55,.55));
  set('fcs/elevator-cmd-norm',clamp(ELEVATOR_NEUTRAL+1.25*(get('attitude/theta-rad')-pitch)+.48*get('velocities/q-rad_sec'),-.8,.8));
  gearCommand=1;set('gear/gear-cmd-norm',1);
  throttle=touch?1:clamp(.27+(worldPosition.y-.09*(along-315)-1)*.024+vs*.035,0,1)*(1-.8*flare);
  set('fcs/speedbrake-cmd-norm',throttle);
  set('fcs/left-brake-cmd-norm',touch?.65:0);
  updateWeather();aerotow?.step`)
 .replace('const onGround=get(\'gear/wow\')>.5;',`
  const onGround=get('gear/wow')>.5;
  if(onGround){
   canvas.contact??={along,cross,vs,time:flightSeconds};
   canvas.maxCross=Math.max(canvas.maxCross||0,Math.abs(cross));
   canvas.groundSpeed=Math.abs(get('velocities/vg-fps'))*.3048;
  }`);
}

const mode=process.argv[2]??'all';
const dir=mkdtempSync('tmp/m67-cockpit-');
console.log(dir);
const server=await createServer({server:{host:'127.0.0.1',port:4294,hmr:false,watch:null},logLevel:'error',
 plugins:[{name:'cockpit-monitor',transform(source,id){
  if(!id.endsWith('/src/app/game.js'))return;
  if(mode==='landing')source=landingSource(source);
  // A slow, trimmed air start keeps the keyboard pull from becoming
  // a high-speed accelerated stall. No state overrides after launch.
  if(mode==='stall')source=source.replace('speedKts:AIRCRAFT.initialSpeedKts});ELEVATOR_NEUTRAL','speedKts:50});ELEVATOR_NEUTRAL');
  const marker='cockpitHeadMotion.update(fixedDt,cues,immersion);';
  assert.ok(source.includes(marker));
  return source.replace(marker,marker+`
   const obs=canvas.m67??={release:0,tow:0,buffet:0,roll:0,rough:0};
   obs.release=Math.max(obs.release,cues.towRelease);
   obs.tow=Math.max(obs.tow,cues.tow);
   obs.roll=Math.max(obs.roll,cues.surface);
   obs.buffet=Math.max(obs.buffet,cues.buffet);
   obs.rough=Math.max(obs.rough,cues.roughAir);
   obs.ridge=Math.max(obs.ridge||0,Math.abs(currentOrographicLift||0));
   obs.wave=Math.max(obs.wave||0,Math.abs(weatherTarget?.wave||0));
   obs.rotor=Math.max(obs.rotor||0,Math.abs(weatherTarget?.rotorUp||0));
   obs.current=cues.buffet;
   obs.speed=get('velocities/vc-kts');
   obs.alpha=get('aero/alpha-deg');
   obs.low=Math.min(obs.low??Infinity,obs.speed);
   obs.time=flightSeconds;
   obs.heave=cockpitHeadMotion.state.heave;
   obs.audio=varioAudioContext?.state;
  `);
 }}]});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1200,height:800}});
 const errors=[];
 if(mode==='all'||mode==='systems'){
  await page.addInitScript(()=>{
   const pad={id:'Xbox Wireless Controller',index:0,mapping:'standard',connected:true,
    buttons:Array.from({length:17},()=>({value:0,pressed:false})),axes:[0,0,0,0]};
   window.grips={pulses:0,strong:0,weak:0};
   pad.vibrationActuator={effects:['dual-rumble'],async playEffect(effect,p){
    if(effect==='dual-rumble'){
     window.grips.pulses++;
     window.grips.strong=Math.max(window.grips.strong,p.strongMagnitude);
     window.grips.weak=Math.max(window.grips.weak,p.weakMagnitude);
    }
    return 'complete';
   },async reset(){return 'complete';}};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  });
 }
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
 page.setDefaultTimeout(90000);
 const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:85});
 const key=k=>page.keyboard.press(k);
 const monitor=async name=>{
  const data=await page.evaluate(()=>document.querySelector('#game').m67);
  console.log(name,data);
  assert.equal(data.audio,'running');
  await shot(name);
 };
 const wait=fn=>page.waitForFunction(fn,null,{timeout:30000});
 async function load(suffix='',weather){
  const setup=weather&&await page.addInitScript(settings=>localStorage.setItem('flightline-weather-v10',JSON.stringify({
   'weather-preset':'custom','wind-speed-setting':0,'turbulence-setting':0,'lift-guide-setting':'off','atmosphere-model':'stable',...settings
  })),weather);
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&cloudMode=m66'+suffix,{waitUntil:'domcontentloaded'});
  await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:180000});
  await setup?.dispose?.();
  assert.equal(await page.locator('#cloud-comparison').inputValue(),'m66');
 }
 async function cockpit(){
  if(!await page.locator('body.cockpit-view').count())await key('c');
  await page.locator('body.cockpit-view').waitFor();
 }

 if(mode==='landing'){
  await load('',{});
  await page.locator('#start-free').click();
  await cockpit();
  await wait(()=>document.querySelector('#game').m67?.time>7);
  await monitor('final');
  await page.waitForFunction(()=>document.querySelector('#game').contact,null,{timeout:85000});
  await monitor('contact');
  await wait(()=>document.querySelector('#game').groundSpeed<1);
  await monitor('stopped');
  const data=await page.evaluate(()=>{
   const {contact,maxCross,groundSpeed}=document.querySelector('#game');
   return {contact,maxCross,groundSpeed};
  });
  console.log(data);
  assert.ok(Math.abs(data.contact.along)<425&&data.maxCross<6&&Math.abs(data.contact.vs)<1.5);
  await page.locator('#summary-title').waitFor({timeout:3000});
 }
 if(mode==='all'||mode==='systems'){
  await load('',{});
  await page.getByText('Preflight · simulator cockpit checks').click();
  await page.locator('#intro details input[type=checkbox]').first().check();
  await page.locator('#start-free').click();
  await cockpit();
  await wait(()=>document.querySelector('#game').m67?.time>2);
  await monitor('glide');
  const views=page.getByLabel('Cockpit views');
  await views.selectOption('Wide');
  await page.locator('#flight-settings').click();
  await page.locator('#sim-tab-immersion').click();
  const preset=page.locator('#immersion-preset');
  assert.equal(await preset.inputValue(),'Realistic');
  await preset.selectOption('Comfort');
  assert.equal(await page.locator('#immersion-breathing').inputValue(),'0');
  await preset.selectOption('Full immersion');
  await page.locator('#immersion-turnLook').press('Home');
  assert.equal(await preset.inputValue(),'custom');
  await preset.selectOption('Realistic');
  const seat=page.locator('#immersion-seatHeight');
  await seat.press('End');
  await page.locator('#immersion-backrest').press('ArrowRight');
  assert.equal(await preset.inputValue(),'Realistic');
  const test=page.locator('#sim-settings-immersion').getByRole('button',{name:'Test vibration'});
  await test.click();
  await page.getByText('Grip test sent.',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>window.grips.strong),.6*.85);
  await page.evaluate(()=>{window.grips={strong:0,weak:0,pulses:0};});
  await shot('settings');
  await page.locator('#weather-close').click();
  assert.equal(await views.inputValue(),'Wide');
  await wait(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).seatHeight===1);
  assert.equal(await page.evaluate(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).backrest),.55);
  await monitor('wide');
  await views.selectOption('Pilot');
  await key('g');
  await page.keyboard.down('a');
  await wait(()=>JSON.parse(document.querySelector('#game').dataset.telemetry).airbrake>.45);
  await page.keyboard.up('a');
  await monitor('airbrake');
  await page.keyboard.down('z');
  await wait(()=>JSON.parse(document.querySelector('#game').dataset.telemetry).airbrake<.01);
  await page.keyboard.up('z');
  await key('e');
  await page.keyboard.down('=');
  await wait(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).rpm>1800);
  await page.keyboard.up('=');
  await monitor('powered');
  await key('e');
  await wait(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).travel===0);
  await monitor('stowed');
  const panel=page.locator('[data-lx-panel="9070"]');
  await panel.locator('#open').click();
  const power=panel.locator('[data-lx="key4"]');
  await power.click({delay:4100});
  await panel.getByText('LX9070 off.',{exact:false}).waitFor({timeout:3000});
  await power.click();
  await panel.getByText('Starting LX9070…').waitFor({timeout:3000});
  await wait(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).lx==='run');
  await panel.getByLabel('Close LX9070').click();
  await monitor('restarted');
  const grips=await page.evaluate(()=>window.grips);
  console.log('virtual controller',grips);
  assert.ok(grips.pulses>0&&grips.strong>0&&grips.weak>0);
 }
 if(mode==='all'||mode==='stall'){
  await load('',{});
  await page.locator('#start-free').click();
  await cockpit();
  await wait(()=>document.querySelector('#game').m67?.time>2);
  await page.keyboard.down('ArrowDown');
  await wait(()=>document.querySelector('#game').m67.alpha>16);
  await page.keyboard.up('ArrowDown');
  await monitor('buffet');
  await page.keyboard.down('ArrowUp');
  await wait(()=>document.querySelector('#game').m67.alpha<6);
  await page.keyboard.up('ArrowUp');
  await wait(()=>document.querySelector('#game').m67.current<.02);
  await monitor('recovered');
  if(mode==='stall'){
   const {low,buffet}=await page.evaluate(()=>document.querySelector('#game').m67);
   assert.ok(low<50&&buffet>.4);
  }
 }
 if(mode==='all'||mode==='tow'){
  await load();
  await page.locator('#intro-aerotow').click();
  await wait(()=>JSON.parse(document.querySelector('#game').dataset.aerotow).state==='ready');
  await cockpit();
  await key('t');
  await wait(()=>document.querySelector('#game').m67?.roll>.06);
  await monitor('tow');
  await key('t');
  await wait(()=>document.querySelector('#game').m67.release>0);
  await monitor('released');
 }
 if(mode==='all'||mode==='gust'){
  await load('',{'wind-speed-setting':23,'turbulence-setting':100,'atmosphere-model':'strong'});
  await page.locator('#start-free').click();
  await cockpit();
  assert.equal(await page.locator('#turbulence-setting').inputValue(),'100');
  await wait(()=>document.querySelector('#game').m67?.time>15);
  await monitor('gust');
 }
 for(const trial of ['ridge','wave']){
  if(mode!=='all'&&mode!==trial)continue;
  await load('&pilot=bjorli-1-'+trial);
  await page.locator('#start').click();
  await cockpit();
  await wait(()=>document.querySelector('#game').m67?.time>18);
  await monitor(trial);
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser?.close();
 await server.close();
}
