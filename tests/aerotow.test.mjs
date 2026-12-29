import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import * as THREE from 'three';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {TowRope,applyTowForce,modelCg,withTowHook,hookPosition} from '../src/flight/aerotow-physics.js';
import {EurofoxTowPilot,initializeTowAircraft,runwayTowPositions,towSiteForAirport} from '../src/flight/aerotow.js';
import {EUROFOX} from '../src/aircraft/powered/eurofox2k-aircraft.js';
const v=(x,y=10,z=0)=>new THREE.Vector3(x,y,z);
test('slack rope cannot push; tension pulls both hooks and overload breaks rope',()=>{
 const rope=new TowRope();rope.reset(v(0),v(50));
 let force=rope.step(1/120,v(0),v(50));assert(force.a.length()<1);assert(force.b.length()<1);
 rope.reset(v(0),v(60.1));for(let i=0;i<120;i++)force=rope.step(1/120,v(0),v(60.1));
 assert(rope.tension>100&&rope.tension<6000,`${rope.tension} N`);assert(force.a.x>0);assert(force.b.x<0);
 rope.step(1/120,v(0),v(100));assert(rope.broken);assert.equal(rope.tension,0);
});
test('released rope drops, collides with ground and applies zero glider force',()=>{
 const rope=new TowRope();rope.reset(v(0,2),v(60,2));rope.release();
 for(let i=0;i<240;i++){const force=rope.step(1/120,v(0,2),v(60,2),{ground:()=>0});assert.equal(force.a.length(),0);}
 assert(rope.nodes[0].p.y<1);assert(rope.nodes.every(n=>n.p.y>=.014));
});
test('Bjorli staging stays on runway heading and leaves rope slightly slack',()=>{
 const p=runwayTowPositions(()=>0);assert.equal(p.glider.y,.85);assert(Math.abs(p.towplane.distanceTo(p.glider)-66.5)<.01);
 const get=name=>name==='attitude/psi-rad'?p.heading:0;
 const distance=Vector3.Distance(hookPosition(p.glider,get,3),hookPosition(p.towplane,get,-4));assert(distance<60&&distance>59);
});
async function load(model,files,forward){
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 const data=files.map(name=>readFileSync(new URL(`../public/jsbsim-data/aircraft/${model}/${name}`,import.meta.url),'utf8'));
 const cg=modelCg(data[0]);files.forEach((name,i)=>f.writeDataFile(`aircraft/${model}/${name}`,withTowHook(data[i],{cg,forward})));
 f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:model==='eurofox2k'?EUROFOX.enginePath:'engine',systemsPath:'systems'});f.setDt(1/120);assert(f.loadModel(model));return f;
}
test('real JSBSim gliders accept body hook forces and moments; release clears force',async()=>{
 const models={ask21:['ask21.xml','Systems/ask21-aero.xml'],ls8:['ls8.xml','Systems/ls8-ground_reactions.xml','Systems/ls8-fcs.xml','Systems/ls8-aerodynamics.xml','Systems/ls8-external_reactions.xml'],arcus:['arcus.xml']};
 for(const [model,files] of Object.entries(models)){
 const f=await load(model,files,3);try{
 const get=p=>f.getPropertyValue(p),set=(p,v)=>f.setPropertyValue(p,v);
 for(const p of ['/ls8/options/wingtips','/glider/canopy-cmd','/glider/canopy-jettison-cmd','/sim/systems/wingflexer/z-m','/controls/electric/battery-selector-switch','/sim/hitches/hook-open'])set(p,0);set('ic/h-sl-ft',10000);set('ic/vt-kts',60);set('ic/lat-gc-deg',62);f.runIc();
 applyTowForce(set,get,v(1000,0,0));f.run();
 assert(Math.abs(get('forces/fby-external-lbs')-1000/4.44822)<1,`${model} lateral external force: ${get('forces/fby-external-lbs')}`);
 assert(Math.abs(get('moments/n-external-lbsft'))>100,`${model} hook yaw moment`);
 applyTowForce(set,get,new THREE.Vector3());f.run();assert(Math.abs(get('forces/fby-external-lbs'))<.01);
 }finally{f.destroy();}}
});
test('Eurofox tow pilot accelerates from Bjorli runway and takes off using JSBSim',async()=>{
 const f=await load('eurofox2k',EUROFOX.fdmFiles,-4);try{
 const airport={lat:62.2305,lon:8.1972,elevationM:575},points=runwayTowPositions(()=>0),position=points.towplane.clone();
 
 initializeTowAircraft(f,position,airport,{pitch:9.7,groundOffset:1.03});f.setPropertyValue('propulsion/set-running',-1);
 const pilot=new EurofoxTowPilot(points.heading);let maxSpeed=0;
 for(let i=0;i<120*60;i++){
 pilot.step(f,position,()=>0,1/120);assert(f.run());
 const get=p=>f.getPropertyValue(p);position.x+=get('velocities/v-east-fps')*.3048/120;position.z-=get('velocities/v-north-fps')*.3048/120;position.y=get('position/h-sl-ft')*.3048-airport.elevationM;
 maxSpeed=Math.max(maxSpeed,get('velocities/vc-kts'));assert(Number.isFinite(position.y));
 }
 assert(maxSpeed>55,`max speed ${maxSpeed}`);assert(position.y>15,`height ${position.y}`);
 }finally{f.destroy();}
});
test('terrain scan diverts from an obstructed circuit leg',()=>{
 const position=new THREE.Vector3(700,45,240),east=Math.PI/2;
 const flat=new EurofoxTowPilot(east),ridge=new EurofoxTowPilot(east);
 flat.steer(position,()=>0,east,31);
 ridge.steer(position,(x,z)=>x>1100&&Math.abs(z-240)<180?250:0,east,31);
 assert(Math.abs(flat.heading-east)<.01);
 assert(Math.abs(ridge.heading-east)>.65,'bank early enough to pass beside the ridge');
});
for(const airport of [
 {icao:'ENLB',lat:62.235,lon:8.245278,elevationM:583},
 {icao:'ENML',lat:62.745594,lon:7.267617,elevationM:3,headingDeg:70.98,runwayM:2220}
])test(`coupled Eurofox and ASK21 takeoff and release at ${airport.icao}`,async()=>{
 const tug=await load('eurofox2k',EUROFOX.fdmFiles,-4),glider=await load('ask21',['ask21.xml','Systems/ask21-aero.xml'],3);
 try{
 const site=towSiteForAirport(airport),points=runwayTowPositions(()=>0,site.runway),cp=points.towplane.clone(),gp=points.glider.clone();
 const cg=p=>tug.getPropertyValue(p),cs=(p,v)=>tug.setPropertyValue(p,v),gg=p=>glider.getPropertyValue(p),gs=(p,v)=>glider.setPropertyValue(p,v);
 if(airport.icao==='ENML'){
  assert(Math.abs(points.heading*180/Math.PI-250.98)<.01);
  assert(gp.x>900&&gp.z<0&&cp.x<gp.x,'stage facing west at the east threshold');
 }
 initializeTowAircraft(tug,cp,airport,{pitch:9.7,groundOffset:1.03,headingDeg:site.runway.headingDeg});initializeTowAircraft(glider,gp,airport,{headingDeg:site.runway.headingDeg});cs('propulsion/set-running',-1);
 const pilot=new EurofoxTowPilot(points.heading,site.circuit),rope=new TowRope();rope.reset(hookPosition(gp,gg,3),hookPosition(cp,cg,-4));let maxTension=0,maxSpeed=0;
 const wind=new THREE.Vector3(6.08,0,-1.07);
 for(const set of [cs,gs]){
  set('atmosphere/wind-east-fps',wind.x/.3048);
  set('atmosphere/wind-north-fps',-wind.z/.3048);
 }
 let climbStart=0,speedSum=0,samples=0;
 for(let i=0;i<120*180;i++){
 const force=rope.step(1/120,hookPosition(gp,gg,3),hookPosition(cp,cg,-4),{ground:()=>0,wind});applyTowForce(gs,gg,force.a);applyTowForce(cs,cg,force.b);pilot.step(tug,cp,()=>0,1/120);
 const targetPitch=Math.atan2(cp.y-gp.y,60),psi=gg('attitude/psi-rad'),bearing=Math.atan2(cp.x-gp.x,gp.z-cp.z),error=Math.atan2(Math.sin(bearing-psi),Math.cos(bearing-psi));
 gs('fcs/elevator-cmd-norm',Math.max(-.8,Math.min(.8,-.25+(gg('attitude/theta-rad')-targetPitch)*2+gg('velocities/q-rad_sec')*.8)));
 const bank=Math.max(-.45,Math.min(.45,cg('attitude/phi-rad')+.9*error));
 gs('fcs/aileron-cmd-norm',Math.max(-.5,Math.min(.5,(bank-gg('attitude/phi-rad'))*2-gg('velocities/p-rad_sec')*.5)));gs('fcs/rudder-cmd-norm',-error);
 tug.run();glider.run();
 for(const [p,get] of [[cp,cg],[gp,gg]]){p.x+=get('velocities/v-east-fps')*.3048/120;p.z-=get('velocities/v-north-fps')*.3048/120;p.y=get('position/h-sl-ft')*.3048-airport.elevationM;}
 if(i===120*60)climbStart=cp.y;
 if(i>=120*60){
  assert(cp.y>20&&gp.y>15,'both aircraft remain airborne through the turns');
  speedSum+=cg('velocities/vc-kts');samples++;
 }
 maxTension=Math.max(maxTension,rope.tension);maxSpeed=Math.max(maxSpeed,gg('velocities/vc-kts'));

 }
 const meanSpeed=speedSum/samples,meanClimb=(cp.y-climbStart)/120;
 assert(meanSpeed>=60&&meanSpeed<=66,`tow IAS ${meanSpeed}`);
 assert(meanClimb>1.65&&meanClimb<2.8,`tow climb ${meanClimb} m/s`);
 assert(!rope.broken,'normal takeoff must not break the rope');assert(maxTension>200);assert(maxSpeed>50,`glider speed ${maxSpeed}`);assert(gp.y>10,`glider altitude ${gp.y}`);
 rope.release();const force=rope.step(1/120,hookPosition(gp,gg,3),hookPosition(cp,cg,-4));applyTowForce(gs,gg,force.a);assert.equal(gg('external_reactions/flightline_tow/magnitude'),0);
 }finally{tug.destroy();glider.destroy();}
});
