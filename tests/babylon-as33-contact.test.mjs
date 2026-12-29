import {FlightView} from '../src/rendering/babylon/camera.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {sourceScene,viewOffset,part,branch,FlightStream} from './fixtures/render-source.mjs';
import '@babylonjs/core/Materials/standardMaterial.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Scene} from '@babylonjs/core/scene.js';
import {contactControls} from '../src/rendering/babylon/as33-contact.js';
import {createMeTemporal} from '../src/rendering/babylon/as33-temporal.js';

test('Me contact mask follows the GLB control pivots and omits static fittings',async t=>{
 const url=new URL('../aircraft/as33-me/AS33-Me-electric-v1.glb',import.meta.url);
 const model=await loadFlightGLTF(sourceScene(),url,{bytes:readFileSync(url),imageDecoder:()=>({width:32,height:32})});
 t.after(()=>model.dispose());
 const {scene}=model;
 const mask=contactControls(scene);
 const meshes=new Map();
 const pivots=[];
 scene.traverse(part=>{
  if(/canopy (release|latch) pivot/.test(part.userData.name))pivots.push(part);
 });
 assert.equal(pivots.length,4);
 for(const pivot of pivots){
  let draws=0;
  pivot.traverse(child=>{
   if(!child.isMesh)return;
   assert.ok(mask.has(child),pivot.name);
   draws++;
  });
  assert.ok(draws>=3,'both paddle materials and the transfer follow the pivot');
 }
 scene.traverse(part=>{if(part.isMesh)meshes.set(part.userData.name,part);});
 for(const [moving,names] of [
  [true,['Right hand palm and crown','PTT','Pedal rubber','Pedal rubber.001','Airbrake handle','Flap handgrip','Trim knob']],
  [false,['Carbon instrument board','Trim slot','Pedal axle','Brake rod']]
 ]){
  for(const name of names){
   const part=meshes.get('R2 '+name);
   assert.ok(part,name);
   assert.equal(mask.has(part),moving,name);
  }
 }
});

test('Me contact depth tracks pilot visibility, control pose and off-axis cockpit projection',t=>{
 const width=960,height=640;
 const engine=new NullEngine({useHighPrecisionMatrix:true,renderWidth:width,renderHeight:height});
 engine.getRenderingCanvas=()=>({dataset:{}});
 t.after(()=>engine.dispose());
 const scene=new Scene(engine);
 scene.activeCamera=new FreeCamera('pilot',Vector3.Zero(),scene);
 const camera=new PilotCamera(50,width/height,.01,80000);
 camera.position.set(40000,900,-32000);
 let zoom=1;
 const anchor=branch(),stick=branch(),panel=part(),grip=part(),pilot=part();
 stick.userData.name='R2 Roll';
 for(const child of [stick,panel,pilot])anchor.attach(child);
 stick.attach(grip);
 pilot.geometry.setAttribute('pfControl',new FlightStream(new Float32Array([1,1]),2));
 pilot.geometry.setAttribute("pfSurface",new FlightStream(new Float32Array([.45,0,0,0]),4));
 pilot.skeleton={bones:Array.from({length:4},()=>branch())};
 const meshes=[pilot,grip,panel].map((part,i)=>new Mesh(['pilot','grip','panel'][i],scene));
 const visible=new WeakSet([pilot,grip,panel]);
 const state={enabled:true,visible:true,jitter:new Vector4(),foreground:visible,airframe:visible,
  rigid:new WeakMap(),panelLighting:true};
 const temporal=createMeTemporal(scene,state,anchor);
 for(const [show,travel] of [[true,.02],[false,0],[true,-.03]]){
  pilot.skeleton.bones[1].position.set(travel,0,0);
  pilot.skeleton.bones[1].updateMatrixWorld();
  zoom+=.25;
  camera.fov=360/Math.PI*Math.atan(Math.tan(25*Math.PI/180)/zoom);
  viewOffset(camera,width,height,28,-12,width,height);
  temporal.begin(new FlightView().sync(camera));
  if(show)temporal.add(meshes[0],pilot);
  temporal.add(meshes[1],grip);
  temporal.add(meshes[2],panel);
  temporal.prepare();
  const [,depth,,history]=scene.customRenderTargets;
  assert.deepEqual(depth.renderList.map(m=>m.name),show?['pilot','grip','panel']:['grip','panel']);
  const [body,handle,fixed]=meshes.map(m=>m.getMaterialForRenderPass(depth.renderPassId));
  if(show){
   // Serialization reads the high-precision CPU matrix before GPU conversion.
   assert.equal(body.serialize().matrices.pfGrip[12],travel);
   assert.match(body.shaderPath.vertexSource,/vertexOutputs.contactScale/);
   assert.match(body.shaderPath.fragmentSource,/fragmentInputs.contactScale/);
   assert.doesNotMatch(handle.shaderPath.fragmentSource,/contactScale/);
  }
  assert.notEqual(handle.shaderPath.fragmentSource,fixed.shaderPath.fragmentSource);
  const resolve=history.renderList[0].material;
  assert.equal(state.transmission,history);
  assert.ok(resolve.hasTexture(depth));
  const [fx,fy,cx,cy]=resolve.serialize().vectors4.meContact;
  const eye=new Vector3(.09,-.06,-.42);
  const projected=Vector3.TransformCoordinates(eye,camera.projection);
  assert.ok(Math.abs((projected.x+1-state.jitter.x)*width/2-(cx+fx*eye.x/(-eye.z)))<1e-5);
  assert.ok(Math.abs((projected.y+1-state.jitter.y)*height/2-(cy+fy*eye.y/(-eye.z)))<1e-5);
  temporal.end();
 }
 state.panelLighting=false;
 temporal.begin(new FlightView().sync(camera));
 temporal.prepare();
 const resolver=state.transmission.renderList[0].material;
 assert.deepEqual(resolver.serialize().vectors4.meContact,[0,0,0,0]);
 temporal.end();
 temporal.dispose();
 assert.equal(scene.meshes.length,3);
});
