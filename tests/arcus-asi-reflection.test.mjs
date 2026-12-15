import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import * as T from 'three';import {GLTFLoader}from 'three/addons/loaders/GLTFLoader.js';
import {prepareArcus}from '../src/aircraft/arcus/arcus-s-aircraft.js';import {createArcusCockpitAssets}from '../src/aircraft/arcus/arcus-cockpit-assets.js';import {bakeArcusAsiReflection,isArcusAsiSurround,projectArcusAsiRay}from '../src/aircraft/arcus/arcus-asi-reflection.js';
async function scene(n){const b=fs.readFileSync(new URL('../public/models/arcus-s/'+n,import.meta.url)),l=new GLTFLoader();l.register(()=>({name:'TEST',loadTexture:async()=>new T.Texture()}));return(await l.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
const hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
async function runtime(reflection=null){const assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),new T.Texture()),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets,reflection});return{api,dispose(){api.dispose();assets.dispose();}};}
function renderer(){let target=null,alpha=.7,color=new T.Color(.1,.2,.3);const renders=[];return{renders,coordinateSystem:T.WebGLCoordinateSystem,xr:{enabled:true},shadowMap:{autoUpdate:true},autoClear:false,toneMapping:T.ACESFilmicToneMapping,getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearColor:c=>c.copy(color),getClearAlpha:()=>alpha,setClearColor(c,a){color=new T.Color(c);alpha=a;},setRenderTarget(t){target=t;},async compileAsync(){},render(s,c){renders.push({meshes:s.children.filter(o=>o.isMesh),near:c.near,far:c.far,target});}};}
test('one shared 128px capture supplies all seven front gauges without changing geometry, strength or rear lenses',async()=>{
 const r=await runtime(),before=[];let front,rear;
 r.api.model.traverse(o=>{if(!o.isMesh)return;before.push({o,g:o.geometry,m:o.material,p:hash(o.geometry.attributes.position.array),n:hash(o.geometry.attributes.normal.array)});if(o.userData.arcusInstrumentRole==='glass'){if(o.material.userData.arcusInstrumentSeat===0)front=o;else rear=o;}});
 assert(rear.material.userData.arcusAsiReflection);
 const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};front.material.onBeforeCompile(shader);assert(shader.fragmentShader.includes('if(uAsiLocalReady>.5)'));assert(!shader.fragmentShader.includes('vInstrumentData.w<.5'));
 const ids=new Set(),data=front.geometry.attributes.arcusInstrumentData;for(let i=0;i<data.count;i++)ids.add(data.getW(i));assert.deepEqual([...ids].sort(),[0,1,2,3,4,5,6]);assert.equal(front.material.envMapIntensity,1.2);assert.equal(rear.material.envMapIntensity,1.2);
 const rearShader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};rear.material.onBeforeCompile(rearShader);assert(rearShader.fragmentShader.includes('uAsiLocalReflection'));assert(shader.fragmentShader.includes('instLensIndirect=mix(instLensIndirect'));
 const rendererMock=renderer(),capture=await bakeArcusAsiReflection(rendererMock,r.api.model,[]);
 assert.equal(capture.target.width,128);assert.equal(capture.target.texture.type,T.HalfFloatType);assert.equal(rendererMock.renders.length,6);assert(capture.count>5&&capture.count<25);assert(capture.triangles<10000);assert.equal(r.api.triangles,99737);
 for(const frame of rendererMock.renders){assert.equal(frame.near,.002);assert.equal(frame.far,2.5);assert(frame.meshes.every(o=>o.material.isMeshLambertMaterial));
  const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader};frame.meshes[0].material.onBeforeCompile(shader);
  assert(shader.fragmentShader.includes('length(vAsiCapturePoint-uAsiCaptureEye)/2.5'));assert(shader.fragmentShader.includes('gl_FragColor.a=.25+.75*'));}
 for(const b of before){assert.equal(b.o.geometry,b.g);assert.equal(b.o.material,b.m);assert.equal(hash(b.g.attributes.position.array),b.p);assert.equal(hash(b.g.attributes.normal.array),b.n);}
 assert(rendererMock.xr.enabled&&rendererMock.shadowMap.autoUpdate);assert.equal(rendererMock.autoClear,false);assert.equal(rendererMock.toneMapping,T.ACESFilmicToneMapping);assert.equal(rendererMock.getRenderTarget(),null);assert.equal(rendererMock.getClearAlpha(),.7);
 const u=front.material.userData.arcusAsiReflection;assert.equal(u.texture.value,capture.target.texture);capture.setEnabled(false);assert.equal(u.ready.value,0);capture.setEnabled(true);assert.equal(u.ready.value,1);
 let disposed=0;capture.target.addEventListener('dispose',()=>disposed++);capture.dispose();capture.dispose();assert.equal(disposed,1);assert.equal(u.ready.value,0);assert.equal(u.texture.value,null);r.dispose();
});
test('capture never includes glazing and cancels before rendering if the flight unloaded during async preparation',async()=>{
 const r=await runtime(),mock=renderer();r.api.model.traverse(o=>{if(o.userData.glass)assert.equal(isArcusAsiSurround(o),false);});
 const result=await bakeArcusAsiReflection(mock,r.api.model,[],{isCancelled:()=>true});assert.equal(result,null);assert.equal(mock.renders.length,0);assert.equal(mock.xr.enabled,true);r.dispose();
});

test('radial projection keeps the central ray unchanged and places offset rays at the measured cockpit distance',()=>{
 const probe=new T.Vector3(0,.136,2.8278),r=new T.Vector3(.1,-.2,-1).normalize();
 assert(projectArcusAsiRay(probe,r,probe,.4).distanceTo(r)<1e-12);
 const origin=probe.clone().add(new T.Vector3(.035,.015,-.0005)),depth=.35,projected=projectArcusAsiRay(origin,r,probe,depth);
 const hit=probe.clone().addScaledVector(projected,depth),delta=hit.clone().sub(origin);
 assert(delta.clone().normalize().distanceTo(r)<1e-12);assert(Math.abs(hit.distanceTo(probe)-depth)<1e-12);
 assert(projected.distanceTo(r)>.05,'nearby reflected edges need a visible origin correction');
 const miss=projectArcusAsiRay(probe.clone().add(new T.Vector3(.04,0,0)),new T.Vector3(0,0,-1),probe,.001);assert(miss.equals(new T.Vector3(0,0,-1)),'filtered sky-edge depths must not generate invalid rays');
});

test('sunlight changes refresh at most one face per update, crossfade, then stop under steady lighting',async()=>{
 const r=await runtime(),mock=renderer(),sun=new T.DirectionalLight(0xffffff,2);sun.position.set(0,3,-2);sun.target.position.set(0,0,0);sun.updateMatrixWorld();sun.target.updateMatrixWorld();
 const capture=await bakeArcusAsiReflection(mock,r.api.model,[sun]);
 for(let t=0;t<2000;t+=16)capture.update(t);assert.equal(mock.renders.length,6,'steady lighting reuses the initial capture');
 sun.position.set(3,2,-1);sun.updateMatrixWorld();
 let lens;r.api.model.traverse(o=>{if(o.material?.userData.arcusAsiReflection&&o.material.userData.arcusInstrumentSeat===0)lens=o;});const uniform=lens.material.userData.arcusAsiReflection,oldTexture=uniform.texture.value;
 for(let i=0;i<6;i++){const before=mock.renders.length;capture.update(2200+i*16);assert.equal(mock.renders.length-before,1,'only one face may render per frame');if(i<5)assert.equal(uniform.texture.value,oldTexture,'partial cube is never visible');}
 assert.notEqual(uniform.texture.value,oldTexture);assert.equal(uniform.previous.value,oldTexture);
 assert.equal(capture.stats.bakes,2);assert.equal(capture.stats.faceRenders,12);assert.equal(capture.stats.blend,0);
 const u=mock.renders[0].meshes.length;assert(u>0);capture.update(2500);assert(capture.stats.blend>0&&capture.stats.blend<1);
 for(let t=2800;t<5000;t+=16)capture.update(t);assert.equal(capture.stats.blend,1);assert.equal(mock.renders.length,12);
 // Disabling for rear seat/open canopy suppresses all refresh work.
 capture.setEnabled(false);sun.intensity=.1;for(let t=5000;t<6000;t+=16)capture.update(t);assert.equal(mock.renders.length,12);
 capture.setEnabled(true);for(let i=0;i<6;i++)capture.update(6200+i*16);assert.equal(capture.stats.bakes,3);
 assert(mock.xr.enabled&&mock.shadowMap.autoUpdate);assert.equal(mock.autoClear,false);assert.equal(mock.getRenderTarget(),null);
 let released=0;const targets=new Set(mock.renders.map(f=>f.target));assert.equal(targets.size,2);for(const t of targets)t.addEventListener('dispose',()=>released++);capture.dispose();assert.equal(released,2);r.dispose();
});

test('relative sunlight responds to aircraft rotation but hemisphere direction ignores world translation',async()=>{
 const {asiLightingSnapshot,asiLightingChanged}=await import('../src/aircraft/arcus/arcus-asi-reflection.js');
 const lens=new T.Object3D(),sun=new T.DirectionalLight(0xffffff,2),hemi=new T.HemisphereLight(0xffffff,0x333333,.2);sun.position.set(0,5,-5);hemi.position.set(0,1,0);
 const first=asiLightingSnapshot(lens,[sun,hemi]);lens.position.set(10000,2000,-5000);
 const translated=asiLightingSnapshot(lens,[sun,hemi]);assert(first[1].direction.distanceTo(translated[1].direction)<1e-12);
 lens.rotation.y=Math.PI/3;assert(asiLightingChanged(first,asiLightingSnapshot(lens,[sun,hemi])));
});

test('failed lighting refresh retains the completed cube and restores the renderer',async()=>{
 const r=await runtime(),mock=renderer(),sun=new T.DirectionalLight(0xffffff,2);sun.position.set(0,4,-4);
 const capture=await bakeArcusAsiReflection(mock,r.api.model,[sun]);let lens;r.api.model.traverse(o=>{if(o.material?.userData.arcusAsiReflection&&o.material.userData.arcusInstrumentSeat===0)lens=o;});const old=lens.material.userData.arcusAsiReflection.texture.value;
 sun.position.set(5,4,0);mock.render=()=>{throw Error('capture failure');};assert.throws(()=>capture.update(2000),/capture failure/);
 assert.equal(lens.material.userData.arcusAsiReflection.texture.value,old);assert.equal(capture.stats.bakes,1);assert.equal(capture.update(4000),false);
 assert(mock.xr.enabled&&mock.shadowMap.autoUpdate);assert.equal(mock.getRenderTarget(),null);capture.dispose();r.dispose();
});

test('shared capture reprojection resolves a cockpit plane from every front instrument position',async()=>{
 const {arcusInstrumentLayout,ARCUS_INSTRUMENT_RECESS}=await import('../src/aircraft/arcus/arcus-instrument-finish.js');
 const layout=arcusInstrumentLayout(0),probe=new T.Vector3(layout[0].x,layout[0].y,layout[0].z-.0142+ARCUS_INSTRUMENT_RECESS),planeZ=probe.z-.7;
 for(const g of layout){
  const origin=new T.Vector3(g.x,g.y,g.z-.0142+ARCUS_INSTRUMENT_RECESS),ray=new T.Vector3(.15,.18,-1).normalize();let direction=ray.clone();
  for(let step=0;step<2;step++){const depth=(planeZ-probe.z)/direction.z;direction=projectArcusAsiRay(origin,ray,probe,depth);}
  const hit=probe.clone().addScaledVector(direction,(planeZ-probe.z)/direction.z),expected=origin.clone().addScaledVector(ray,(planeZ-origin.z)/ray.z);
  assert(hit.distanceTo(expected)<.006,`${g.kind}: off-axis plane reprojection error ${hit.distanceTo(expected)}`);
 }
});

test('Front analogue opening radiance borrows the existing sky cube with unchanged optical strength and correct texture orientation',async()=>{
 const cube=new T.CubeTexture();cube.isRenderTargetTexture=true;const r=await runtime(cube);let front,rear;
 r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass'){if(o.material.userData.arcusInstrumentSeat===0)front=o;else rear=o;}});
 const compile=m=>{const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s);return s;},s=compile(front.material);
 assert.equal(s.uniforms.uAsiSkyReflection.value,cube);assert.equal(s.uniforms.uAsiSkyReady.value,1);assert.equal(s.uniforms.uAsiSkyFlip.value,1);assert.equal(s.uniforms.uAsiSkyIntensity.value,1.2);assert.equal(front.material.ior,1.52);
 assert(s.fragmentShader.includes('if(uAsiSkyReady>.5&&instOccupancy<.999)'));assert(s.fragmentShader.includes('transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix)'));assert(s.fragmentShader.includes('instOpeningRadiance*(1.-instOccupancy)+cockpit.rgb*lensF'));
 assert.equal(compile(rear.material).uniforms.uAsiSkyReflection.value,cube);let disposed=0;cube.addEventListener('dispose',()=>disposed++);r.dispose();assert.equal(disposed,0,'borrowed sky capture remains owned by the game');cube.dispose();
});

test('normal pilot-eye centre reflection hits the seat, while upward canopy-opening rays stay unobstructed',async()=>{
 const r=await runtime();r.api.model.updateMatrixWorld(true);let lens;const surrounds=[];
 r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass'&&o.material.userData.arcusInstrumentSeat===0)lens=o;if(isArcusAsiSurround(o))surrounds.push(o);});
 const g=lens.material.userData.arcusInstrumentLayout[0],origin=new T.Vector3(g.x,g.y,g.z-.0142+.008).applyMatrix4(lens.matrixWorld),eye=r.api.model.getObjectByName('COCKPIT_CAMERA').getWorldPosition(new T.Vector3()),normal=new T.Vector3(0,0,-1).transformDirection(lens.matrixWorld),ray=origin.clone().sub(eye).normalize().reflect(normal),cast=new T.Raycaster(origin,ray,.002,2.5);
 const hit=cast.intersectObjects(surrounds,false)[0];assert(hit);assert(/cushion/i.test(hit.object.name),'do not invent a bright sky patch over a real reflected seat');
 cast.ray.direction.set(0,.75,-1).normalize().transformDirection(lens.matrixWorld);assert.equal(cast.intersectObjects(surrounds,false).length,0,'canopy opening remains available for sky radiance');
 r.dispose();
});

 test('rear capture uses rear lens origin and its own resources, without modifying the front receiver',async()=>{
 const r=await runtime(),mock=renderer();let front,rear;r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass'){if(o.material.userData.arcusInstrumentSeat===0)front=o;else rear=o;}});
 const capture=await bakeArcusAsiReflection(mock,r.api.model,[],{seat:1});
 assert.equal(front.material.userData.arcusAsiReflection.ready.value,0);
 assert.equal(rear.material.userData.arcusAsiReflection.texture.value,capture.target.texture);
 assert.equal(capture.target.width,128);assert.equal(mock.renders.length,6);
 assert(capture.count>5);capture.dispose();assert.equal(rear.material.userData.arcusAsiReflection.ready.value,0);r.dispose();
 });
