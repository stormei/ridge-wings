import {WorldSphere} from '../src/rendering/babylon/view-frustum.js';
import {Matrix as PoseMatrix} from '@babylonjs/core/Maths/math.vector.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Matrix,Vector3 as NativeVector} from '@babylonjs/core/Maths/math.vector.js';
import "@babylonjs/core/Materials/standardMaterial.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as sample from './fixtures/render-source.mjs';
import {createDepthList,createColourList,rigidDepthSide,updatePassList} from '../src/rendering/babylon/as33-depth.js';
import {cabinEyePosition,cabinInterval,overlapsFace,cornersOverlapFace,outdoorMasks,outdoorSchedule,inPanelCone,panelFaceMask,reflectionReady,cabinFaceMask} from '../src/rendering/babylon/as33-pass.js';

test('cockpit probe cadence responds to relative motion and sun changes',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 const aircraft=PoseMatrix.RotationY(.8).setTranslationFromFloats(17324,1100,-18304);
 const eye=new Vector3(0,.7,-1.35);
 const camera={position:NativeVector.FromArray(Vector3.TransformCoordinates(eye,aircraft).asArray())};
 const relative=cabinEyePosition(new NativeVector(),camera,Matrix.FromArray(aircraft.m).invert());
 assert(Vector3.Distance(eye,relative)<1e-9);
 const steady=cabinInterval(0,0,0);
 assert.equal(steady,380);
 assert.ok(cabinInterval(0,0,0,true)>steady);
 assert.equal(cabinInterval(.005,0,0,true),steady);
 assert.equal(cabinInterval(0,.06,0,true),145);
 for(const args of [[.02,0,0],[0,.06,0],[0,0,.12]]){
  const active=cabinInterval(...args);
  assert(active>90&&active<steady);
 }
});

test('reflection faces keep seam crossings and reject distant opposite faces',()=>{
 const axes=[[1,0,0],[-1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
 for(const [face,point] of axes.entries()){
  for(let f=0;f<6;f++)assert.equal(overlapsFace(f,...point,.1),face===f);
  assert.ok(overlapsFace(face,0,0,0,.01));
 }
 assert.ok(overlapsFace(0,.87,1,0,.1));
 assert.ok(overlapsFace(3,.87,1,0,.1));
});

test('panel culling keeps the complete ellipse, depth correction and bilinear footprint in a bank',()=>{
 const attitude=PoseMatrix.RotationY(1.9).multiply(PoseMatrix.RotationZ(-.8));
 const inverse=attitude.clone().invert(),eye=new Vector3(.12,.34,-.75);
 const world=v=>Vector3.TransformCoordinates(v,attitude).add(eye);
 for(let step=0;step<72;step++){
  const a=step*Math.PI/36;
  const x=.20*1.09*Math.cos(a),y=.19*1.09*Math.sin(a);
  const r=new Vector3(x,y-.107,.21+.157*(y-.03));
  for(let i=0;i<48;i++){
   const psi=i*Math.PI/24;
   const delta=new Vector3(Math.cos(psi),Math.sin(psi),-1).normalize();
   // The largest allowed correction plus a conservative angular
   // allowance for the two mip levels at 256 pixels per face.
   const sample=r.add(delta.scale(.049+.04*r.length()));
   assert.ok(inPanelCone([world(sample)],eye,inverse));
  }
 }
 assert.equal(inPanelCone([world(new Vector3(0,0,-.2))],eye,inverse),false);
 assert.equal(inPanelCone([world(new Vector3(.1,.3,.1))],eye,inverse),false);
 // All corners can be outside while the surface crosses the cone.
 assert.ok(inPanelCone([-1,1].map(x=>world(new Vector3(x,0,.1))),eye,inverse));
});

test('panel face rejection follows the captured bank and leaves room across seams',()=>{
 const axes=[0,1,2,3,4,5];
 const level=panelFaceMask(PoseMatrix.Identity());
 assert.equal(level&16,0);
 assert.ok(level&32);
 for(let i=0;i<24;i++){
  const pose=PoseMatrix.RotationY(i*.73).multiply(PoseMatrix.RotationZ(i*.41))
   .multiply(PoseMatrix.RotationX(i*.17)).setTranslationFromFloats(1858,40,930);
  const mask=panelFaceMask(pose);
  for(let j=0;j<48;j++){
   const a=j*Math.PI/24,y=.19*1.09*Math.sin(a);
   const ray=new Vector3(.20*1.09*Math.cos(a),y-.107,.20529+.157*y);
   // A sphere enclosing every correction, including the mip footprint.
   const radius=.049+.04*(ray.length()+.049);
   Vector3.TransformNormalToRef(ray,pose,ray);
   for(const face of axes){
    if(cornersOverlapFace(face,new Vector3(),[ray],Math.SQRT2*radius))assert.ok(mask&(1<<face));
   }
  }
 }
});

test('local probe face clipping keeps seam triangles and excludes nearby disjoint parts',()=>{
 const eye=new Vector3(.75,-.55,.34);
 for(const face of [0,1,2,3,4,5]){
  const axis=face>>1,sign=[1,-1,-1,1,-1,1][face];
  const at=offset=>{
   const v=eye.clone();v['xyz'[axis]]+=sign*.2;v['xyz'[(axis+1)%3]]+=.2+offset;return v;
  };

  assert.ok(cornersOverlapFace(face,eye,[at(-.01),at(.01)],.001));
  assert.ok(cornersOverlapFace(face,eye,[at(.0005)],.001));
  assert.equal(cornersOverlapFace(face,eye,[at(.004),at(.01)],.001),false);
 }
});

test('local visibility masks keep every touched cube face and disjoint rails stay separate',()=>{
 const p=new Vector3(.2,.3,.1);
 function mask(x,y,z){
  const v=new Vector3(x,y,z).add(p);
  return cabinFaceMask(p,{minimumWorld:v,maximumWorld:v,vectorsWorld:[v]});
 }
 assert.equal(mask(1,0,0)|mask(-1,0,0),3);
 assert.equal(mask(0,1,1),8|32);
 assert.equal(mask(-1,-1,-1),2|4|16);
 assert.equal(mask(0,0,0),63);
});

test('reflection draws preserve mesh readiness and explicit pipeline checks',()=>{
 const checks=[];
 const mesh={isReady(full){checks.push(full);return false;}};
 assert.equal(reflectionReady(mesh,0,true),false);
 assert.equal(reflectionReady(mesh,0,false),false);
 assert.deepEqual(checks,[true,false]);
});

test('only solid rigid geometry with matching winding can share a depth draw',()=>{
 const part=sample.part(sample.box(),sample.surface());
 assert.equal(rigidDepthSide(part),sample.BACKSIDE);
 part.material.shadowSide=sample.DOUBLESIDE;
 assert.equal(rigidDepthSide(part),sample.DOUBLESIDE);
 part.material.alphaTest=.5;
 assert.equal(rigidDepthSide(part),undefined);
 part.material.alphaTest=0;
 part.isSkinnedMesh=true;
 assert.equal(rigidDepthSide(part),undefined);
});

test('rigid batches tolerate parent-chain roundoff but release a moving part immediately',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const objects=new Map(),pass=createDepthList(scene,objects);
 for(let i=0;i<4;i++){
  const mesh=new Mesh('fitting',scene);
  mesh.material=scene.defaultMaterial;
  const part=sample.part(sample.box(),sample.surface());
  PoseMatrix.Translation(1234+i*1e-12,0,0).copyToArray(part.matrixWorld.elements);
  objects.set(mesh,part);
 }
 const parts=[...objects.keys()];
 const [batch]=pass.collect(parts);
 assert.equal(batch.subMeshes[0].indexCount,4*36);
 const fitting=objects.get(parts[1]);
 fitting.matrixWorld.elements[0]+=Number.EPSILON;
 assert.deepEqual(pass.collect(parts).map(m=>m.uniqueId),[batch].map(m=>m.uniqueId));
 fitting.matrixWorld.elements[12]+=1e-7;
 assert.deepEqual(pass.collect(parts).map(m=>m.uniqueId),[batch,parts[1]].map(m=>m.uniqueId));
 assert.equal(batch.subMeshes[0].indexCount,3*36);
 pass.dispose();
});

test('depth selection follows culling, changed transforms and geometry updates per pass',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const objects=new Map();
 for(let i=0;i<13;i++){
  const mesh=new Mesh('part',scene);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,sample.part(sample.box(),sample.surface()));
 }
 const meshes=[...objects.keys()],sun=createDepthList(scene,objects),panel=createDepthList(scene,objects);
 const [batch]=sun.collect(meshes);
 const [other]=panel.collect(meshes);
 assert.equal(batch.subMeshes[0].indexCount,13*36);
 assert.equal(sun.collect(meshes.slice(1)).length,1);
 assert.equal(batch.subMeshes[0].indexCount,12*36);
 assert.equal(other.subMeshes[0].indexCount,13*36);
 assert.deepEqual(sun.collect([]).map(m=>m.uniqueId),[].map(m=>m.uniqueId));
 assert.equal(sun.collect(meshes).length,1);
 assert.equal(batch.subMeshes[0].indexCount,13*36);
 PoseMatrix.Translation(1,0,0).copyToArray(objects.get(meshes[3]).matrixWorld.elements);
 objects.get(meshes[5]).geometry.attributes.position.needsUpdate=true;
 assert.deepEqual(sun.collect(meshes).slice(1).map(m=>m.uniqueId),[meshes[3],meshes[5]].map(m=>m.uniqueId));
 assert.equal(batch.subMeshes[0].indexCount,11*36);
 sun.dispose();panel.dispose();
 assert.ok(batch.isDisposed()&&other.isDisposed());
});

import {flightSize,rigidInView,aircraftInView,qualityScenery,cacheShadowDraws} from '../src/rendering/babylon/renderer.js';

test('aircraft bounds preserve independent eye and mirror tests and object-specific spheres',()=>{
 const part=sample.part(sample.box(2,.2,.15),sample.surface());
 part.geometry.computeBoundingSphere();
 const eye=sample.frustum(PoseMatrix.Identity());
 const mirror=sample.frustum(PoseMatrix.Translation(-3,0,0));
 const bounds=new WorldSphere();
 for(let i=0;i<=48;i++){
  PoseMatrix.RotationZ(.37*i).setTranslationFromFloats(i/8-2,.4,0).copyToArray(part.matrixWorld.elements);
  bounds.update(part);
  for(const view of [eye,mirror]){
   assert.equal(aircraftInView(part,view,bounds),view.intersectsObject(part)&&rigidInView(part,view));
  }
 }
 part.isSkinnedMesh=true;
 part.boundingSphere={center:part.geometry.boundingSphere.center.clone(),radius:part.geometry.boundingSphere.radius};
 part.boundingSphere.center.x=-4;
 PoseMatrix.Translation(4,0,0).copyToArray(part.matrixWorld.elements);
 bounds.update(part);
 assert.equal(eye.intersectsSphere(bounds),false);
 assert.equal(aircraftInView(part,eye,bounds),true);
});

test('native AS 33 Me pixels survive the entire exterior and cockpit scenery scale range',()=>{
 for(const scale of [.85,1,1.3,1.5]){
  const size=flightSize(1100,680,scale,true,false,2);
  assert.deepEqual(size,{width:Math.round(1100*scale),height:Math.round(680*scale),outputWidth:2200,outputHeight:1360});
 }
 assert.equal(flightSize(1100,680,1.5,false,false,2).outputWidth,1650);
 assert.equal(flightSize(1920,1080,1,true,true,2).outputWidth,1920);
 assert.deepEqual(flightSize(1100,680,.85,true,false,1),{width:935,height:578,outputWidth:1100,outputHeight:680});
 assert.equal(flightSize(1100,680,1,true,false,1).outputWidth,1100);
 assert.equal(flightSize(1100,680,1,true,false,3).outputWidth,2200);
});

test('a later cockpit view can batch newly visible shadow casters independently',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const objects=new Map();
 for(let i=0;i<16;i++){
  const mesh=new Mesh('part',scene);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,sample.part(sample.box(),sample.surface()));
 }
 const parts=[...objects.keys()],pass=createDepthList(scene,objects);
 const [first]=pass.collect(parts.slice(0,8));
 const both=pass.collect(parts);
 assert.equal(both.length,2);
 assert.equal(both[0],first);
 assert.equal(both[1].subMeshes[0].indexCount,8*36);
 assert.equal(pass.collect(parts.slice(0,8)).length,1);
 assert.equal(pass.collect(parts).length,2);
 for(const mesh of parts.slice(0,8))mesh.dispose();
 assert.equal(pass.collect(parts.slice(8)).length,1);
 assert.ok(first.isDisposed());
 pass.dispose();
});

test('opaque batches keep daylight values and release moved or repainted parts',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const objects=new Map(),material=sample.surface();
 for(let i=0;i<8;i++){
  const mesh=new Mesh('switch',scene);
  const g=sample.box();
  mesh.material=scene.defaultMaterial;
  mesh.setVerticesData('position',g.attributes.position.array,false,3);
  mesh.setVerticesData('normal',g.attributes.normal.array,false,3);
  mesh.setVerticesData('meDaylight',new Float32Array(24*4).fill(i),false,4);
  mesh.setIndices(g.index.array);
  objects.set(mesh,sample.part(g,material));
 }
 const parts=[...objects.keys()],pass=createColourList(scene,objects);
 const [batch]=pass.collect(parts);
 assert.equal(batch.subMeshes[0].indexCount,8*36);
 assert.equal(batch.getVerticesData('meDaylight')[4*24*5],5);
 assert.equal(batch.material,scene.defaultMaterial);
 // The mirror and cabin probe must not overwrite the main draw range.
 const mirror=createColourList(scene,objects);
 const masks=new WeakMap(parts.map((mesh,i)=>[mesh,i===4?2:1]));
 const [subset]=mirror.collect(parts.slice(0,5),masks);
 assert.equal(masks.get(subset),3);
 assert.notEqual(subset,batch);
 assert.equal(subset.subMeshes[0].indexCount,5*36);
 mirror.collect(parts.slice(0,4),masks);
 assert.equal(masks.get(subset),1);
 masks.delete(parts[1]);
 mirror.collect(parts.slice(0,4),masks);
 assert.equal(masks.get(subset),63);
 assert.equal(batch.subMeshes[0].indexCount,8*36);
 mirror.dispose();
 assert.ok(!batch.isDisposed());
 assert.ok(!parts[0].isDisposed());
 PoseMatrix.Translation(0,.03,0).copyToArray(objects.get(parts[2]).matrixWorld.elements);
 objects.get(parts[6]).geometry.attributes.normal.needsUpdate=true;
 const result=pass.collect(parts);
 assert.equal(result.length,3);
 assert.equal(result[1],parts[2]);
 assert.equal(result[2],parts[6]);
 assert.equal(batch.subMeshes[0].indexCount,6*36);
 pass.dispose();
 assert.ok(batch.isDisposed());
 assert.ok(scene.materials.includes(scene.defaultMaterial));
});

test('rigid bounds reject a long offscreen part but retain seams and wing flex',()=>{
 const part=sample.part(sample.box(10,.1,.1),sample.surface());
 part.geometry.computeBoundingSphere();
 const view=sample.frustum(PoseMatrix.FromArray(part.matrixWorld.elements));
 PoseMatrix.Translation(0,2,0).copyToArray(part.matrixWorld.elements);
 assert.ok(view.intersectsObject(part));
 assert.equal(rigidInView(part,view),false);
 PoseMatrix.Translation(0,1.06,0).copyToArray(part.matrixWorld.elements);
 assert.equal(rigidInView(part,view),true);
 PoseMatrix.RotationZ(Math.PI/2).setTranslationFromFloats(0,2,0).copyToArray(part.matrixWorld.elements);
 assert.equal(rigidInView(part,view),true);
 PoseMatrix.Translation(0,2,0).copyToArray(part.matrixWorld.elements);
 part.material.userData.wingFlex={};
 assert.equal(rigidInView(part,view),true);
});

import {Observable} from '@babylonjs/core/Misc/observable.js';

test('shadow draw bundles are scoped to a complete render pass and restore the engine mode',()=>{
 const map={onBeforeBindObservable:new Observable(),onAfterUnbindObservable:new Observable()};
 const engine={compatibilityMode:true};
 cacheShadowDraws(engine,map);
 for(const before of [true,false,true]){
  engine.compatibilityMode=before;
  map.onBeforeBindObservable.notifyObservers(map);
  assert.equal(engine.compatibilityMode,false);
  map.onAfterUnbindObservable.notifyObservers(map);
  assert.equal(engine.compatibilityMode,before);
 }
});


test('FSR Quality caps landscape pixels while keeping native instruments and the original cloud budget',()=>{
 const retina=flightSize(1100,680,1.5,true,false,2);
 assert.deepEqual(qualityScenery(retina),{width:1467,height:907,outputWidth:2200,outputHeight:1360,
  cloudWidth:1650,cloudHeight:1020});
 for(const scale of [1,1.2,1.3]){
  const below=flightSize(1100,680,scale,true,false,2);
  assert.equal(qualityScenery(below),below);
 }
 const fixed=flightSize(1920,1080,1,true,true,2);
 assert.equal(qualityScenery(fixed),fixed);
});

test('rigid WebGPU draws upload only shifted indices and keep four-byte offsets',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const objects=new Map(),pass=createDepthList(scene,objects);
 for(let i=0;i<9;i++){
  const mesh=new Mesh('fixture',scene),g=sample.box();
  g.index=new sample.FlightStream(new Uint16Array([0,1,2]),1);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,sample.part(g,sample.surface()));
 }
 const parts=[...objects.keys()];
 const [batch]=pass.collect(parts);
 const full=batch.getIndices().slice(),gpu=full.slice(),writes=[];
 const upload={isWebGPU:true,updateDynamicIndexBuffer(buffer,indices,bytes){
  assert.equal(bytes%4,0);
  assert.equal(buffer,batch.geometry.getIndexBuffer());
  gpu.set(indices,bytes/gpu.BYTES_PER_ELEMENT);
  writes.push([bytes,indices.length]);
 }};
 const getEngine=scene.getEngine;
 for(const ids of [[0,1,2,3,4,5,6,7],[0,1,2,4,5,6,7],[0,1,3,4,5,6,7],[],[0,1,2,3,4,5,6,7,8]]){
  scene.getEngine=()=>upload;
  try{pass.collect(ids.map(i=>parts[i]));}finally{scene.getEngine=getEngine;}
  if(!ids.length)continue;
  assert.equal(batch.subMeshes[0].indexCount,ids.length*3);
  assert.deepEqual([...gpu.slice(0,ids.length*3)],ids.flatMap(i=>[...full.subarray(i*3,i*3+3)]));
 }
 assert.deepEqual(writes.slice(0,2),[[16,14],[12,4]]);
 pass.dispose();
});

test('outdoor chunks cover all six faces once and retain oblique cabin seam crossings',()=>{
 assert.equal(outdoorMasks.length,6);
 for(let f=0;f<6;f++){
  const mask=1<<f;
  assert.equal(outdoorMasks.filter(m=>m&mask).length,1);
  const axis=f>>1,sign=[1,-1,-1,1,-1,1][f];
  const p=new Vector3(15,2,7);
  const corners=sample.box(.01,.01,.01).attributes.position;
  const center=p.clone();center['xyz'[axis]]+=sign;
  const points=Array.from({length:corners.count},(_,i)=>Vector3.FromArray(corners.array,3*i).add(center));
  assert.ok(cornersOverlapFace(f,p,points));
  for(const point of points)point['xyz'[(axis+1)%3]]=p['xyz'[(axis+1)%3]]+1.01;
  assert.ok(cornersOverlapFace(f,p,points));
  for(const point of points)point['xyz'[(axis+1)%3]]=p['xyz'[(axis+1)%3]]+1.05;
  assert.equal(cornersOverlapFace(f,p,points),false);
 }
});

test('cockpit lists reuse the observed array without aliasing a selection or retaining stale draws',()=>{
 const target={renderList:null},a=[1,2],b=[3,4];
 updatePassList(target,a,b);
 const list=target.renderList;
 a.length=0;
 assert.deepEqual(list,[1,2,3,4]);
 updatePassList(target,b);
 assert.equal(target.renderList,list);
 assert.deepEqual(list,[3,4]);
 updatePassList(target,[]);
 assert.equal(list.length,0);
 updatePassList(target,[5]);
 assert.deepEqual(target.renderList,[5]);
});

test('sun depth shares rigid offsets across a bank and releases moving or reflected fittings',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const root=sample.branch(),origin=new Vector3(),objects=new Map();
 const source=sample.box();
 const pass=createDepthList(scene,objects,null,{root,origin});
 t.after(()=>pass.dispose());
 for(let i=0;i<6;i++){
  const part=sample.part(source,sample.surface());
  part.position.set(i*.02,.1,-.5);
  if(i===5)part.scale.x=-1;
  root.attach(part);
  const mesh=new Mesh('fitting',scene);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,part);
 }
 root.position.set(10020,770,-23154);
 sample.xyz(root,0,.27,0);
 root.updateMatrixWorld();
 const parts=[...objects.keys()],first=pass.collect(parts);
 assert.equal(first.length,2);
 const batch=first[0];
 assert.equal(first[1],parts[5]);
 assert.equal(batch.subMeshes[0].indexCount,5*36);
 const xyz=batch.getVerticesData('position');
 const local=new Vector3().fromArray(xyz,source.attributes.position.count*3);
 assert.ok(Vector3.Distance(local,Vector3.FromArray(source.attributes.position.array,3*0).add(root.children[1].position))<1e-6);
 sample.xyz(root,0,0,.8);
 root.position.x+=25;
 root.updateMatrixWorld();
 origin.copyFrom(root.position);
 assert.deepEqual(pass.collect(parts).map(m=>m.uniqueId),[batch,parts[5]].map(m=>m.uniqueId));
 assert.deepEqual([...batch.getWorldMatrix().m.slice(12,15)],[0,0,0]);
 sample.xyz(root.children[2],.1,0,0);
 root.updateMatrixWorld();
 assert.deepEqual(pass.collect(parts).map(m=>m.uniqueId),[batch,parts[2],parts[5]].map(m=>m.uniqueId));
 assert.equal(batch.subMeshes[0].indexCount,4*36);
 sample.xyz(root.children[2],0,0,0);
 root.updateMatrixWorld();
 assert.equal(pass.collect(parts).length,2);
 assert.equal(batch.subMeshes[0].indexCount,5*36);
});

test('eye depth and skylight batch independent selections without sharing index updates',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const root=sample.branch(),objects=new Map(),aircraft={root,origin:new Vector3()};
 const source=sample.box(),material=sample.surface();
 for(let i=0;i<7;i++){
  const part=sample.part(source,material);
  part.position.set(i/10,.1,-.5);
  root.attach(part);
  const mesh=new Mesh('dial',scene);
  mesh.material=scene.defaultMaterial;
  objects.set(mesh,part);
 }
 root.updateMatrixWorld();
 const parts=[...objects.keys()];
 const sky=createDepthList(scene,objects,null,aircraft);
 const eye=createDepthList(scene,objects,scene.defaultMaterial,aircraft);
 t.after(()=>{sky.dispose();eye.dispose();});
 const [shadow]=sky.collect(parts);
 const [depth]=eye.collect(parts.slice(0,5));
 assert.notEqual(depth,shadow);
 assert.equal(depth.material,scene.defaultMaterial);
 assert.equal(depth.subMeshes[0].indexCount,5*36);
 assert.equal(shadow.subMeshes[0].indexCount,7*36);
 sample.xyz(root.children[2],0,.15,0);
 root.updateMatrixWorld();
 const list=eye.collect(parts.slice(0,5));
 assert.equal(list.length,2);
 assert.equal(list[1],parts[2]);
 assert.equal(depth.subMeshes[0].indexCount,4*36);
 assert.equal(shadow.subMeshes[0].indexCount,7*36);
 assert.equal(sky.collect(parts.slice(1)).length,2);
 assert.equal(shadow.subMeshes[0].indexCount,5*36);
 assert.equal(depth.subMeshes[0].indexCount,4*36);
});

test('Bjorli warm reflection updates cover every face exactly once at every quality',()=>{
 for(const tier of [0,1,2,3]){
  assert.equal(outdoorSchedule(false,tier),null);
  const schedule=outdoorSchedule(true,tier);
  if(tier===3)assert.equal(schedule,outdoorMasks);
  let drawn=0;
  for(const mask of schedule){
   assert.equal(mask&drawn,0);
   assert.equal(mask.toString(2).replaceAll('0','').length,tier===3?1:2);
   drawn|=mask;
  }
  assert.equal(drawn,63);
 }
});
