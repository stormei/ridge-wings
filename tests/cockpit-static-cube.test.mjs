import test from 'node:test';
import assert from 'node:assert/strict';

import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {FlightPart} from '../src/aircraft/flight-part.js';
import {FlightMaterial} from '../src/aircraft/gltf-materials.js';
import {boxStream,panelStream} from '../src/rendering/babylon/aircraft-layout.js';
import {captureFixture} from './fixtures/cockpit-capture.mjs';

import {bakeCockpitCube,isCockpitCaptureMesh} from '../src/rendering/cockpit/cockpit-static-cube.js';

test('capture includes actual controls and instruments but not glazing or exterior',()=>{
 for(const name of ['panel1','canopyframeint','gearlever','FGI_ALT_altface','STICK_stick_MESH','interior'])assert.ok(isCockpitCaptureMesh({name,isMesh:true}));
 for(const name of ['canopywindowint','canopyglassint','FGI_ALT_glass','wings','fuselage','PILOT_FLIGHTGEAR_FRONT'])assert.equal(isCockpitCaptureMesh({name,isMesh:true}),false);
 assert.ok(isCockpitCaptureMesh({name:'',isMesh:true,parent:{name:'FLIGHTLINE_SOARING_COMPUTER'}}));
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

test('one bake preserves local geometry and restores renderer state even on failure',t=>{
 const {renderer,aircraft,panel}=rig(t);
 renderer.render=target=>{
  const [copy]=target.renderList;
  const depth=renderer.renders.length===2;
  assert.equal(target.getRenderWidth(),depth?1024:2048);
  if(depth)assert.match(copy.material.shaderPath.fragmentSource,/length\(point-eye\)/);
  else assert.equal(copy.material,renderer.materials.get(panel.material));
  assert.ok(Vector3.Distance(copy.getWorldMatrix().getTranslation(),panel.position)<1e-6);
 };
 const result=bakeCockpitCube(renderer,aircraft,Vector3.Up(),[]);
 assert.equal(renderer.renders.length,2);assert.equal(result.count,1);
 result.dispose();
 renderer.render=()=>{throw Error('test failure');};
 assert.throws(()=>bakeCockpitCube(renderer,aircraft,Vector3.Zero(),[]),/test failure/);
 assert.equal(renderer.scene.meshes.length,0);assert.equal(renderer.scene.reflectionProbes.length,0);
 assert.equal(panel.parent,aircraft);
});
