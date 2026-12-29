import test from 'node:test';import assert from 'node:assert/strict';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {FlightPart} from '../src/aircraft/flight-part.js';
import {FlightMaterial} from '../src/aircraft/gltf-materials.js';
import {boxStream,panelStream} from '../src/rendering/babylon/aircraft-layout.js';
import {captureFixture} from './fixtures/cockpit-capture.mjs';

import {bakePanelReflection,isPanelReflectionMesh,panelReflectionGLSL} from '../src/rendering/cockpit/cockpit-panel-reflection.js';
test('panel capture excludes glass and shadow duplicates, retaining gauge artwork',()=>{
 for(const [name,wanted]of [['FGI_ASI_asiface',true],['FGI_ALT_altneedle100m',true],['FGI_ASI_asiglass',false],['FGI_VARIO_varioface2',false],['wing',false]]){
  const mesh={isMesh:true,userData:{}};mesh.name=name;assert.equal(isPanelReflectionMesh(mesh),wanted);
 }
});
const rig=t=>{
 const renderer=captureFixture(t),{scene}=renderer;
 const aircraft=new FlightPart(scene,'aircraft');
 aircraft.position.set(500,200,-900);
 Quaternion.RotationAxisToRef(Vector3.Up(),.8,aircraft.quaternion);
 const panel=new FlightPart(scene,'panel1',boxStream(.3,.3,.01),new FlightMaterial());
 panel.position.set(0,.3,-1);
 aircraft.attach(panel);
 return {renderer,aircraft,panel};
};

test('one planar render preserves model resources and renderer state even on failure',t=>{
 const {renderer,aircraft,panel}=rig(t);
 const capture=bakePanelReflection(renderer,aircraft,Vector3.Zero(),[]);
 assert.equal(renderer.renders.length,1);
 assert.equal(panel.parent,aircraft);
 assert.ok(capture.rect.z>capture.rect.x);
 assert.equal(capture.target.getRenderWidth(),1024);
 assert.equal(capture.target.metadata.depthRequested,true);
 const [cameraZ,near,far]=capture.depthRange.asArray();
 const depth=(cameraZ-capture.planeZ-near)/(far-near);
 assert.ok(Math.abs(cameraZ-(near+(far-near)*depth)-capture.planeZ)<1e-10);
 capture.dispose();
 renderer.render=()=>{throw Error('test render failure');};
 assert.throws(()=>bakePanelReflection(renderer,aircraft,Vector3.Zero(),[]),/test render failure/);
 assert.equal(renderer.scene.meshes.length,0);
 assert.equal(renderer.scene.cameras.length,0);
 assert.equal(panel.parent,aircraft);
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

test('live capture reuses scene and target while tracking needle transforms and materials',t=>{
 const {renderer,aircraft}=rig(t);
 const pivot=new FlightPart(renderer.scene,'pivot');
 const needle=new FlightPart(renderer.scene,'FGI_ASI_asineedle',panelStream(.004,.05),new FlightMaterial());
 pivot.attach(needle);aircraft.attach(pivot);
 const capture=bakePanelReflection(renderer,aircraft,Vector3.Zero(),[],{resolution:512});
 assert.equal(capture.target.getRenderWidth(),512);
 const copy=capture.copies[1];
 Quaternion.RotationAxisToRef(Vector3.Forward(),.8,pivot.quaternion);
 needle.material=new FlightMaterial();capture.update();
 assert.equal(renderer.renders.length,2);assert.equal(renderer.renders[0],renderer.renders[1]);
 assert.equal(copy.material,renderer.materials.get(needle.material));
 assert.ok(Math.abs(copy.getWorldMatrix().m[0]-Math.cos(.8))<1e-6);
 needle.visible=false;capture.update();assert.equal(copy.isVisible,false);
 renderer.render=()=>{throw Error('refresh failure');};
 assert.throws(()=>capture.update(),/refresh failure/);
 assert.equal(copy.layerMask,0);
 let disposed=false;needle.material.addEventListener('dispose',()=>disposed=true);
 capture.dispose();capture.dispose();assert.equal(capture.update(),false);assert.equal(disposed,false);
});
