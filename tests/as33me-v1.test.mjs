import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {createYawStringVisual} from '../src/flight/yaw-string-visual.js';
import {electricAirframe} from '../aircraft/as33-me/drive.js';
import {asiDegrees,flapFraction,defaults,tankLimits,changeRadio,ballastStep,addMeTanks} from '../aircraft/as33-me/master-systems.js';

const read=name=>readFileSync(new URL('../'+name,import.meta.url));
test('Flightline, the planner and showcase use the v1.2 flight geometry with independent cockpit and exterior tracks',()=>{
 const name='AS33-Me-electric-v1.glb';
 for(const f of ['src/app/game.js','aircraft/as33-me/master-view.js','src/showcase/showcase-gliders.js']){
  const source=read(f).toString();
  assert.ok(source.includes(name));assert.ok(!source.includes('AS33-Me-electric.glb'));
 }
 const bytes=read('aircraft/as33-me/'+name),g=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 assert.equal(bytes.length,bytes.readUInt32LE(8));
 assert.equal(g.animations.length,24);
 const tracks=new Set();
 for(const a of g.animations){
  for(const {target} of a.channels){
   const key=target.node+':'+target.path;
   assert(!tracks.has(key),'conflicting animation '+a.name+' '+key);tracks.add(key);
  }
 }
 assert.equal(g.animations.find(a=>a.name==='Powerplant cycle').channels.length,18);
 let triangles=0;
 for(const n of g.nodes)if(n.mesh!==undefined)for(const p of g.meshes[n.mesh].primitives){
  assert.equal(p.mode??4,4);
  triangles+=g.accessors[p.indices??p.attributes.POSITION].count/3;
 }
 assert.equal(g.asset.extras.version,'1.2');
 assert.equal(g.asset.extras.master,'0b311b4945b8dadbd03fadd700b21cf4a7baf626680050b725ae0a97e9d417d6');
 assert.equal(triangles,347736);
 const yarn=createYawStringVisual({includeTape:false});
 yarn.group.traverse(o=>{if(o.isMesh)triangles+=o.geometry.index.count/3;});yarn.dispose();
 assert(triangles+2<=350000,'aircraft + live yaw string + propeller exposure');
});
test('D-KLME airspeed arc and nonuniform flap detents',()=>{
 assert.deepEqual([-1,0,40,110,200,300,320].map(asiDegrees),[180,180,201,360,540,690,690]);
 assert.deepEqual(Array.from({length:8},(_,i)=>Math.round(flapFraction(i)*319)),[0,14,27,40,87,123,161,319]);
});
test('Radio frequency steps, exchange, octal squawk, baro and power loss',()=>{
 const s={...defaults(),radioPowered:true};
 changeRadio(s,'fine',1,true);assert.equal(s.standby,120135);
 changeRadio(s,'exchange',1,false);assert.equal(s.active,120135);
 changeRadio(s,'radioKey2',1,false);changeRadio(s,'fine',1,true);assert.equal(s.squawk,0);
 changeRadio(s,'radioKey3',1,false);changeRadio(s,'coarse',1,true);assert.equal(s.qnh,1023);
 s.radioPowered=false;assert.equal(changeRadio(s,'exchange',1,false),false);assert.equal(s.active,120135);
});
test('All five Me ballast stations change JSBSim weight and drain independently',async()=>{
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  const xml=read('public/jsbsim-data/aircraft/as33/as33.xml').toString();
  sim.writeDataFile('aircraft/as33/as33.xml',addMeTanks(electricAirframe(xml)));
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  sim.setDt(1/120);assert(sim.loadModel('as33'));
  const set=(k,v)=>sim.setPropertyValue(k,v),weight=()=>sim.getPropertyValue('inertia/weight-lbs')*.45359237;
  set('ic/h-sl-ft',10000);set('ic/vc-kts',58);sim.runIc();
  const s=defaults(),check=expected=>{
   ballastStep(s,0,set);assert(sim.run());
   assert(Math.abs(weight()-expected)<.05,'actual kg '+weight()+' expected '+expected);
  };
  check(495);s.tanks=[...tankLimits];check(578);
  s.water[0]=1;ballastStep(s,50,set);check(538);
  s.water[1]=1;ballastStep(s,120,set);check(495);
 }finally{sim.destroy();}
});

test('Packed master loads, all control groups have meshes and the red stop actually cuts drive power',async t=>{
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {prepareMaster}=await import('../aircraft/as33-me/master-flight.js');
 // No rasterizer in Node. Exercise the real meshes, mixer, input bindings and
 // simulation with image decoding and canvas allocation stubbed at the edge.
 globalThis.self=globalThis;
 globalThis.createImageBitmap=async()=>({width:32,height:32});
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 t.after(()=>{delete globalThis.document;delete globalThis.createImageBitmap;delete globalThis.self;});
 const bytes=read('aircraft/as33-me/AS33-Me-electric-v1.glb');
 const glider=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const me=prepareMaster(glider);t.after(()=>me.dispose());
 const {state:s,panelControls:c,drive,model,navigation:lx}=me;
 const matched=new Set();
 model.traverse(o=>{if(o.isMesh&&c.resolve(o))matched.add(c.resolve(o).id);});
 assert.equal(c.ids.size,65);
 assert.deepEqual([...c.ids.keys()].filter(k=>!matched.has(k)),[]);
 assert.equal(me.finish.covers,7);
 const pose=()=>me.pose(1/120,{gearUp:0});
 pose();c.actuate('start');c.actuate('motorLever','rotate',1);
 for(let i=0;i<1700;i++)drive.step(1/120,30,1.1);
 pose();assert.ok(drive.rpm>1000);
 c.actuate('isolated');assert.equal(drive.isolated,true);assert.equal(drive.command,0);
 for(let i=0;i<180;i++)drive.step(1/120,30,1.1);
 assert.equal(drive.rpm,0);
 c.actuate('motorLever');assert.equal(drive.command,0);
 c.actuate('isolated');assert.equal(drive.isolated,false);
 for(const key of ['motorFuse','motorBus']){
  c.actuate(key);assert.equal(drive.isolated,true);
  c.actuate(key);assert.equal(drive.isolated,false);
 }
 c.actuate('mainBus');assert(!s.radioPowered&&!s.flightPowered&&!lx.powered);
 c.actuate('comBattery');assert(s.radioPowered&&!lx.powered);
 c.actuate('flightBattery');assert(lx.powered);
 c.actuate('breaker');assert(!s.radioPowered&&lx.powered);
 c.actuate('breaker');assert(s.radioPowered);
 const ptt=c.ids.get('ptt');ptt.down();assert(s.ptt);ptt.end();assert(!s.ptt);
 c.actuate('vent');pose();assert.equal(s.vent,1);
 c.actuate('nozzle');pose();assert.equal(s.nozzleFlow,0);
 c.actuate('canopy');c.actuate('water1');pose();assert.equal(s.water[1],1);
 c.actuate('fill');assert.equal(s.tanks[0],0);
 s.ground=true;c.actuate('fill');assert.equal(s.tanks[0],10);
 c.actuate('releasePort');pose();assert(!s.jettisoned);
 c.actuate('releaseStarboard');pose();assert(s.jettisoned);assert(drive.isolated);
 me.reset();pose();assert(!s.jettisoned);assert.equal(s.tanks[0],0);assert.equal(s.vent,0);
});
