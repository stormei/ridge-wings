import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');


import {prepareArcus} from '../src/aircraft/arcus/arcus-s-aircraft.js';
import {createArcusCockpitAssets} from '../src/aircraft/arcus/arcus-cockpit-assets.js';
const scene=fixture.arcusScene;
test('cockpit patch stays below 100k, preserves control pivots and leaves canopy/exterior geometry intact',async()=>{
 const model=await scene('arcus-s-lod0.glb'),contact=fixture.texture(),patch=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),contact);
 const originals=new Map();model.traverse(o=>{if(!o.isMesh)return;o.geometry.computeBoundingBox();originals.set(o,{geometry:o.geometry,positionHash:hash(o.geometry.attributes.position.array),box:o.geometry.boundingBox,position:o.position.clone(),quaternion:o.quaternion.clone()});});
 const api=prepareArcus(model,{cockpitAssets:patch,asiReference:false});assert.equal(api.triangles,99987);let changed=0,receivers=0;
 model.traverse(o=>{if(!o.isMesh)return;const old=originals.get(o);
  assert(o.position.equals(old.position));assert(o.quaternion.equals(old.quaternion));
  if(!o.userData.arcusCockpitRefined){if(/CANOPY|FUSELAGE|DIAL|NEEDLE/.test(o.userData.simulator_node_name??o.name))assert.equal(hash(o.geometry.attributes.position.array),old.positionHash,o.name);return;}
  changed++;o.geometry.computeBoundingBox();const box=o.geometry.boundingBox;
  assert(Vector3.Distance(box.min,old.box.min)<.002,o.name);assert(Vector3.Distance(box.max,old.box.max)<.002,o.name);
  assert(!/CANOPY|NEEDLE|DIAL|FUSELAGE|WING_/.test(o.userData.simulator_node_name??o.name));
  if(o.userData.arcusContact){receivers++;assert.equal(o.material.aoMap,contact);assert(o.geometry.attributes.uv2);for(const v of o.geometry.attributes.uv2.array)assert(Number.isFinite(v)&&v>=-.00001&&v<=1.00001);}
 });
 assert.equal(changed,45);assert.equal(receivers,33);assert.equal(contact.channel,2);assert.equal(contact.gammaSpace,false);assert.equal(contact.flipY,false);
 for(const v of [-1,0,1]){api.controls.setFlaps(v);api.controls.setTrim(v);api.controls.setAilerons(v);api.controls.setElevator(v);api.controls.setRudder(v);api.setSticks(v,v);}
 for(const v of [0,.25,.5,1]){api.controls.setAirbrakes(v);api.controls.setGear(v);api.controls.setCanopy(v);api.controls.setWindow(1,v);api.controls.setWindow(2,v);}
 model.traverse(o=>{assert(o.quaternion.asArray().every(Number.isFinite));});
 let disposed=0;fixture.watchDisposal(contact,()=>disposed++);api.dispose();assert.equal(disposed,0);patch.dispose();patch.dispose();assert.equal(disposed,1);
});
test('same-size dial textures retain physical filtering and are owned once across both seats',async()=>{
 const artwork=new Map(['asi','alt','vario','evario'].map(k=>[k,fixture.texture()])),contact=fixture.texture();
 const patch=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),contact,artwork),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:patch,anisotropy:4});let n=0,disposed=0;
 for(const [kind,t]of artwork){fixture.watchDisposal(t,()=>disposed++);assert.equal(t.gammaSpace,true);assert.equal(t.samplingMode,Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);assert.equal(t.flipY,false);
  const png=fs.readFileSync(new URL(`../public/textures/aircraft/arcus-s/dial-${kind}-v1.png`,import.meta.url));assert.equal(png.readUInt32BE(16),1024);assert.equal(png.readUInt32BE(20),1024);
 }
 api.model.traverse(o=>{if(!o.isMesh)return;const kind=o.material.name.match(/^Dial artwork \| (asi|alt|vario|evario)(?:\.|$)/)?.[1];if(kind){n++;assert.equal(o.material.map,artwork.get(kind));assert.equal(o.material.map.anisotropy,4);}});
 assert.equal(n,10);api.dispose();assert.equal(disposed,0);patch.dispose();assert.equal(disposed,4);
});
test('front ASI artwork and matte finish are isolated from rear gauges and preserve optical settings',async()=>{
 const old=fixture.texture(),front=fixture.texture(),contact=fixture.texture(),artwork=new Map([['asi',old],['asi-front',front]]),assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),contact,artwork),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets});let frontDial,rearDial,lenses=0;
 api.model.traverse(o=>{const name=o.userData.simulator_node_name??o.name;if(name==='FRONT | ASI DIAL')frontDial=o;if(name==='REAR | ASI DIAL')rearDial=o;if(o.userData.arcusInstrumentRole==='glass'){lenses++;assert.equal(o.material.ior,1.52);assert.equal(o.material.envMapIntensity,1.2);assert.equal(o.material.clearcoat,0);assert(o.material.depthTest&&!o.material.depthWrite);}});
 assert.equal(frontDial.material.map,front);assert.equal(rearDial.material.map,old);assert.equal(frontDial.material.roughness,.84);assert.equal(frontDial.material.envMapIntensity,.08);assert.equal(lenses,2);assert.equal(api.triangles,99737);
 const png=fs.readFileSync(new URL('../public/textures/aircraft/arcus-s/dial-asi-front-v2.png',import.meta.url));assert.equal(png.readUInt32BE(16),1024);assert.equal(png.readUInt32BE(20),1024);
 const s={uniforms:{},vertexShader:fixture.vertexShader,fragmentShader:fixture.fragmentShader};frontDial.material.onBeforeCompile(s);assert(s.fragmentShader.includes('roughnessFactor=mix(.84,.74'));assert(s.uniforms.uAsiNeedleTip);
 let disposed=0;fixture.watchDisposal(front,()=>disposed++);api.dispose();assert.equal(disposed,0);assets.dispose();assert.equal(disposed,1);
});
test('analogue material family shares artwork between seats, keeps lighting values finite and releases maps once',async()=>{
 const artwork=new Map(['asi','alt','vario','evario'].map(kind=>[kind,fixture.texture()])),contact=fixture.texture(),assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),contact,artwork),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets});let dials=0,pointers=0;
 api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='panel'){assert.equal(o.material.aoMap,contact);assert.equal(o.material.aoMapIntensity,.82);}if(o.material?.userData.arcusAnalogueDial){dials++;const kind=o.material.name.match(/^Dial artwork \| (asi|alt|vario|evario)/)[1];assert.equal(o.material.map,artwork.get(kind));assert.equal(o.material.roughness,.84);}
  if(o.userData.arcusInstrumentRole==='pointer'){pointers++;assert.deepEqual(o.material.color.asArray(),[.72,.73,.68]);const crown=o.material.userData.arcusNeedleCrown;assert(crown.every(Number.isFinite));assert(Math.abs(Math.hypot(crown[2],crown[3])-1)<1e-10);const s={uniforms:{},vertexShader:fixture.vertexShader,fragmentShader:fixture.fragmentShader};o.material.onBeforeCompile(s);assert(s.uniforms.uNeedleCrown);assert(s.fragmentShader.includes('normal+normalize(vNeedleAcross)*needleCrown'));}
 });assert.equal(dials,8);assert.equal(pointers,10);assert.equal(api.triangles,99737);
 for(const kind of ['alt','vario','evario']){const png=fs.readFileSync(new URL(`../public/textures/aircraft/arcus-s/dial-${kind}-v2.png`,import.meta.url));assert.equal(png.readUInt32BE(16),1024);assert.equal(png.readUInt32BE(20),1024);}
 let released=0;for(const t of artwork.values())fixture.watchDisposal(t,()=>released++);api.dispose();assert.equal(released,0);assets.dispose();assert.equal(released,4);
});
