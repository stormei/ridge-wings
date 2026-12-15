import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';import{GLTFLoader}from'three/addons/loaders/GLTFLoader.js';import{prepareArcus}from'../src/aircraft/arcus/arcus-s-aircraft.js';import{createYawStringResponse,createArcusYawStrings}from'../src/aircraft/arcus/arcus-yaw-string.js';
test('yaw-string follows signed sideslip, settles centrally, ignores bank/heading, and is frame-rate independent',()=>{
 const settle=(hz,beta)=>{const s=createYawStringResponse();for(let i=0;i<hz;i++)s.update({dt:1/hz,betaDeg:beta,airspeedKts:60});return s;};
 const left=settle(30,12),right=settle(144,-12);assert(left.lateral>.035);assert(right.lateral<-.035);assert(Math.abs(left.lateral+right.lateral)<1e-7);
 const slow=settle(30,12),fast=settle(144,12);assert(Math.abs(slow.lateral-fast.lateral)<1e-7);
 const previous=left.lateral;left.update({dt:0,betaDeg:-20,airspeedKts:60});assert.equal(left.lateral,previous);
 for(let i=0;i<120;i++)left.update({dt:1/60,betaDeg:0,airspeedKts:60,bank:1,heading:2});assert(Math.abs(left.lateral)<1e-7);
 for(let i=0;i<240;i++)right.update({dt:1/60,betaDeg:35,airspeedKts:0});assert(Math.abs(right.lateral)<1e-7);
 right.update({dt:NaN,betaDeg:NaN,airspeedKts:NaN});assert(Number.isFinite(right.lateral));
});
test('both Arcus strings attach outside actual canopy, remain with canopy motion, reuse buffers and fit triangle budget',async()=>{
 const b=fs.readFileSync(new URL('../public/models/arcus-s/arcus-s-lod0.glb',import.meta.url)),l=new GLTFLoader();l.register(()=>({name:'TEST',loadTexture:async()=>new T.Texture()}));const api=prepareArcus((await l.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene),y=createArcusYawStrings(api.model);
 const original=[];api.model.traverse(o=>{if(o.isMesh&&o.userData.simulator_node_name==='BATCH | CANOPY_HINGE | Arcus | safety red')original.push(o);});assert.equal(original.length,1);assert.equal(original[0].visible,false);assert.equal(y.group.parent.name,'GLASS');assert.equal(y.group.children.length,4);let triangles=0;y.group.traverse(o=>{if(o.isMesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});assert.equal(triangles,36);assert(api.triangles+triangles<100000);
 const strings=y.group.children.filter(o=>o.name==='Arcus canopy-mounted yaw string'),buffers=strings.map(o=>o.geometry.attributes.position.array),roots=buffers.map(a=>Array.from(a.slice(0,6)));
 for(let i=0;i<90;i++)y.update({dt:1/60,betaDeg:20,airspeedKts:60,turbulence:.4});
 for(let i=0;i<2;i++){assert.equal(strings[i].geometry.attributes.position.array,buffers[i]);assert.deepEqual(Array.from(buffers[i].slice(0,6)),roots[i]);assert([...buffers[i],...strings[i].geometry.attributes.normal.array].every(Number.isFinite));}
 const tail=new T.Vector3().fromBufferAttribute(strings[0].geometry.attributes.position,16);strings[0].localToWorld(tail);assert(tail.x>.04,'positive beta moves the free end toward pilot left (positive Arcus X)');
 const p=new T.Vector3().fromBufferAttribute(strings[0].geometry.attributes.position,0);strings[0].localToWorld(p);const before=p.clone();api.controls.setCanopy(1);api.model.updateMatrixWorld(true);p.fromBufferAttribute(strings[0].geometry.attributes.position,0);strings[0].localToWorld(p);assert(p.distanceTo(before)>.01);
 y.dispose();assert.equal(original[0].visible,true);assert.equal(y.group.parent,null);api.dispose();
});

test('mount velocity changes front and rear indications and each link retains its length',()=>{
 const front=createYawStringResponse(2.35),rear=createYawStringResponse(1.25);
 for(let i=0;i<120;i++)for(const string of [front,rear]){
  string.update({dt:1/120,airspeedKts:50,betaDeg:0,yawRate:.6});
 }
 assert.ok(front.lateral>rear.lateral&&rear.lateral>0);
 for(let i=1;i<=8;i++){
  const a=(i-1)/8,b=i/8;
  assert.ok(Math.abs(Math.hypot(front.leftAt(b)-front.leftAt(a),front.aftAt(b)-front.aftAt(a))-.18/8)<1e-10);
 }
});

test('showcase JSBSim airflow animates the rendered Arcus yarn during coordinated flight',async()=>{
 const {JSBSimSdk}=await import('@0x62/jsbsim-wasm');
 const {wasmModuleUrl,wasmBinaryUrl}=await import('@0x62/jsbsim-wasm/wasm');
 const {fileURLToPath}=await import('node:url');
 const {ShowcaseFlightDynamics}=await import('../src/showcase/showcase-flight-dynamics.js');
 const {yawStringAirflow}=await import('../src/flight/yaw-string-dynamics.js');
 const f=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 let model,yarn;
 try{
  const loader=new GLTFLoader();
  loader.register(()=>({name:'TEST',loadTexture:async()=>new T.Texture()}));
  const bytes=fs.readFileSync(new URL('../public/models/arcus-s/arcus-s-lod0.glb',import.meta.url));
  model=prepareArcus((await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene);
  yarn=createArcusYawStrings(model.model);
  f.writeDataFile('aircraft/arcus/arcus.xml',fs.readFileSync(new URL('../public/jsbsim-data/aircraft/arcus/arcus.xml',import.meta.url),'utf8'));
  f.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  assert.ok(f.loadModel('arcus'));
  const flight=new ShowcaseFlightDynamics(f,{model:'arcus'});
  flight.reset({altitude:2200});flight.airmass=()=>({north:0,east:0,up:0});
  const tip=new T.Vector3(),samples=[];
  const mesh=yarn.group.children[0],position=mesh.geometry.attributes.position;
  for(let frame=1;frame<=120;frame++){
   flight.advance(frame/60);
   const air=yawStringAirflow(k=>flight.get(k),1/60);
   assert.ok(air.dynamicPressurePa>100);
   yarn.update(air);
   mesh.localToWorld(tip.fromBufferAttribute(position,16));samples.push(tip.x);
  }
  const travel=Math.max(...samples)-Math.min(...samples);
  assert.ok(travel>.006,`Rendered tip travel was ${travel} metres`);
  // Inject equal and opposite crosswinds relative to the initial heading.
  const deflections=[];
  for(const gust of [-8,8]){
   flight.reset({altitude:2200,heading:0});
   flight.airmass=(_position,t)=>({north:0,east:t>=3?gust:0,up:0});
   for(let frame=1;frame<=195;frame++){
    flight.advance(frame/60);
    yarn.update(yawStringAirflow(k=>flight.get(k),1/60));
   }
   deflections.push(yarn.response.lateral);
  }
  assert.ok(deflections[0]>.015&&deflections[1]<-.015,`Opposing cross-gust tip offsets: ${deflections}`);
 }finally{yarn?.dispose();model?.dispose();f.destroy();}
});
