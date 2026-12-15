import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import * as THREE from 'three';import {GLTFLoader}from 'three/addons/loaders/GLTFLoader.js';import {prepareArcus}from '../src/aircraft/arcus/arcus-s-aircraft.js';import {createArcusCockpitAssets}from '../src/aircraft/arcus/arcus-cockpit-assets.js';
const hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
async function scene(name){const b=fs.readFileSync(new URL('../public/models/arcus-s/'+name,import.meta.url)),l=new GLTFLoader();l.register(()=>({name:'TEST',loadTexture:async()=>new THREE.Texture()}));return(await l.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
async function runtime(enabled){const assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),new THREE.Texture()),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets,asiReference:enabled});return{api,dispose(){api.dispose();assets.dispose();}};}
test('both instrument panels, control mounts and stem collars retain calibration, bounds and exterior geometry below 100k',async()=>{
 const a=await runtime(false),b=await runtime(true),old=new Map(),counts={},paint=new Set();a.api.model.traverse(o=>{if(o.isMesh)old.set(o.name,o);});assert.equal(b.api.triangles,99737);
 b.api.model.traverse(o=>{if(!o.isMesh)return;const previous=old.get(o.name);assert(previous);assert(o.position.equals(previous.position));assert(o.quaternion.equals(previous.quaternion));const role=o.userData.arcusInstrumentRole;
  if(o.userData.arcusShellRole){
   assert(o.geometry.attributes.uv2||o.userData.arcusShellRole==='retired'||o.userData.arcusShellRole==='sill');
   if(o.userData.arcusShellRole==='panel-coaming'){
    const p=o.geometry.attributes.position,before=previous.geometry.attributes.position;
    assert.equal(p.count,before.count);for(let i=0;i<p.count;i++){assert(Math.abs(p.getX(i)-before.getX(i))<.0008);assert(Math.abs(p.getY(i)-before.getY(i))<.0005);}
    for(const key of Object.keys(previous.geometry.attributes).filter(k=>/^uv\d*$/.test(k)))assert.equal(hash(o.geometry.attributes[key].array),hash(previous.geometry.attributes[key].array));
    o.geometry.computeBoundingBox();previous.geometry.computeBoundingBox();const span=g=>g.boundingBox.max.z-g.boundingBox.min.z;
    assert(span(o.geometry)/span(previous.geometry)>1.7&&span(o.geometry)/span(previous.geometry)<=2.001);
   }return;
  }
  if(o.userData.arcusRoundedControlFitting){
   for(const key of Object.keys(previous.geometry.attributes).filter(k=>/^uv\d*$/.test(k)))assert(o.geometry.attributes[key]);assert.notEqual(hash(o.geometry.attributes.position.array),hash(previous.geometry.attributes.position.array));
   o.geometry.computeBoundingBox();previous.geometry.computeBoundingBox();assert(o.geometry.boundingBox.min.distanceTo(previous.geometry.boundingBox.min)<1e-7,JSON.stringify({name:o.name,old:previous.geometry.boundingBox,new:o.geometry.boundingBox}));assert(o.geometry.boundingBox.max.distanceTo(previous.geometry.boundingBox.max)<1e-7);
   for(const attribute of Object.values(o.geometry.attributes))assert([...attribute.array].every(Number.isFinite));assert.equal(o.material.aoMap?.channel,previous.material.aoMap?.channel);return;
  }
  if(o.userData.arcusErgonomicHandle){assert.equal(o.geometry.attributes.position.count,previous.geometry.attributes.position.count);const p=o.geometry.attributes.position,q=previous.geometry.attributes.position;for(let i=0;i<p.count;i++){assert(Math.abs(p.getX(i)-q.getX(i))<.0013);assert(Math.abs(p.getY(i)-q.getY(i))<.0011);assert.equal(p.getZ(i),q.getZ(i));}return;}
  if(o.userData.arcusSolidPlacards){assert(o.geometry.attributes.arcusPlacardProfile);assert(o.geometry.attributes.uv);return;}
  if(!role){assert.equal(hash(o.geometry.attributes.position.array),hash(previous.geometry.attributes.position.array),o.name);assert.equal(hash(o.geometry.attributes.normal.array),hash(previous.geometry.attributes.normal.array),o.name);return;}
  counts[role]=(counts[role]??0)+1;
  if(role==='case'||role==='glass'){const ids=new Set();const data=o.geometry.attributes.arcusInstrumentData;for(let i=0;i<data.count;i++){ids.add(data.getW(i));assert(Number.isFinite(data.getX(i)));assert(Number.isFinite(data.getY(i)));}assert.equal(ids.size,7);}
  if(role==='case'){
   const p=o.geometry.attributes.position,n=o.geometry.attributes.normal,shared=new Map();
   // Adjacent profile bands must share normals: a hard annulus seam made the
   // previous case look like a flat washer. Check the actual runtime geometry.
   for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>x.toFixed(6)).join(','),no=new THREE.Vector3().fromBufferAttribute(n,i);
    assert(Math.abs(no.length()-1)<1e-6);if(shared.has(key))assert(no.distanceTo(shared.get(key))<1e-5);else shared.set(key,no);
   }
   const data=o.geometry.attributes.arcusInstrumentData;
   for(let i=0;i<p.count;i++)if(data.getZ(i)===2)assert(Math.hypot(data.getX(i),data.getY(i))<=1.00201,'rolled lip stays narrower than the previous flat annulus');
  }
  const s={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};o.material.onBeforeCompile(s);assert(!s.fragmentShader.includes('uTime'));
  if(role==='panel'){paint.add(s.uniforms.uAsiPowderPaint.value);assert(s.fragmentShader.includes('paintMacro'));assert(s.fragmentShader.includes('asiPaintWeight=1.'));assert.equal(o.material.aoMap.channel,2);assert(s.fragmentShader.includes('if(asiPaintRadius<paintGauge.z*.928)discard'));}
  if(role==='glass'){assert(o.material.depthTest&&!o.material.depthWrite);assert.equal(o.material.side,THREE.FrontSide);assert.equal(o.material.clearcoat,0);assert(s.fragmentShader.includes('reflectedLight.directSpecular+instLensIndirect'));}
 });
 assert.deepEqual(counts,{panel:4,case:2,knobs:2,fasteners:2,glass:2,dial:14,pointer:10,lcd:2,'switch-metal':2,'switch-tip':2});assert.equal(paint.size,1);let released=0;[...paint][0].addEventListener('dispose',()=>released++);a.dispose();b.dispose();assert.equal(released,1);
});
test('all ten needles keep calibration and both LCD overlays remain behind the lenses and ahead of the dials',async()=>{
 const a=await runtime(false),b=await runtime(true),old=new Map();a.api.model.traverse(o=>{if(o.userData.instrument_kind)old.set(o.name,o);});
 for(const packet of [{iasKph:0,altitudeM:0,varioMps:-5,headingDeg:0},{iasKph:107,altitudeM:1474,varioMps:1.8,headingDeg:359.9},{iasKph:300,altitudeM:9987,varioMps:5,headingDeg:180}]){
  a.api.controls.setFlightData(packet);b.api.controls.setFlightData(packet);let n=0;b.api.model.traverse(o=>{if(!o.userData.instrument_kind)return;n++;assert(o.quaternion.angleTo(old.get(o.name).quaternion)<1e-7,o.name);});assert.equal(n,10);
 }
 for(const seat of [0,1]){let glass,lcd,dial;b.api.model.traverse(o=>{if(o.material?.userData.arcusInstrumentSeat!==seat)return;if(o.userData.arcusInstrumentRole==='glass')glass=o;if(o.userData.arcusInstrumentRole==='lcd')lcd=o;if(o.userData.arcusInstrumentRole==='dial'&&/\| VARIO DIAL$/.test(o.userData.simulator_node_name??''))dial=o;});
  const lb=new THREE.Box3().setFromObject(lcd),db=new THREE.Box3().setFromObject(dial),p=glass.geometry.attributes.position,d=glass.geometry.attributes.arcusInstrumentData;let glassMax=-Infinity;for(let i=0;i<p.count;i++)if(d.getW(i)===1)glassMax=Math.max(glassMax,p.getZ(i));glassMax+=glass.matrixWorld.elements[14];assert(glassMax<lb.min.z,JSON.stringify({seat,glassMax,lcd:lb.min.z,dial:db.min.z}));assert(lb.max.z<db.min.z);assert(db.min.z-glassMax>.009,'dial face has at least 9 mm of visible depth behind its cover');
  const mount=dial.material.userData.arcusInstrumentLayout[0].z+glass.matrixWorld.elements[14];
  assert(db.min.z>mount+.002,'dial is behind the dashboard mounting plane');assert(glassMax>mount-.007&&glassMax<mount-.005,'cover projects only about 6 mm from the panel');
 }
 a.dispose();b.dispose();
});
test('redrawn dial and checklist assets keep runtime dimensions and original displayed scale contract',()=>{
 for(const kind of ['asi','alt','vario','evario','compass','radio','nav']){const png=fs.readFileSync(new URL(`../public/textures/aircraft/arcus-s/dial-${kind}-v1.png`,import.meta.url));assert.equal(png.readUInt32BE(16),1024);assert.equal(png.readUInt32BE(20),1024);}
 const signs=fs.readFileSync(new URL('../public/textures/aircraft/arcus-s/cockpit-signs-v1.png',import.meta.url));assert.equal(signs.readUInt32BE(16),2048);assert.equal(signs.readUInt32BE(20),1024);
 const source=fs.readFileSync(new URL('../scripts/arcus-instrument-artwork.py',import.meta.url),'utf8');assert(source.includes('range(0,301,5)'));assert(source.includes('tick(-150+v'));assert(source.includes('tick(i*3.6'));assert(source.includes('tick(v*3'));assert(!source.includes("'FLIGHT INSTRUMENT'"));
});
test('analogue needles have solid hubs, physical thickness and contact shading following calibrated flight data',async()=>{
 const r=await runtime(true);let dial,needle,rear,glass;
 r.api.model.traverse(o=>{const n=o.userData.simulator_node_name??o.name;if(n==='FRONT | ASI DIAL')dial=o;if(n==='FRONT | ASI_NEEDLE')needle=o;if(n==='REAR | ASI_NEEDLE')rear=o;if(o.userData.arcusInstrumentRole==='glass'&&o.material.userData.arcusInstrumentSeat===0)glass=o;});
 assert(needle.geometry.userData.arcusAsiContact);const pointerShader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};needle.material.onBeforeCompile(pointerShader);assert(pointerShader.fragmentShader.includes('totalEmissiveRadiance*=(1.-vAsiHub)*asiNeedleFace*.18'));assert(pointerShader.vertexShader.includes('vAsiHub=arcusAsiProfile'));assert.notEqual(needle.material.customProgramCacheKey(),rear.material.customProgramCacheKey());
 const other=[];r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='pointer'&&o!==needle&&o.material.userData.arcusInstrumentSeat===0)other.push(o);});assert(other.every(o=>o.material.customProgramCacheKey()!==needle.material.customProgramCacheKey()));assert(rear.geometry.userData.arcusAsiContact);
 assert.equal(needle.geometry.attributes.position.count/3,rear.geometry.attributes.position.count/3);
 assert(r.api.triangles+36<100000,'including live yaw-string geometry');
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};dial.material.onBeforeCompile(shader);
 assert(shader.uniforms.uAsiNeedleTip);const tips=[],centres=[];
 for(const iasKph of [60,120,220]){r.api.controls.setFlightData({iasKph});r.api.model.updateMatrixWorld(true);dial.onBeforeRender();tips.push(shader.uniforms.uAsiNeedleTip.value.clone());centres.push(shader.uniforms.uAsiNeedleCentre.value.clone());}
 assert(tips[0].distanceTo(tips[1])>.005);assert(tips[1].distanceTo(tips[2])>.005);assert(centres[0].distanceTo(centres[2])<1e-6,'hub stays fixed as needle rotates');
 assert(Math.abs(tips[0].distanceTo(centres[0])-tips[2].distanceTo(centres[2]))<1e-6);
 const p=needle.geometry.attributes.position,roles=needle.geometry.attributes.arcusAsiProfile;let min=Infinity,max=-Infinity;
 for(let i=0;i<p.count;i++)if(roles.getX(i)===0){min=Math.min(min,p.getZ(i));max=Math.max(max,p.getZ(i));}assert(Math.abs(max-min-.00065)<1e-6);
 const s={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};glass.material.onBeforeCompile(s);assert(s.fragmentShader.includes('asiOpticalFilter'));assert.equal(glass.material.envMapIntensity,1.2);
 r.dispose();
});
test('ASI optics preserve mounting contacts, rear profiles and all accepted glass geometry',async()=>{
 const r=await runtime(true),baseline=JSON.parse(fs.readFileSync(new URL('./fixtures/arcus-glass-seat-v28.json',import.meta.url),'utf8'));
 r.api.model.traverse(o=>{
  if(o.userData.arcusInstrumentRole==='glass'){
   const seat=o.material.userData.arcusInstrumentSeat,b=baseline.find(x=>x.seat===seat),shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};o.material.onBeforeCompile(shader);
   assert.equal(hash(o.geometry.attributes.position.array),b.position);assert.equal(hash(o.geometry.attributes.normal.array),b.normal);assert.equal(crypto.createHash('sha256').update(shader.vertexShader).digest('hex'),b.vertex);assert.equal(crypto.createHash('sha256').update(shader.fragmentShader).digest('hex'),b.fragment);assert.equal(o.material.ior,b.ior);assert.equal(o.material.envMapIntensity,b.environment);
  }
  if(o.userData.arcusInstrumentRole!=='case')return;
  const seat=o.material.userData.arcusInstrumentSeat,p=o.geometry.attributes.position,d=o.geometry.attributes.arcusInstrumentData,gauges=o.material.userData.arcusInstrumentLayout;
  for(const g of gauges){const radii=[];let mount=0;for(let i=0;i<p.count;i++)if(d.getW(i)===g.id){const radius=Math.hypot(d.getX(i),d.getY(i));if(d.getZ(i)===2)radii.push(radius);mount=Math.max(mount,radius);}
   assert(Math.abs(mount-1.045)<1e-5,'mounting foot and baked contact radius retained');const lipWidth=(Math.max(...radii)-Math.min(...radii))*g.r;
   if(seat===0)assert(lipWidth<g.r*.0401,'front lip is at least 23% narrower than the previous .052-radius annulus');else assert(Math.abs(lipWidth-g.r*.052)<1e-6,'rear profile is untouched');
  }
 });assert.equal(r.api.triangles,99737);r.dispose();
});
test('all analogue dials project soft needle shadows from the real sun and fade them behind the panel',async()=>{
 const {projectArcusNeedleShadow}=await import('../src/aircraft/arcus/arcus-asi-depth.js');
 const r=await runtime(true),scene=new THREE.Scene(),sun=new THREE.DirectionalLight(0xffffff,2);sun.userData.foregroundShadowLight=true;sun.position.set(3,4,-5);const fill=new THREE.DirectionalLight(0xffffff,0);scene.add(sun,sun.target,fill,r.api.model);scene.updateMatrixWorld(true);
 const bound=[];r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole!=='dial')return;const s={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};o.material.onBeforeCompile(s);if(!s.uniforms.uGaugeNeedleStart)return;bound.push({o,s});});assert.equal(bound.length,8);
 for(const {o,s}of bound){o.onBeforeRender(null,scene);assert(s.uniforms.uGaugeSunValid.value>.99);const starts=s.uniforms.uGaugeNeedleStart.value,shadows=s.uniforms.uGaugeShadowStart.value;assert.equal(starts.length,/ALTIMETER/.test(o.userData.simulator_node_name)?2:1);for(let i=0;i<starts.length;i++){assert(shadows[i].distanceTo(starts[i])>.003);assert(Math.abs(shadows[i].z-o.geometry.attributes.position.getZ(0))<1e-8);assert(shadows[i].toArray().every(Number.isFinite));}}
 const glasses=[];r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass')glasses.push(o);});
 for(const {o:dial}of bound){const label=dial.userData.simulator_node_name,seat=dial.material.userData.arcusInstrumentSeat,glass=glasses.find(g=>g.material.userData.arcusInstrumentSeat===seat),dialBox=new THREE.Box3().setFromObject(dial),glassBox=new THREE.Box3().setFromObject(glass);r.api.model.traverse(pointer=>{if(pointer.userData.arcusInstrumentRole!=='pointer')return;const key=(pointer.userData.simulator_node_name??'').replace('_THOUSANDS_NEEDLE',' DIAL').replace('_NEEDLE',' DIAL');if(key!==label)return;const box=new THREE.Box3().setFromObject(pointer);assert(dialBox.min.z-box.max.z>.0035,'physical needle is separated from dial face');assert(box.min.z-glassBox.max.z>.002,'needle and hub stay behind the unchanged glass');});}
 const first=bound[0],before=first.s.uniforms.uGaugeShadowStart.value[0].clone();sun.position.x=-3;scene.updateMatrixWorld(true);first.o.onBeforeRender(null,scene);assert(first.s.uniforms.uGaugeShadowStart.value[0].distanceTo(before)>.002,'shadow direction follows the sun without moving the needle');
 sun.position.z=5;scene.updateMatrixWorld(true);for(const {o,s}of bound){o.onBeforeRender(null,scene);assert.equal(s.uniforms.uGaugeSunValid.value,0);}
 sun.position.z=-5;sun.intensity=.01;fill.intensity=2;scene.updateMatrixWorld(true);first.o.onBeforeRender(null,scene);assert(first.s.uniforms.uGaugeSunValid.value<.01,'diffuse fill remains when direct sun is weak');
 assert.equal(projectArcusNeedleShadow(new THREE.Vector3(0,0,-.004),0,new THREE.Vector3(0,0,1)),null);
 const projected=projectArcusNeedleShadow(new THREE.Vector3(0,0,-.004),0,new THREE.Vector3(1,0,-1).normalize());assert(projected.distanceTo(new THREE.Vector3(-.004,0,0))<1e-10);
 // Dial perimeters remain hidden behind the instrument apertures after safe
 // reduction of unseen fan triangles to fund the physical needle hubs.
 for(const {o}of bound){assert.equal(o.geometry.attributes.position.count/3,32);const g=o.material.userData.arcusInstrumentLayout.find(g=>g.kind===(o.userData.simulator_node_name??'').split(' | ')[1]?.replace(' DIAL',''));assert(g);const p=o.geometry.attributes.position;let max=0;for(let i=0;i<p.count;i++)max=Math.max(max,Math.hypot(p.getX(i)-g.x,p.getY(i)-g.y));assert(max*Math.cos(Math.PI/32)>g.r*.925+.0005);}
 r.dispose();
});

test('left toggle pair stays inward of the rim with unchanged spacing, travel depth and mesh budget',async()=>{
 const {buildArcusPanelSwitches}=await import('../src/aircraft/arcus/arcus-panel-hardware.js');
 for(const seat of [0,1])for(const tips of [false,true]){
  const g=buildArcusPanelSwitches(seat,tips);g.computeBoundingBox();const p=g.attributes.position;
  assert(g.boundingBox.max.x<.210,'outer toggle is inset from the old .2212 m extent');
  const centres=[.180,.204],occupied=[0,0];for(let i=0;i<p.count;i++){
   const index=Math.abs(p.getX(i)-centres[0])<Math.abs(p.getX(i)-centres[1])?0:1;occupied[index]++;
   assert(Math.abs(p.getX(i)-centres[index])<=.005201);
   assert(Math.abs(p.getZ(i)-(seat?1.504:2.834))<.015);
  }assert(occupied.every(n=>n>0));g.dispose();
 }
});
