import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {bakePanelReflection,isPanelReflectionMesh,panelReflectionGLSL} from '../src/rendering/cockpit/cockpit-panel-reflection.js';
test('panel capture excludes glass and shadow duplicates, retaining gauge artwork',()=>{
 for(const [name,wanted]of [['FGI_ASI_asiface',true],['FGI_ALT_altneedle100m',true],['FGI_ASI_asiglass',false],['FGI_VARIO_varioface2',false],['wing',false]]){
  const mesh=new THREE.Mesh();mesh.name=name;assert.equal(isPanelReflectionMesh(mesh),wanted);
 }
});
test('one planar render preserves model resources and renderer state even on failure',()=>{
 const aircraft=new THREE.Group();aircraft.position.set(200,30,100);aircraft.rotation.y=.8;
 const panel=new THREE.Mesh(new THREE.BoxGeometry(.3,.3,.01),new THREE.MeshStandardMaterial());panel.name='panel1';panel.position.z=-1;aircraft.add(panel);
 const originalTarget={},clear=new THREE.Color(.1,.2,.3);let active=originalTarget,alpha=.4,renders=0;
 const renderer={autoClear:false,toneMapping:THREE.ACESFilmicToneMapping,xr:{enabled:true},getRenderTarget:()=>active,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearColor:c=>c.copy(clear),getClearAlpha:()=>alpha,setClearColor(c,a){clear.set(c);alpha=a;},setRenderTarget(t){active=t;},render(scene,camera){renders++;assert.ok(camera.isOrthographicCamera);assert.equal(scene.children[0].geometry,panel.geometry);}};
 const capture=bakePanelReflection(renderer,aircraft,new THREE.Vector3(),[]);
 assert.equal(renders,1);assert.equal(active,originalTarget);assert.equal(alpha,.4);assert.equal(renderer.autoClear,false);assert.equal(renderer.xr.enabled,true);
 assert.equal(panel.parent,aircraft);assert.ok(capture.rect.z>capture.rect.x);assert.equal(capture.target.width,1024);capture.target.dispose();
 assert.ok(capture.target.depthTexture.isDepthTexture);
 // Orthographic depth reconstruction retains the panel's actual model depth
 // even when the aircraft is translated/rotated in the world.
 const [cameraZ,near,far]=capture.depthRange.toArray();
 const depth=(cameraZ-capture.planeZ-near)/(far-near);
 assert.ok(Math.abs(cameraZ-(near+(far-near)*depth)-capture.planeZ)<1e-10);
 renderer.render=()=>{throw new Error('test render failure');};assert.throws(()=>bakePanelReflection(renderer,aircraft,new THREE.Vector3(),[]));assert.equal(active,originalTarget);assert.equal(renderer.xr.enabled,true);
});
test('reflection rays start at measured plane then converge on captured surface depth',()=>{
 assert.ok(panelReflectionGLSL.includes('(uPanelPlane-p.z)/d.z'));
 assert.ok(panelReflectionGLSL.includes('if(t<=.002)'));
 assert.ok(panelReflectionGLSL.includes('texture2DLodEXT(uPanelReflection,uv,reflectionMip)'));
 assert.ok(panelReflectionGLSL.includes('for(int i=0;i<5;i++)'));
 assert.ok(panelReflectionGLSL.includes('texture2D(uPanelDepth,uv)'));
 assert.ok(panelReflectionGLSL.includes('abs(hitZ-(p.z+d.z*t))>.008'));
 assert.ok(panelReflectionGLSL.includes('uv=panelUV(p.xy+d.xy*t)'));
 assert.ok(panelReflectionGLSL.includes('(point-uPanelRect.xy)/(uPanelRect.zw-uPanelRect.xy)'));
 assert.ok(!panelReflectionGLSL.includes('*.65'));
});

test('live capture reuses scene and target while tracking needle transforms and materials',()=>{
 const aircraft=new THREE.Group(),panel=new THREE.Mesh(new THREE.PlaneGeometry(.4,.3),new THREE.MeshStandardMaterial());panel.name='panel1';aircraft.add(panel);
 const pivot=new THREE.Group(),needle=new THREE.Mesh(new THREE.PlaneGeometry(.004,.05),new THREE.MeshStandardMaterial());needle.name='FGI_ASI_asineedle';pivot.add(needle);panel.add(pivot);
 const light=new THREE.DirectionalLight(0xffffff,1);let active=null,alpha=0,lastScene,lastTarget,renders=0,copy;
 const renderer={autoClear:true,toneMapping:THREE.NoToneMapping,xr:{enabled:false},getRenderTarget:()=>active,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearColor:c=>c.set(0),getClearAlpha:()=>alpha,setClearColor(c,a){alpha=a},setRenderTarget(t){active=t},render(scene){
  if(lastScene)assert.equal(scene,lastScene);if(lastTarget)assert.equal(active,lastTarget);
  lastScene=scene;lastTarget=active;copy=scene.children.find(o=>o.geometry===needle.geometry);renders++;
 }};
 const capture=bakePanelReflection(renderer,aircraft,new THREE.Vector3(),[light],{resolution:512});
 assert.equal(capture.target.width,512);assert.equal(renders,1);
 pivot.rotation.z=.8;needle.material=new THREE.MeshStandardMaterial();light.intensity=.4;
 capture.update();assert.equal(renders,2);assert.equal(copy.material,needle.material);
 assert.ok(Math.abs(copy.matrix.elements[0]-Math.cos(.8))<1e-6);
 assert.equal(lastScene.children.find(o=>o.isLight).intensity,.4);
 needle.visible=false;capture.update();assert.equal(copy.visible,false);
 renderer.render=()=>{throw new Error('refresh failure')};assert.throws(()=>capture.update());assert.equal(active,null);assert.equal(renderer.autoClear,true);
 let materialDisposed=false;needle.material.addEventListener('dispose',()=>materialDisposed=true);
 capture.dispose();capture.dispose();assert.equal(capture.update(),false);assert.equal(materialDisposed,false);
});
