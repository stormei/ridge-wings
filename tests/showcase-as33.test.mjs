import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera,InspectionFrame} from '../src/rendering/babylon/inspection.js';
import {FlightProjection} from '../src/ui/flight-projection.js';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {ShowcaseFlightDynamics} from '../src/showcase/showcase-flight-dynamics.js';
import {electricAirframe} from '../aircraft/as33-me/drive.js';
import {ELECTRIC_SHOWCASE_DURATION,as33RevealSurface,electricShowcaseFrame,formationShowcaseFrame} from '../src/showcase/showcase-as33.js';
test('engine and paired camera frames keep subjects visible without moving aircraft',()=>{
 const arcus=new InspectionFrame(),as33=new InspectionFrame();arcus.position.set(100,2400,200);as33.position.copyFrom(arcus.position).addInPlace(new Vector3(28,6,0));
 for(let u=0;u<=1;u+=.05){
  const shot=formationShowcaseFrame(arcus,as33,u),camera=new InspectionCamera(50,16/9,.08,10000);
  camera.position.copyFrom(shot.position);camera.lookAt(shot.target);camera.updateMatrixWorld();
  for(const plane of [arcus,as33]){const p=new FlightProjection().sync(camera).project(plane.position,new Vector3());assert.ok(Math.abs(p.x)<.85&&Math.abs(p.y)<.85);}
  const motor=electricShowcaseFrame(u);assert.ok(motor.position.x>6);assert.ok(motor.position.y>3);
 }
 assert.deepEqual(arcus.position.asArray(),[100,2400,200]);assert.deepEqual(as33.position.asArray(),[128,2406,200]);
});

test('AS33 showcase uses electric JSBSim forces, deploys the mast and ends under power and replays on seeks',async()=>{
 const fdm=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  fdm.writeDataFile('aircraft/as33/as33.xml',electricAirframe(readFileSync(new URL('../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8')));
  fdm.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});assert.ok(fdm.loadModel('as33'));
  const flight=new ShowcaseFlightDynamics(fdm,{model:'as33'}),drive=flight.electricDrive;
  const reset=()=>{flight.reset({altitude:2600,heading:1,cloudTurn:true,maxTime:120});flight.poweredSequence=true;flight.targetBank=()=>.06;};
  reset();const snapshots=new Map();
  for(let t=.1;t<=ELECTRIC_SHOWCASE_DURATION+.01;t+=.1){
   const s=flight.advance(t);
   assert.ok(Object.values(s).every(Number.isFinite));
   assert.ok(s.speed>20&&s.speed<55,`speed ${s.speed} at ${t}`);
   assert.ok(Math.abs(s.pitch)<.5&&Math.abs(s.bank)<.3,`attitude ${s.pitch}, ${s.bank} at ${t}`);
   if(drive.travel<12)assert.equal(drive.rpm,0,'never spin the propeller during deployment');
   snapshots.set(Math.round(t*10),{travel:drive.travel,rpm:drive.rpm,thrust:drive.thrust,y:s.y});
  }
  assert.ok(snapshots.get(80).travel>5);assert.equal(snapshots.get(180).rpm,3000);assert.ok(snapshots.get(180).thrust>400);
  assert.ok(snapshots.get(220).y>snapshots.get(200).y+3,'electric thrust produces an aerodynamic climb');
  assert.equal(drive.travel,12);assert.equal(drive.rpm,3000);assert.ok(drive.thrust>400);
  for(let tick=160;tick<=240;tick++)assert.equal(snapshots.get(tick).travel,12,'engine remains deployed through the cut');
  const completed=flight.sample();reset();flight.advance(ELECTRIC_SHOWCASE_DURATION);for(const [key,value] of Object.entries(completed))assert.ok(Math.abs(flight.sample()[key]-value)<1e-6,`seek replays ${key}`);
  reset();flight.advance(18);for(const [key,value] of Object.entries({travel:drive.travel,rpm:drive.rpm,thrust:drive.thrust,y:flight.advance(18).y}))assert.ok(Math.abs(value-snapshots.get(180)[key])<1e-6,`partial seek replays ${key}`);
  flight.reset({altitude:2600,cloudTurn:true,maxTime:120});
  assert.equal(drive.travel,0);assert.equal(flight.get('external_reactions/me_drive/magnitude'),0);
  const clean=flight.advance(60);assert.ok(clean.speed>20&&clean.speed<55);assert.equal(drive.rpm,0);
 }finally{fdm.destroy();}
});


test('AS33 reveal selects the authored airframe without tiny fittings',()=>{
 const bytes=readFileSync(new URL('../aircraft/as33-me/AS33-Me-electric.glb',import.meta.url));
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 const names=gltf.nodes.filter(n=>n.mesh!==undefined).map(n=>n.name.replace(/\s/g,'_').replace(/[\[\].:/]/g,''));
 for(const prefix of ['Fuselage','Port_Inner_panel','Starboard_Outer_panel','Fin_•','Rudder_•','Elevator_•','Canopy_•']){
  const name=names.find(n=>n.startsWith(prefix));assert.ok(name,prefix);assert.ok(as33RevealSurface({name,userData:{}}),name);
 }
 for(const name of ['Port_Flap_hinge_1','Tailplane_bolt_hex_socket','LX9070_colour_display'])assert.equal(as33RevealSurface({name,userData:{}}),false,name);
});
