import {CockpitTile} from '../src/aircraft/cockpit-tile.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareArcus,loadArcus} from '../src/aircraft/arcus/arcus-s-aircraft.js';
import {bindArcusCanopy} from '../src/aircraft/arcus/arcus-s-canopy.js';
import {arcusPanelReflectionOptions} from '../src/aircraft/arcus/arcus-panel-reflection.js';
import {bakePanelReflection} from '../src/rendering/cockpit/cockpit-panel-reflection.js';
const bytes=lod=>fs.readFileSync(new URL(`../public/models/arcus-s/arcus-s-lod${lod}.glb`,import.meta.url));
const hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
test('Arcus reflection captures real seat-specific panels and live needles in pilot-facing coordinates',async()=>{
 const api=prepareArcus(await scene(0));let active=null,alpha=0;
 const renderer={autoClear:true,toneMapping:THREE.NoToneMapping,xr:{enabled:false},getRenderTarget:()=>active,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearColor:c=>c.set(0),getClearAlpha:()=>alpha,setClearColor(c,a){alpha=a;},setRenderTarget(t){active=t;},render(){}};
 for(const seat of [0,1]){
  const options=arcusPanelReflectionOptions(api.model,seat),selected=[];api.model.traverse(o=>{if(options.captureMesh(o))selected.push(o);});
  assert(selected.some(o=>/ASI_NEEDLE/.test(o.name)));assert(selected.every(o=>!o.userData.glass&&!o.name.includes(seat?'FRONT':'REAR')));
  const capture=bakePanelReflection(renderer,api.model,api.getPilotEye(seat),[],{resolution:512,...options});
  const eye=api.getPilotEye(seat).applyMatrix4(capture.aircraftToPanel);assert(eye.z>capture.planeZ,'Panel local +Z faces the pilot');
  assert(capture.rect.z-capture.rect.x<1.5);assert(capture.rect.w-capture.rect.y<1.5);assert(capture.count>10);
  capture.update();capture.dispose();
 }
 api.dispose();
});
test('Arcus canopy preserves sliding-pane morphs and geometry, uses lighter ASK21 wear, and cleans up registration',async()=>{
 const model=await scene(0),registered=new Set(),reflection=new THREE.CubeTexture();
 const api=prepareArcus(model,{createCanopy:m=>bindArcusCanopy(m,{reflection,onInterior:mat=>{registered.add(mat);return()=>registered.delete(mat);}})});
 const glass=api.canopy;assert(glass.panes.length>=2);assert.equal(registered.size,1);
 assert.equal(glass.exterior.side,THREE.FrontSide);assert.equal(glass.exterior.forceSinglePass,false);
 glass.setOpen(true);assert.equal(glass.exterior.side,THREE.DoubleSide);
 glass.setOpen(false);assert.equal(glass.exterior.side,THREE.FrontSide);
 assert.equal(glass.interior.uniforms.uScratchStrength.value,.35);assert.equal(glass.interior.uniforms.uDirtStrength.value,.5);
 const morphs=glass.panes.filter(p=>p.mesh.morphTargetInfluences?.length);assert(morphs.length>=2);
 const original=morphs.map(({mesh})=>({mesh,positions:hash(mesh.geometry.attributes.position.array),morph:mesh.geometry.morphAttributes.position}));
 glass.setCockpit(true);api.controls.setWindow(1,1);api.controls.setWindow(2,1);
 for(const {mesh,positions,morph}of original){assert.equal(mesh.material,glass.interior);assert(mesh.morphTargetInfluences.some(v=>v>0));assert.equal(mesh.geometry.morphAttributes.position,morph);assert.equal(hash(mesh.geometry.attributes.position.array),positions);assert(mesh.geometry.hasAttribute('canopyEdgeDistance'));}
 glass.setCockpit(false);for(const {mesh}of glass.panes)assert.equal(mesh.material,glass.exterior);
 let disposed=0;glass.interior.addEventListener('dispose',()=>disposed++);api.dispose();api.dispose();assert.equal(disposed,1);assert.equal(registered.size,0);reflection.dispose();
});
async function scene(lod){const b=bytes(lod),loader=new GLTFLoader();loader.register(()=>({name:'GEOMETRY_ONLY_TEST',loadTexture:async()=>new THREE.Texture()}));return(await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
test('obsolete asynchronous LOD requests cannot replace a near view or duplicate resource loads',async()=>{
 let release,started;const waiting=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve);let loads=0;
 const runtime=await loadArcus({loadAsync:async url=>{const lod=Number(url.match(/lod(\d)/)[1]);if(lod===1){loads++;started();await gate;}return {scene:await scene(lod)};}});
 const a=runtime.selectLod(100),b=runtime.selectLod(100);await waiting;
 await runtime.selectLod(10);release();await Promise.all([a,b]);assert.equal(loads,1);assert.equal(runtime.currentLod,0);
 assert.equal(await runtime.selectLod(100),true);assert.equal(runtime.currentLod,1);assert.equal(loads,1);
 assert.equal([...runtime.levels.values()].filter(a=>a.model.visible).length,1);runtime.dispose();
});
test('close wing-flex uploads are bounded at 30Hz and stop completely when paused',async()=>{
 const runtime=await loadArcus({loadAsync:async()=>({scene:await scene(0)})});let uploads=0;
 const controls=runtime.levels.get(0).controls,original=controls.setWingFlex.bind(controls);controls.setWingFlex=(...args)=>{uploads++;return original(...args);};
 for(let i=0;i<120;i++){runtime.update({},1/60);runtime.updateFlex(i<60?3:-1,1/60);}
 assert(uploads>=20&&uploads<=61);const before=runtime.flexMetres,n=uploads;
 for(let i=0;i<60;i++)runtime.updateFlex(5,0);
 assert.equal(runtime.flexMetres,before);assert.equal(uploads,n);runtime.dispose();
});
test('Arcus lettering gets selective anisotropy without exceeding hardware capability or raising other map budgets',async()=>{
 for(const capability of [4,16]){
  const api=prepareArcus(await scene(0),{anisotropy:capability});let decals=0,otherMaps=0;
  api.model.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(/^LOD\d decal \| LIVERY_/.test(m.name)&&m.map){assert.equal(m.map.anisotropy,capability);decals++;}
   else if(m.map){assert(m.map.anisotropy<=Math.min(8,capability));otherMaps++;}
  }});assert(decals>0&&otherMaps>0);api.dispose();
 }
});
test('Arcus cap repair removes broad-face normal distortion without changing cap topology and survives flex/control return',async()=>{
 const model=await scene(0),caps=[];
 const defects=g=>{
  const p=g.attributes.position,n=g.attributes.normal,ix=g.index,a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),face=new THREE.Vector3(),normal=new THREE.Vector3();let wide=0,reversed=0;
  for(let i=0;i<ix.count;i+=3){a.fromBufferAttribute(p,ix.getX(i));b.fromBufferAttribute(p,ix.getX(i+1));c.fromBufferAttribute(p,ix.getX(i+2));face.subVectors(b,a).cross(c.sub(a)).normalize();for(let k=0;k<3;k++){const dot=face.dot(normal.fromBufferAttribute(n,ix.getX(i+k)));if(dot<.8)wide++;if(dot<0)reversed++;}}
  return {wide,reversed};
 };
 model.traverse(o=>{if(/^AIRBRAKE_[LR]_CAP$/.test(o.name))caps.push({o,before:defects(o.geometry),p:hash(o.geometry.attributes.position.array),index:hash(o.geometry.index.array),uv:hash(o.geometry.attributes.uv.array)});});
 assert.equal(caps.length,2);const api=prepareArcus(model);
 for(const c of caps){const after=defects(c.o.geometry);assert.equal(after.reversed,0);assert(after.wide<c.before.wide*.1);assert.equal(hash(c.o.geometry.attributes.position.array),c.p);assert.equal(hash(c.o.geometry.index.array),c.index);assert.equal(hash(c.o.geometry.attributes.uv.array),c.uv);c.neutral=hash(c.o.geometry.attributes.normal.array);}
 for(const t of [0,.25,.5,1]){api.controls.setAirbrakes(t);api.controls.setWingFlex(.5,.7);}
 api.controls.setAirbrakes(0);api.controls.setWingFlex(0,0);
 for(const c of caps)assert.equal(hash(c.o.geometry.attributes.normal.array),c.neutral);api.dispose();
});
test('Arcus instrument lenses remain depth-tested in the aircraft pass, outside canopy compositing in every LOD',async()=>{
 for(const lod of [0,1,2]){
  const api=prepareArcus(await scene(lod),{lod});let lenses=0;
  // Match the host layer setup: aircraft first, then registered canopy glass.
  api.model.traverse(o=>o.layers.set(1));for(const pane of api.glass)pane.layers.set(2);
  api.model.traverse(o=>{
   if(!o.isMesh)return;
   const materials=Array.isArray(o.material)?o.material:[o.material];
   if(!materials.some(m=>/^Instrument cover \| optical glass/.test(m.name)))return;
   lenses++;assert(o.userData.glass);assert(o.userData.arcusInstrumentLens);
   assert(!o.userData.arcusAuthoredGlass);assert(!api.glass.includes(o));
   assert.equal(o.layers.mask,1<<1);
   for(const m of materials){assert(m.depthTest);assert(!m.depthWrite);}
  });
  if(lod<2)assert(lenses>0); // Distant LOD deliberately omits instrument lenses.
  assert(api.glass.length>0);api.dispose();
 }
});
test('Arcus canopy face ordering follows open/closed commands across LOD transitions',async()=>{
 const runtime=await loadArcus({loadAsync:async url=>({scene:await scene(Number(url.match(/lod(\d)/)[1]))})},{createCanopy:m=>bindArcusCanopy(m,{reflection:null})});
 const side=()=>runtime.levels.get(runtime.currentLod).canopy.exterior.side;
 assert.equal(side(),THREE.FrontSide);
 runtime.update({canopy:1});assert.equal(side(),THREE.DoubleSide);
 for(const distance of [90,300,10]){await runtime.selectLod(distance);assert.equal(side(),THREE.DoubleSide);assert.equal(runtime.levels.get(runtime.currentLod).canopy.exterior.forceSinglePass,false);}
 runtime.update({canopy:0});assert.equal(side(),THREE.FrontSide);
 for(const distance of [90,300,10]){await runtime.selectLod(distance);assert.equal(side(),THREE.FrontSide);}
 runtime.dispose();
});
test('Arcus all LODs: budgets, axes, references, no pilot, authored geometry, full control travel and neutral return',async()=>{
 for(const[lod,count]of [99819,85829,40651].entries()){
  const m=await scene(lod),before=[];m.traverse(o=>{if(o.isMesh)before.push({o,position:hash(o.geometry.attributes.position.array),normal:hash(o.geometry.attributes.normal.array),uv:o.geometry.attributes.uv&&hash(o.geometry.attributes.uv.array),material:o.material});assert(!/rocketbox|male_adult|pilot_body|pilot_head/i.test(o.name));});
  const api=prepareArcus(m,{lod});assert.equal(api.triangles,count);if(!lod)assert(count<100000);
  assert(m.getObjectByName('PHYSICS_CG').getWorldPosition(new THREE.Vector3()).length()<1e-6);
  const box=new THREE.Box3().setFromObject(m),size=box.getSize(new THREE.Vector3());assert(Math.abs(size.z-8.73)<.08);assert(size.x>19.9&&size.x<20.5);
  assert(api.getPilotEye(0).z>api.getPilotEye(1).z,'Front eye towards +Z nose');
  for(const b of before)if(b.o.userData.arcusCapNormals)b.repairedNormal=hash(b.o.geometry.attributes.normal.array);
  const neutral=new Map();m.traverse(o=>neutral.set(o,{q:o.quaternion.clone(),p:o.position.clone()}));const c=api.controls;
  for(let i=0;i<=20;i++){const t=i/20,v=2*t-1;c.setAilerons(v);c.setElevator(v);c.setRudder(v);c.setFlaps(v);c.setAirbrakes(t);c.setGear(t);c.setCanopy(t);c.setCanopyLock(t);c.setWindow(1,t);c.setWindow(2,1-t);c.setTrim(v);c.setTowRelease(t);c.setVentilation(t);c.setPedalAdjustment(v,-v);api.wheelBrake(t);c.setWingFlex(t*1.55-.35,1.2-t*1.55);m.traverse(o=>assert([...o.position,...o.quaternion,...o.scale].every(Number.isFinite)));}
  c.setAilerons(0);c.setElevator(0);c.setRudder(0);c.setFlaps(0);c.setAirbrakes(0);c.setGear(0);c.setCanopy(0);c.setCanopyLock(0);c.setWindow(1,0);c.setWindow(2,0);c.setTrim(0);c.setTowRelease(0);c.setVentilation(0);c.setPedalAdjustment(0,0);api.wheelBrake(0);c.setWingFlex(0,0);
  for(const b of before){assert.equal(hash(b.o.geometry.attributes.position.array),b.position,'Neutral vertex return '+b.o.name);assert.equal(hash(b.o.geometry.attributes.normal.array),b.repairedNormal??b.normal);if(b.uv)assert.equal(hash(b.o.geometry.attributes.uv.array),b.uv);assert.equal(b.o.material,b.material);}
  for(const[o,r]of neutral){assert(o.position.distanceTo(r.p)<1e-6,o.name);assert(Math.hypot(...o.quaternion.toArray().map((v,i)=>v-r.q.toArray()[i]))<1e-6,o.name);}
  const g=before[0].o.geometry;let freed=0;g.addEventListener('dispose',()=>freed++);api.dispose();api.dispose();assert.equal(freed,1);
 }
});
test('Arcus runtime LOD switches preserve controls and gear inversion, both pilot eyes and disposal',async()=>{
 const loader={loadAsync:async url=>({scene:await scene(Number(url.match(/lod(\d)/)[1]))})};
 const api=await loadArcus(loader);assert.equal(api.currentLod,0);assert.equal(api.levels.get(0).controls.cockpitState.needles,10);
 api.update({gear:0,airbrake:1,aileron:.5,frontWindow:1,lighting:.5},.1);api.updateFlex(2,.1);
 const down=api.levels.get(0).model.getObjectByName('GEAR_PIVOT').quaternion.clone();
 assert(Math.abs(api.state.gear)<1e-6);await api.selectLod(100);assert.equal(api.currentLod,1);await api.selectLod(900);assert.equal(api.currentLod,2);await api.selectLod(900,true);assert.equal(api.currentLod,0);
 assert(api.levels.get(0).model.getObjectByName('GEAR_PIVOT').quaternion.angleTo(down)<1e-6);
 const front=api.getPilotEye().clone();api.setSeat(1);assert(api.getPilotEye().z<front.z);assert.equal([...api.levels.values()].filter(a=>a.model.visible).length,1);api.dispose();api.dispose();
});
test('Arcus gear sequencing: helper retracts wheel before closing doors and reverses that sequence',async()=>{
 const m=await scene(0),api=prepareArcus(m),c=api.controls,wheel=m.getObjectByName('GEAR_PIVOT'),door=m.getObjectByName('GEAR_DOOR_L_HINGE');
 const w0=wheel.quaternion.clone(),d0=door.quaternion.clone();c.setGear(.9);const w1=wheel.quaternion.clone();assert(w0.angleTo(w1)>1.9);assert(door.quaternion.angleTo(d0)<1e-7);c.setGear(1);assert(wheel.quaternion.angleTo(w1)<1e-7);assert(door.quaternion.angleTo(d0)>1.7);c.setGear(.9);assert(door.quaternion.angleTo(d0)<1e-7);c.setGear(0);assert(wheel.quaternion.angleTo(w0)<1e-7);api.dispose();
});
test('Arcus disposal does not dispose the host-owned reflection map',async()=>{
 const reflection=new THREE.CubeTexture();let count=0;reflection.addEventListener('dispose',()=>count++);const a=prepareArcus(await scene(0),{reflection});a.dispose();assert.equal(count,0);reflection.dispose();assert.equal(count,1);
});
test('Arcus cockpit sticks follow pilot right/aft inputs without reversing the flight surfaces',async()=>{
 const api=await loadArcus({loadAsync:async()=>({scene:await scene(0)})});
 try{
  const a=api.levels.get(0),m=a.model,sticks=[];m.traverse(o=>{if(/^(FRONT|REAR) \| STICK$/.test(o.userData.simulator_node_name??o.name))sticks.push(o);});assert.equal(sticks.length,2);
  const tip=o=>o.localToWorld(new THREE.Vector3(0,.3,0));
  api.update({aileron:0,elevator:0});const neutral=sticks.map(tip);
  for(const v of [-1,1]){
   api.update({aileron:v,elevator:0});sticks.forEach((o,i)=>assert((tip(o).x-neutral[i].x)*v<0,'Right input moves grip to pilot right (-X when looking +Z)'));
   const wing=m.getObjectByName('AILERON_OUTER_R').quaternion.clone();a.controls.setAilerons(v);assert(m.getObjectByName('AILERON_OUTER_R').quaternion.angleTo(wing)<1e-6,'Original aileron animation retained');
   api.update({aileron:0,elevator:v});sticks.forEach((o,i)=>assert((tip(o).z-neutral[i].z)*v<0,'Aft demand moves grip aft'));
   const elevator=m.getObjectByName('ELEVATOR_R').quaternion.clone();a.controls.setElevator(v);assert(m.getObjectByName('ELEVATOR_R').quaternion.angleTo(elevator)<1e-6,'Original elevator animation retained');
  }
  api.update({aileron:0,elevator:0});sticks.forEach((o,i)=>assert(tip(o).distanceTo(neutral[i])<1e-7));
 }finally{api.dispose();}
});
test('Arcus shares the ASK21 surface tile, keeps live dial artwork and frees detached source maps',async()=>{
 const m=await scene(0),panels=new Set(),dials=[];let originalNormal;
 m.traverse(o=>{for(const mat of Array.isArray(o.material)?o.material:[o.material]){
  if(!mat)continue;if(/^Panel \| graphite|^Coaming \|/.test(mat.name)){panels.add(mat);originalNormal??=mat.normalMap;}
  if(/^Dial artwork \|/.test(mat.name))dials.push({mat,map:mat.map,emissive:mat.emissiveIntensity});
 }});
 let released=0;originalNormal.addEventListener('dispose',()=>released++);
 const a=prepareArcus(m);assert(a.finishCounts.panels>=3);assert(a.finishCounts.coamings>=1);assert(a.finishCounts.bezels>=1);assert(a.finishCounts.lenses>=1);
 const tiles=new Set();for(const mat of panels){const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};mat.onBeforeCompile(s);assert(s.uniforms.uAskVinyl.value instanceof CockpitTile);tiles.add(s.uniforms.uAskVinyl.value);}
 assert.equal(tiles.size,1,'One shared static tile, not per-gauge textures');
 for(const d of dials){assert.equal(d.mat.map,d.map);assert.equal(d.mat.emissiveIntensity,d.emissive);}
 a.dispose();assert.equal(released,1,'Detached original normal maps still disposed exactly once');
});
