import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {FlightPart} from '../src/aircraft/flight-part.js';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {AircraftMap} from '../src/aircraft/gltf-materials.js';
import {captureFixture} from './fixtures/cockpit-capture.mjs';
import {aircraftLight} from '../src/rendering/babylon/aircraft-light-inputs.js';
const engine=new NullEngine(),world=new Scene(engine);
world.useRightHandedSystem=true;
test.after(()=>engine.dispose());
const pixel=()=>({width:1,height:1});
const chunks='#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>\n#include <aomap_fragment>\n#include <opaque_fragment>';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {prepareArcus}from '../src/aircraft/arcus/arcus-s-aircraft.js';import {createArcusCockpitAssets}from '../src/aircraft/arcus/arcus-cockpit-assets.js';import {bakeArcusAsiReflection,isArcusAsiSurround,projectArcusAsiRay}from '../src/aircraft/arcus/arcus-asi-reflection.js';
async function scene(n){
 const url=new URL('../public/models/arcus-s/'+n,import.meta.url),bytes=fs.readFileSync(url);
 return (await loadFlightGLTF(world,url,{bytes:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),imageDecoder:pixel})).scene;
}
const hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
async function runtime(reflection=null){const assets=createArcusCockpitAssets(await scene('cockpit-refinement-v1.glb'),new AircraftMap(pixel())),api=prepareArcus(await scene('arcus-s-lod0.glb'),{cockpitAssets:assets,reflection});return{api,dispose(){api.dispose();assets.dispose();}};}
function renderer(t){
 const mock=captureFixture(t,world),frames=[];
 t.mock.method(RenderTargetTexture.prototype,'_renderToTarget',function(face){frames.push({target:this,meshes:this.renderList.slice(),face});});
 mock.frames=frames;

 mock.render=target=>{

  for(let i=0;i<6;i++)target._renderToTarget(i,false,false);
 };
 return mock;
}
test('one shared 128px capture supplies all seven front gauges without changing geometry, strength or rear lenses',async t=>{
 const r=await runtime(),before=[];let front,rear;
 r.api.model.traverse(o=>{if(!o.isMesh)return;before.push({o,g:o.geometry,m:o.material,p:hash(o.geometry.attributes.position.array),n:hash(o.geometry.attributes.normal.array)});if(o.userData.arcusInstrumentRole==='glass'){if(o.material.userData.arcusInstrumentSeat===0)front=o;else rear=o;}});
 assert(rear.material.userData.arcusAsiReflection);
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:chunks};front.material.onBeforeCompile(shader);assert(shader.fragmentShader.includes('if(uAsiLocalReady>.5)'));assert(!shader.fragmentShader.includes('vInstrumentData.w<.5'));
 const ids=new Set(),data=front.geometry.attributes.arcusInstrumentData;for(let i=0;i<data.count;i++)ids.add(data.getW(i));assert.deepEqual([...ids].sort(),[0,1,2,3,4,5,6]);assert.equal(front.material.envMapIntensity,1.2);assert.equal(rear.material.envMapIntensity,1.2);
 const rearShader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:chunks};rear.material.onBeforeCompile(rearShader);assert(rearShader.fragmentShader.includes('uAsiLocalReflection'));assert(shader.fragmentShader.includes('instLensIndirect=mix(instLensIndirect'));
 const rendererMock=renderer(t),capture=await bakeArcusAsiReflection(rendererMock,r.api.model,[]);
 assert.equal(capture.target.getRenderWidth(),128);assert.equal(capture.target.renderTarget._generateDepthBuffer,true);assert.equal(rendererMock.frames.length,6);assert(capture.count>5&&capture.count<25);assert(capture.triangles<10000);assert.equal(r.api.triangles,99737);
 for(const frame of rendererMock.frames){
  assert(frame.meshes.every(o=>o.material.getClassName()==='ShaderMaterial'));
  assert.match(frame.meshes[0].material.shaderPath.fragmentSource,/\.25\+\.75\*clamp\(length\(point-eye\)\/2\.5/);
 }


 for(const b of before){assert.equal(b.o.geometry,b.g);assert.equal(b.o.material,b.m);assert.equal(hash(b.g.attributes.position.array),b.p);assert.equal(hash(b.g.attributes.normal.array),b.n);}
 assert.equal(world.getEngine()._currentRenderTarget,null);
 const u=front.material.userData.arcusAsiReflection;assert.equal(u.texture.value,capture.target);capture.setEnabled(false);assert.equal(u.ready.value,0);capture.setEnabled(true);assert.equal(u.ready.value,1);
 let disposed=0;capture.target.onDisposeObservable.add(()=>disposed++);capture.dispose();capture.dispose();assert.equal(disposed,1);assert.equal(u.ready.value,0);assert.equal(u.texture.value,null);r.dispose();
});
test('capture never includes glazing and cancels before rendering if the flight unloaded during async preparation',async t=>{
 const r=await runtime(),mock=renderer(t);r.api.model.traverse(o=>{if(o.userData.glass)assert.equal(isArcusAsiSurround(o),false);});
 const result=await bakeArcusAsiReflection(mock,r.api.model,[],{isCancelled:()=>true});assert.equal(result,null);assert.equal(mock.frames.length,0);assert.equal(mock.scene.meshes.length,0);r.dispose();
});

test('radial projection keeps the central ray unchanged and places offset rays at the measured cockpit distance',()=>{
 const probe=new Vector3(0,.136,2.8278),r=new Vector3(.1,-.2,-1).normalize();
 assert(Vector3.Distance(projectArcusAsiRay(probe,r,probe,.4),r)<1e-12);
 const origin=probe.clone().add(new Vector3(.035,.015,-.0005)),depth=.35,projected=projectArcusAsiRay(origin,r,probe,depth);
 const hit=probe.add(projected.scale(depth)),delta=hit.subtract(origin);
 assert(Vector3.Distance(delta.clone().normalize(),r)<1e-12);assert(Math.abs(Vector3.Distance(hit,probe)-depth)<1e-12);
 assert(Vector3.Distance(projected,r)>.05,'nearby reflected edges need a visible origin correction');
 const miss=projectArcusAsiRay(probe.clone().add(new Vector3(.04,0,0)),new Vector3(0,0,-1),probe,.001);assert(miss.equals(new Vector3(0,0,-1)),'filtered sky-edge depths must not generate invalid rays');
});

test('sunlight changes refresh at most one face per update, crossfade, then stop under steady lighting',async t=>{
 const r=await runtime(),mock=renderer(t),sun=aircraftLight(0xffffff,2);sun.position.set(0,3,-2);sun.target.position.set(0,0,0);
 const capture=await bakeArcusAsiReflection(mock,r.api.model,[sun]);
 for(let t=0;t<2000;t+=16)capture.update(t);assert.equal(mock.frames.length,6,'steady lighting reuses the initial capture');
 sun.position.set(3,2,-1);
 let lens;r.api.model.traverse(o=>{if(o.material?.userData.arcusAsiReflection&&o.material.userData.arcusInstrumentSeat===0)lens=o;});const uniform=lens.material.userData.arcusAsiReflection,oldTexture=uniform.texture.value;
 for(let i=0;i<6;i++){const before=mock.frames.length;capture.update(2200+i*16);assert.equal(mock.frames.length-before,1,'only one face may render per frame');if(i<5)assert.equal(uniform.texture.value,oldTexture,'partial cube is never visible');}
 assert.notEqual(uniform.texture.value,oldTexture);assert.equal(uniform.previous.value,oldTexture);
 assert.equal(capture.stats.bakes,2);assert.equal(capture.stats.faceRenders,12);assert.equal(capture.stats.blend,0);
 const u=mock.frames[0].meshes.length;assert(u>0);capture.update(2500);assert(capture.stats.blend>0&&capture.stats.blend<1);
 for(let t=2800;t<5000;t+=16)capture.update(t);assert.equal(capture.stats.blend,1);assert.equal(mock.frames.length,12);
 // Disabling for rear seat/open canopy suppresses all refresh work.
 capture.setEnabled(false);sun.intensity=.1;for(let t=5000;t<6000;t+=16)capture.update(t);assert.equal(mock.frames.length,12);
 capture.setEnabled(true);for(let i=0;i<6;i++)capture.update(6200+i*16);assert.equal(capture.stats.bakes,3);
 assert.equal(world.getEngine()._currentRenderTarget,null);
 let released=0;const targets=new Set(mock.frames.map(f=>f.target));assert.equal(targets.size,2);for(const t of targets)t.onDisposeObservable.add(()=>released++);capture.dispose();assert.equal(released,2);r.dispose();
});

test('relative sunlight responds to aircraft rotation but hemisphere direction ignores world translation',async t=>{
 const {asiLightingSnapshot,asiLightingChanged}=await import('../src/aircraft/arcus/arcus-asi-reflection.js');
 const lens=new FlightPart(world,'lens'),sun=aircraftLight(0xffffff,2),hemi={...aircraftLight(0xffffff,.2),target:null,groundColor:Color3.Gray()};sun.position.set(0,5,-5);hemi.position.set(0,1,0);
 const first=asiLightingSnapshot(lens,[sun,hemi]);lens.position.set(10000,2000,-5000);
 const translated=asiLightingSnapshot(lens,[sun,hemi]);assert(Vector3.Distance(first[1].direction,translated[1].direction)<1e-12);
 Quaternion.RotationAxisToRef(Vector3.Up(),Math.PI/3,lens.quaternion);assert(asiLightingChanged(first,asiLightingSnapshot(lens,[sun,hemi])));
});

test('failed lighting refresh retains the completed cube and restores the renderer',async t=>{
 const r=await runtime(),mock=renderer(t),sun=aircraftLight(0xffffff,2);sun.position.set(0,4,-4);
 const capture=await bakeArcusAsiReflection(mock,r.api.model,[sun]);let lens;r.api.model.traverse(o=>{if(o.material?.userData.arcusAsiReflection&&o.material.userData.arcusInstrumentSeat===0)lens=o;});const old=lens.material.userData.arcusAsiReflection.texture.value;
 sun.position.set(5,4,0);mock.render=()=>{throw Error('capture failure');};assert.throws(()=>capture.update(2000),/capture failure/);
 assert.equal(lens.material.userData.arcusAsiReflection.texture.value,old);assert.equal(capture.stats.bakes,1);assert.equal(capture.update(4000),false);
 assert.equal(world.getEngine()._currentRenderTarget,null);capture.dispose();r.dispose();
});

test('shared capture reprojection resolves a cockpit plane from every front instrument position',async t=>{
 const {arcusInstrumentLayout,ARCUS_INSTRUMENT_RECESS}=await import('../src/aircraft/arcus/arcus-instrument-finish.js');
 const layout=arcusInstrumentLayout(0),probe=new Vector3(layout[0].x,layout[0].y,layout[0].z-.0142+ARCUS_INSTRUMENT_RECESS),planeZ=probe.z-.7;
 for(const g of layout){
  const origin=new Vector3(g.x,g.y,g.z-.0142+ARCUS_INSTRUMENT_RECESS),ray=new Vector3(.15,.18,-1).normalize();let direction=ray.clone();
  for(let step=0;step<2;step++){const depth=(planeZ-probe.z)/direction.z;direction=projectArcusAsiRay(origin,ray,probe,depth);}
  const hit=probe.add(direction.scale((planeZ-probe.z)/direction.z)),expected=origin.add(ray.scale((planeZ-origin.z)/ray.z));
  assert(Vector3.Distance(hit,expected)<.006,`${g.kind}: off-axis plane reprojection error ${Vector3.Distance(hit,expected)}`);
 }
});

test('Front analogue opening radiance borrows the existing sky cube with unchanged optical strength and correct texture orientation',async t=>{
 const cube=new RenderTargetTexture("sky",128,world,{isCube:true});cube.isCube=true;const r=await runtime(cube);let front,rear;
 r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass'){if(o.material.userData.arcusInstrumentSeat===0)front=o;else rear=o;}});
 const compile=m=>{const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:chunks};m.onBeforeCompile(s);return s;},s=compile(front.material);
 assert.ok(s.uniforms.uAsiSkyReflection.value===cube);assert.equal(s.uniforms.uAsiSkyReady.value,1);assert.equal(s.uniforms.uAsiSkyFlip.value,1);assert.equal(s.uniforms.uAsiSkyIntensity.value,1.2);assert.equal(front.material.ior,1.52);
 assert(s.fragmentShader.includes('if(uAsiSkyReady>.5&&instOccupancy<.999)'));assert(s.fragmentShader.includes('transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix)'));assert(s.fragmentShader.includes('instOpeningRadiance*(1.-instOccupancy)+cockpit.rgb*lensF'));
 assert.ok(compile(rear.material).uniforms.uAsiSkyReflection.value===cube);let disposed=0;cube.onDisposeObservable.add(()=>disposed++);r.dispose();assert.equal(disposed,0,'borrowed sky capture remains owned by the game');cube.dispose();
});

test('normal pilot-eye centre reflection hits the seat, while upward canopy-opening rays stay unobstructed',async t=>{
 const r=await runtime();r.api.model.updateMatrixWorld(true);let lens;const surrounds=[];
 r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass'&&o.material.userData.arcusInstrumentSeat===0)lens=o;if(isArcusAsiSurround(o))surrounds.push(o);});
 const g=lens.material.userData.arcusInstrumentLayout[0],pose=lens.node.getWorldMatrix();
 const origin=Vector3.TransformCoordinates(new Vector3(g.x,g.y,g.z-.0142+.008),pose);
 const eye=r.api.model.getObjectByName('COCKPIT_CAMERA').node.getAbsolutePosition();
 const normal=Vector3.TransformNormal(new Vector3(0,0,-1),pose).normalize(),incident=origin.subtract(eye).normalize();
 const ray=incident.subtract(normal.scale(2*incident.dot(normal)));
 function closest(direction){
  let nearest=2.5,object;
  for(const mesh of surrounds){
   const {attributes:{position},index}=mesh.geometry;
   const point=i=>Vector3.TransformCoordinates(Vector3.FromArray(position.array,(index?index.getX(i):i)*3),mesh.node.getWorldMatrix());
   const cast=new Ray(origin,direction,nearest);
   for(let i=0;i<(index?.count??position.count);i+=3){
    const hit=cast.intersectsTriangle(point(i),point(i+1),point(i+2));
    if(hit&&hit.distance>.002&&hit.distance<nearest){object=mesh;nearest=hit.distance;}
   }
  }
  return object;
 }
 const hit=closest(ray);assert(hit);assert.match(hit.name,/cushion/i);
 assert.equal(closest(Vector3.TransformNormal(new Vector3(0,.75,-1),pose).normalize()),undefined);
 r.dispose();
});

 test('rear capture uses rear lens origin and its own resources, without modifying the front receiver',async t=>{
 const r=await runtime(),mock=renderer(t);let front,rear;r.api.model.traverse(o=>{if(o.userData.arcusInstrumentRole==='glass'){if(o.material.userData.arcusInstrumentSeat===0)front=o;else rear=o;}});
 const capture=await bakeArcusAsiReflection(mock,r.api.model,[],{seat:1});
 assert.equal(front.material.userData.arcusAsiReflection.ready.value,0);
 assert.equal(rear.material.userData.arcusAsiReflection.texture.value,capture.target);
 assert.equal(capture.target.getRenderWidth(),128);assert.equal(mock.frames.length,6);
 assert(capture.count>5);capture.dispose();assert.equal(rear.material.userData.arcusAsiReflection.ready.value,0);r.dispose();
 });
