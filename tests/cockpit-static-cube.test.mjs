import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {bakeCockpitCube,isCockpitCaptureMesh} from '../src/rendering/cockpit/cockpit-static-cube.js';

test('capture includes actual controls and instruments but not glazing or exterior',()=>{
 for(const name of ['panel1','canopyframeint','gearlever','FGI_ALT_altface','STICK_stick_MESH','interior'])assert.ok(isCockpitCaptureMesh({name,isMesh:true}));
 for(const name of ['canopywindowint','canopyglassint','FGI_ALT_glass','wings','fuselage','PILOT_FLIGHTGEAR_FRONT'])assert.equal(isCockpitCaptureMesh({name,isMesh:true}),false);
 assert.ok(isCockpitCaptureMesh({name:'',isMesh:true,parent:{name:'FLIGHTLINE_SOARING_COMPUTER'}}));
});

test('one bake preserves local geometry and restores renderer state even on failure',()=>{
 const update=THREE.CubeCamera.prototype.update;
 const aircraft=new THREE.Group();aircraft.position.set(500,200,-900);aircraft.rotation.y=.8;
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());mesh.name='panel1';mesh.position.set(0,.3,-1);aircraft.add(mesh);
 let renders=0;
 const renderer={autoClear:false,toneMapping:THREE.ACESFilmicToneMapping,xr:{enabled:true},
  getRenderTarget:()=>null,getActiveCubeFace:()=>2,getActiveMipmapLevel:()=>0,
  getClearColor:c=>c.set(0x123456),getClearAlpha:()=>.5,
  setClearColor(c,a){this.clear=c;this.alpha=a;},setRenderTarget(t,f){this.target=t;this.face=f;}};
 try{
  THREE.CubeCamera.prototype.update=function(r,scene){
   renders++;assert.equal(this.renderTarget.width,renders===1?2048:1024);assert.equal(scene.background,null);
   if(renders===2)assert.ok(scene.overrideMaterial.fragmentShader.includes('length(point-eye)'));
   const captured=scene.children.find(x=>x.isMesh);assert.equal(captured.material,mesh.material);
   assert.ok(new THREE.Vector3().setFromMatrixPosition(captured.matrix).distanceTo(mesh.position)<1e-9);
  };
  const result=bakeCockpitCube(renderer,aircraft,new THREE.Vector3(0,1,0),[]);
  assert.equal(renders,2);assert.equal(result.count,1);result.target.dispose();result.depthTarget.dispose();
  THREE.CubeCamera.prototype.update=()=>{throw new Error('test failure');};
  assert.throws(()=>bakeCockpitCube(renderer,aircraft,new THREE.Vector3(),[]),/test failure/);
  assert.equal(renderer.autoClear,false);assert.equal(renderer.toneMapping,THREE.ACESFilmicToneMapping);
  assert.equal(renderer.xr.enabled,true);assert.equal(renderer.alpha,.5);assert.equal(renderer.face,2);
 }finally{THREE.CubeCamera.prototype.update=update;mesh.geometry.dispose();mesh.material.dispose();}
});
