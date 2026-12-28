import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {model} from '../scripts/m27-cross-country.mjs';
import {withAs33WingAir} from '../src/flight/thermal-wing-lift.js';
import {ElectricDrive} from '../aircraft/as33-me/drive.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {createMeLaunch,launchRunway} from '../src/flight/me-launch.js';
import {startGroundExercise,groundAirframe,groundEffect,createGroundRun,finalDemand} from '../src/flight/me-ground.js';

const dt=1/120,airport={elevationM:583,lat:62.235,lon:8.245278};
const runway=launchRunway(BJORLI_RUNWAY,260);

async function run(mode,seconds,{rudder=0,wind=0,brake=false}={}){
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  sim.writeDataFile('aircraft/as33/as33.xml',groundAirframe(withAs33WingAir(model)));
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  sim.setDt(dt);assert.ok(sim.loadModel('as33'));
  const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
  const position={},drive=new ElectricDrive(),visual={state:{strap:true,released:[false,false]},panelControls:{actuate(){}},navigation:{stage:'off'},canopyClosed:true};
  startGroundExercise(sim,position,airport,runway,()=>0,mode);
  const l=createMeLaunch(visual,drive,runway,get,position,mode);
  drive.launch=l;
  const g=l.groundRun=createGroundRun(l,get,set,mode);
  l.step(0);
  let resting=0,level=0,maxBump=0,leastDrag=0;
  for(let i=0;i<seconds*120;i++){
   if(mode==='cold'){
    if(i===600){resting=get('attitude/phi-rad');l.locked=l.checked=true;assert.ok(drive.toggle());}
    if(i===1200)level=get('attitude/phi-rad');
    if(i===2160){assert.ok(l.release());drive.adjust(1);}
   }
   const u=mode==='final'?finalDemand(l,get,583):l.controls()??{rudder};
   set('fcs/speedbrake-cmd-norm',u.airbrake??0);
   for(const k of ['elevator','aileron','rudder'])set('fcs/'+k+'-cmd-norm',u[k]??0);
   set('fcs/left-brake-cmd-norm',g.before(dt,brake||mode==='final'&&l.landed?1:0,u.rudder));
   set('atmosphere/wind-east-fps',wind*.985/.3048);
   set('atmosphere/wind-north-fps',wind*.174/.3048);
   drive.step(dt,get('velocities/vt-fps')*.3048,1.16);
   set('external_reactions/me_drive/magnitude',drive.thrust/4.44822);
   set('external_reactions/me_mast/magnitude',drive.drag/4.44822);
   assert.ok(sim.run());
   position.x+=get('velocities/v-east-fps')*.3048*dt;
   position.z-=get('velocities/v-north-fps')*.3048*dt;
   l.step(dt);g.after(dt);
   leastDrag=Math.min(leastDrag,get('m71/result-cushion-lbs'));
   maxBump=Math.max(maxBump,Math.abs(g.bump));
  }
  return {l,g,resting,level,maxBump,leastDrag,bank:get('attitude/phi-rad')};
 }finally{sim.destroy();}
}

test('resting wing, runner lift, release and powered departure through JSBSim',async()=>{
 const {l,g,resting,level}=await run('cold',60,{wind:1.2});
 assert.ok(resting>.09&&Math.abs(level)<.015);
 assert.ok(!g.runner&&l.airborne);
 const lift=l.log.find(e=>e.event==='Liftoff');
 assert.ok(lift.alongM<850&&Math.abs(lift.crossM)<6);
});
test('surface, wheel resistance, progressive braking and signed steering',async()=>{
 const paved=await run('paved',7),grass=await run('grass',7),stop=await run('paved',9,{brake:true});
 assert.ok(grass.l.speed<paved.l.speed-1&&grass.maxBump>paved.maxBump*2);
 assert.ok(stop.l.speed<1&&stop.l.along<paved.l.along);
 const left=await run('paved',7,{rudder:1}),right=await run('paved',7,{rudder:-1});
 assert.ok(left.l.cross<0&&right.l.cross>0);
 assert.ok(left.g.loop&&right.g.loop&&left.l.log.some(e=>e.event.includes('scrape')));
});
test('short final, actual wheel contact, controlled deceleration and stop',async()=>{
 const {l,g,bank,leastDrag}=await run('final',55,{wind:1.2});
 assert.ok(l.parked&&l.landed&&Math.abs(bank)<.15);
 assert.ok(g.sink>0&&g.sink<1.5&&g.firstContact>0&&g.firstContact<250);
 assert.ok(g.roll>100&&g.roll<400&&Math.abs(l.cross)<6&&!g.loop);
 assert.ok(leastDrag<0);
 assert.ok(l.shutdown());
});
test('ground effect fades out and bounce counts require a second contact',()=>{
 const props={'aero/as33-cl':1,'aero/qbar-psf':12,'metrics/Sw-sqft':108,'position/h-agl-ft':3};
 const get=k=>props[k]??0;
 assert.ok(groundEffect(get)<0);props['position/h-agl-ft']=30;assert.equal(Math.abs(groundEffect(get)),0);
 const l={runway,airborne:true,speed:25,along:100,record(){}};
 const g=createGroundRun(l,get,()=>{},'final');
 const contact=(value,dt)=>{props['gear/unit[0]/WOW']=value;g.after(dt);};
 contact(0,1);contact(1,.1);contact(0,.02);contact(1,.1);assert.equal(g.bounces,0);
 contact(0,.3);contact(1,.1);assert.equal(g.bounces,1);
});

test('switching from rolling ground to short final clears residual velocity and sideslip',async t=>{
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 t.after(()=>sim.destroy());
 sim.writeDataFile('aircraft/as33/as33.xml',groundAirframe(withAs33WingAir(model)));
 sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
 sim.setDt(dt);assert.ok(sim.loadModel('as33'));
 const get=k=>sim.getPropertyValue(k);
 const {initializeTowAircraft}=await import('../src/flight/aerotow.js');
 for(const mode of ['paved','grass','final','cold']){
  initializeTowAircraft(sim,{x:0,y:.85,z:0},airport,{headingDeg:runway.headingDeg});
  startGroundExercise(sim,{},airport,runway,()=>0,mode);
  assert.ok(Math.abs(get('attitude/psi-rad')-runway.headingDeg*Math.PI/180)<.001);
  if(mode!=='cold')assert.ok(Math.abs(get('aero/beta-deg'))<.1);
  if(mode==='final')assert.ok(Math.abs(get('velocities/vt-fps')/1.68781-59)<.1);
  sim.setPropertyValue('atmosphere/wind-east-fps',2);
  sim.setPropertyValue('atmosphere/wind-north-fps',1);
  for(let i=0;i<120;i++)sim.run();
 }
});
