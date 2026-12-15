import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createAircraftCloudProbe,cubeStorageDirection,cubeHistoryFragment} from '../src/aircraft/aircraft-cloud-probe.js';
function renderer(){
 return {coordinateSystem:THREE.WebGLCoordinateSystem,autoClear:false,toneMapping:THREE.AgXToneMapping,shadowMap:{autoUpdate:true},xr:{enabled:true},target:null,
 getRenderTarget(){return this.target;},getActiveCubeFace(){return 0;},getActiveMipmapLevel(){return 0;},
 setRenderTarget(t){this.target=t;},render(){}};
}
test('six independent cloud views write the existing cube and restore renderer',()=>{
 const r=renderer(),probe=createAircraftCloudProbe(),target=new THREE.WebGLCubeRenderTarget(128),cube=new THREE.CubeCamera(3,45000,target);
 let faces=0;
 probe.render(r,new THREE.Scene(),cube,(view,size,depth)=>{faces++;assert.equal(size,128);assert.ok(depth.isDepthTexture);assert.ok(view.isPerspectiveCamera);return null;});
 assert.equal(faces,6);assert.equal(r.target,null);assert.equal(r.autoClear,false);assert.equal(r.xr.enabled,true);assert.equal(r.shadowMap.autoUpdate,true);assert.equal(r.toneMapping,THREE.AgXToneMapping);
 probe.dispose();target.dispose();
});
test('capture failure restores renderer state',()=>{
 const r=renderer(),probe=createAircraftCloudProbe(),target=new THREE.WebGLCubeRenderTarget(128),cube=new THREE.CubeCamera(3,45000,target);
 assert.throws(()=>probe.render(r,new THREE.Scene(),cube,()=>{throw new Error('capture failed');}));
 assert.equal(r.target,null);assert.equal(r.autoClear,false);assert.equal(r.shadowMap.autoUpdate,true);assert.equal(r.xr.enabled,true);
 probe.dispose();target.dispose();
});
test('optional reflection accumulation starts after a complete capture, with no extra world/cloud renders',()=>{
 const r=renderer(),probe=createAircraftCloudProbe(),target=new THREE.WebGLCubeRenderTarget(128),cube=new THREE.CubeCamera(3,45000,target);let clouds=0,renders=0;const samples=[];
 r.render=scene=>{renders++;const u=scene.children[0]?.material?.uniforms;if(u?.historyWeight)samples.push([u.face.value,u.historyWeight.value]);};
 for(let i=0;i<2;i++)probe.render(r,new THREE.Scene(),cube,()=>{clouds++;return null;},{historyWeight:.55});
 assert.equal(clouds,12);assert.equal(renders,30);assert.deepEqual(samples.slice(0,6),Array.from({length:6},(_,i)=>[i,0]));assert.deepEqual(samples.slice(6),Array.from({length:6},(_,i)=>[i,.55]));probe.dispose();target.dispose();
});
test('sharper terrain reflections retain the existing cloud ray-march resolution',()=>{
 const r=renderer(),probe=createAircraftCloudProbe(256,128),target=new THREE.WebGLCubeRenderTarget(256),cube=new THREE.CubeCamera(3,45000,target);
 let clouds=0;probe.render(r,new THREE.Scene(),cube,(view,size,depth)=>{clouds++;assert.equal(size,128);assert.equal(depth.image.width,256);assert.equal(depth.image.height,256);return null;});
 assert.equal(clouds,6);assert.equal(r.target,null);probe.dispose();target.dispose();
});
test('canopy history adds only six tiny copies, never additional cloud renders',()=>{
 const r=renderer(),probe=createAircraftCloudProbe(),target=new THREE.WebGLCubeRenderTarget(128),cube=new THREE.CubeCamera(3,45000,target);
 let renders=0,clouds=0;r.render=()=>renders++;
 const first=probe.render(r,new THREE.Scene(),cube,()=>{clouds++;return null;});
 assert.equal(first,target.texture);assert.equal(renders,12);
 const second=probe.render(r,new THREE.Scene(),cube,()=>{clouds++;return null;});
 assert.notEqual(second,target.texture);assert.ok(second.isCubeTexture);
 assert.equal(renders,30);assert.equal(clouds,12);
 assert.equal(r.target,null);probe.dispose();target.dispose();
});
test('history copy preserves off-centre cubemap texel coordinates on all six faces',()=>{
 // Inverse of native cube sampling face/UV selection. Off-centre samples
 // catch the mirrored history that caused each timed blend to pulse.
 for(let face=0;face<6;face++)for(const [u,v] of [[.13,.24],[.72,.81],[.5,.5]]){
  const [x,y,z]=cubeStorageDirection(face,u,v);
  const [s,t,m]=[[ -z,-y,x ],[ z,-y,-x ],[ x,z,y ],[ x,-z,-y ],[ x,-y,z ],[ -x,-y,-z ]][face];
  assert.ok(Math.abs((s/m+1)/2-u)<1e-12);assert.ok(Math.abs((t/m+1)/2-v)<1e-12);
 }
 assert.ok(cubeHistoryFragment.includes('textureCubeLodEXT(source,d,0.)'));
 assert.ok(!cubeHistoryFragment.includes('basis'));
});
