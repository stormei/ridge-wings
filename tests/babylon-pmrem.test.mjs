import {readFile} from 'node:fs/promises';
import {loadTakramAssets} from '../src/rendering/babylon/takram.js';
import {createBabylonSky} from '../src/rendering/babylon/sky.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {FlightView} from '../src/rendering/babylon/camera.js';
import {cloudMarchSources} from '../src/rendering/babylon/clouds-wgsl.js';
import {MeCloudShadow} from '../src/rendering/babylon/as33-cloud.js';
import {temporalShader} from '../src/rendering/babylon/cloud-temporal.js';
import {createCloudPass} from '../src/rendering/babylon/cloud-resolve.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as sample from './fixtures/render-source.mjs';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {airframeMask} from '../src/rendering/babylon/as33-lighting.js';
import {createMePass} from '../src/rendering/babylon/as33-pass.js';
import {createMeTemporal} from '../src/rendering/babylon/as33-temporal.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {CubeTexture} from '@babylonjs/core/Materials/Textures/cubeTexture.js';
import {ggxDirections,seamGuard,levelRect,probeSize,atlasHeight,createMeEnvironment} from '../src/rendering/babylon/as33-pmrem.js';

test('all six PMREM faces keep a border at each roughness level without overlapping a neighbour',()=>{
 const occupied=new Uint8Array(3*probeSize*atlasHeight);
 for(let level=0;level<=10;level++){
  const {x,y,size}=levelRect(level);
  assert.equal(size,level===0?512:Math.max(16,256>>level));
  assert.ok(x>=0 && y>=0 && x+3*size<=3*probeSize && y+2*size<=atlasHeight);
  for(let row=y;row<y+2*size;row++){
   const start=row*3*probeSize+x;
   const pixels=occupied.subarray(start,start+3*size);
   assert.equal(pixels.includes(1),false);
   pixels.fill(1);
  }
 }
});

test('each GGX convolution preserves constant radiance and spreads the lobe as roughness increases',()=>{
 const taps=ggxDirections();
 assert.equal(taps.length,10*256*4);
 let lastSpread=0;
 for(let i=0;i<10;i++){
  let energy=0,spread=0,finished=false;
  for(let j=0;j<256;j++){
   const p=4*(i*256+j);
   const [x,y,z,w]=taps.subarray(p,p+4);
   assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-6);
   if(z<=0)finished=true;
   if(finished)assert.equal(w,0);
   else assert.ok(w>0);
   energy+=w;
   spread+=(1-z)*w;
  }
  assert.ok(Math.abs(energy-1)<1e-6);
  assert.ok(spread>lastSpread);
  lastSpread=spread;
 }
});

test('the reflection fast path excludes any pixel whose GGX cone can reach another cube face',()=>{
 const directions=ggxDirections();
 for(let level=1;level<=10;level++){
  const {size}=levelRect(level),guard=seamGuard(directions,level);
  // At a given edge distance the diagonal is the least safe direction.
  // Use the corner of the first accepted ring, testing every tap.
  const first=Math.floor(guard+.5)+.5;
  if(first>=size/2)continue;
  const u=1-2*(first-1)/(size-2);
  const margin=(1-u)/Math.sqrt(2*(1+2*u*u));
  for(let j=0;j<256;j++){
   const k=4*((level-1)*256+j);
   const tangent=Math.hypot(directions[k],directions[k+1]);
   assert.ok(tangent<margin*directions[k+2],`level ${level}, tap ${j}`);
  }
 }
 assert.ok(seamGuard(directions,1)<2.5);
 assert.ok(seamGuard(directions,2)<6.5);
});

test('the AS 33 environment stages read only completed levels and release their targets',t=>{
 const engine=new NullEngine();
 t.after(()=>engine.dispose());
 const scene=new Scene(engine);
 const probe=new CubeTexture('',scene);
 const filter=createMeEnvironment(scene,probe);
 assert.equal(filter.targets.length,12);
 assert.equal(filter.texture.getRenderWidth(),1536);
 assert.equal(filter.texture.getRenderHeight(),1536);
 for(let i=1;i<=10;i++){
  const material=filter.targets[i].renderList[0].material;
  assert.ok(material.hasTexture(filter.targets[i-1]));
  assert.ok(!material.hasTexture(filter.targets[i]));
 }
 filter.dispose();
 assert.equal(scene.meshes.length,0);
 assert.ok(!scene.textures.includes(filter.texture));
 assert.ok(scene.textures.includes(probe));
});

test('scenery uses one sample behind the multisampled cockpit and releases its camera mask',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true,renderWidth:801,renderHeight:577});
 t.after(()=>engine.dispose());
 const scene=new Scene(engine);
 const camera=scene.activeCamera=new FreeCamera('pilot',Vector3.Zero(),scene);
 engine.getRenderingCanvas=()=>({dataset:{}});
 const source=new PilotCamera(50,801/577,.01,80000);
 source.position.set(40000,950,-21000);
 const part={},pane={material:{userData:{meComposite:true}}};
 const state={enabled:true,visible:true,jitter:new Vector4(),foreground:new WeakSet([part,pane]),airframe:new WeakSet([part])};
 const pass=createMeTemporal(scene,state,sample.branch());
 const plane=new Mesh('airframe',scene),terrain=new Mesh('forest',scene),glass=new Mesh('glass',scene);
 const mask=camera.layerMask,original=scene.getActiveMeshCandidates;
 for(const enabled of [true,false,true]){
  state.enabled=enabled;
  pass.begin(new FlightView().sync(source));
  pass.add(plane,part);
  pass.add(glass,pane);
  pass.prepare();
  const targets=scene.customRenderTargets;
  const world=targets[enabled?2:0];
  const frame=enabled?targets[0]:targets[1],depth=targets[1];
  assert.equal(pass.landscapeCamera,enabled?world.activeCamera:null);
  if(enabled){
   assert.notEqual(pass.landscapeCamera,camera);
   assert.deepEqual(pass.landscapeCamera.position.asArray(),source.position.asArray());
  }
  assert.equal(world.samples,1);
  assert.equal(world.getRenderWidth(),801);
  assert.deepEqual(world.renderList.map(m=>m.name),enabled?['Me opaque coverage','forest']:['forest']);
  assert.equal(terrain.layerMask&camera.layerMask,0);
  assert.ok(glass.layerMask&camera.layerMask);
  if(enabled){
   assert.equal(frame.samples,4);
   assert.deepEqual(frame.renderList.map(m=>m.name),[plane.name]);
   assert.equal(world.renderList[0].material.getActiveTextures()[0],frame);
   assert.deepEqual(depth.renderList.map(m=>m.name),['airframe']);
  }else{
   assert.equal(frame?.name,undefined);
   assert.ok(plane.layerMask&camera.layerMask);
   const {data,length}=scene.getActiveMeshCandidates();
   assert.equal(length,3);
   assert.deepEqual(data.map(m=>m.name),['Me scenery background','airframe','glass']);
  }
  pass.end();
  assert.equal(scene.getActiveMeshCandidates,original);
  assert.equal(camera.layerMask,mask);
  assert.equal(plane.layerMask,terrain.layerMask);
  assert.equal(glass.layerMask,terrain.layerMask);
  assert.equal(scene.customRenderTargets.length,0);
 }
 pass.dispose();
 assert.equal(scene.meshes.length,3);
});

test('chase uses the aircraft lighting layer without invalidating lights or admitting hidden casters',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 engine.getRenderingCanvas=()=>({dataset:{}});
 const camera=scene.activeCamera=new FreeCamera('chase',Vector3.Zero(),scene);
 const source=new PilotCamera(),mask=camera.layerMask;
 const skin={},caster={};
 const state={enabled:false,visible:true,jitter:new Vector4(),foreground:new WeakSet([skin,caster])};
 const pass=createMeTemporal(scene,state,sample.branch());
 const wing=new Mesh('wing',scene),hidden=new Mesh('caster',scene);
 wing.layerMask=mask|airframeMask;
 hidden.layerMask=0x10000000|airframeMask;
 const light=new HemisphericLight('sky',Vector3.Up(),scene);
 let checks=0;
 const affects=light.canAffectMesh.bind(light);
 light.canAffectMesh=mesh=>{
  if(mesh===wing)checks++;
  return affects(mesh);
 };
 for(let i=0;i<2;i++){
  pass.begin(new FlightView().sync(source));
  pass.add(wing,skin);
  pass.add(hidden,caster);
  pass.prepare();
  assert.ok(camera.layerMask&wing.layerMask);
  assert.deepEqual(scene.getActiveMeshCandidates().data.map(m=>m.name),['Me scenery background','wing']);
  pass.end();
  assert.equal(camera.layerMask,mask);
 }
 assert.equal(checks,0);
 pass.dispose();
});

test('cloud motion and both history buffers follow the landscape camera across view changes',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const pilot=scene.activeCamera=new FreeCamera('pilot',Vector3.Zero(),scene);
 const world=new FreeCamera('landscape',new Vector3(40000,950,-21000),scene);
 const state={},targets=[];
 // Observe creation because only one history target is scheduled per pass.
 scene.onNewTextureAddedObservable.add(target=>targets.push(target));
 function shell(name){
  const mesh=new Mesh(name,scene);
  mesh.material=new StandardMaterial(name,scene);
  return mesh;
 }
 const pass=createCloudPass(scene,shell('Cumulus'),shell,shell('Cloud cascades'),state);
 assert.equal(targets.length,6);
 for(const camera of [world,null,world]){
  state.setCloudCamera(camera);
  for(const target of targets)assert.equal(target.activeCamera,camera,target.name);
  assert.equal(scene.activeCamera,pilot);
 }
 pass.dispose();
 assert.equal(state.setCloudCamera,undefined);
});

test('only the pilot cloud march writes the shared sunlight value before empty-ray exits',()=>{
 for(const tier of [0,1,2,3]){
  const {cloudMarchWGSL:eye,reflectedMarchWGSL:mirror}=cloudMarchSources(tier);
  for(const shader of [mirror,temporalShader(true,tier),temporalShader(false,tier)]){
   assert.doesNotMatch(shader,/aircraftSun|textureStore|meCloudGain/);
  }
  assert.equal(eye.match(/var cloudAtlas:/g).length,1);
  assert.ok(eye.indexOf('var aircraftSun:')>eye.lastIndexOf('texture_2d<f32>'));
  assert.equal(eye.match(/textureStore\(/g).length,1);
  assert.match(eye,/if\(all\(vec2i\(fragmentInputs.position.xy\)==vec2i\(0\)\)\)\{\s*textureStore\(aircraftSun,vec2i\(0\),vec4f\(meCloudGain\(\)/);
  assert.ok(eye.indexOf('textureStore(')<eye.indexOf('let eye=uniforms.cameraPosition;'));
 }
});

test('cloud march clears shared sunlight once on transition to clear skies and releases it on disposal',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 Object.defineProperty(engine,'isWebGPU',{value:true});
 const state={},bindings=[];
 function shell(name){
  const mesh=new Mesh(name,scene);
  mesh.material=new StandardMaterial(name,scene);
  mesh.material.setTexture=(key,value)=>bindings.push([name,key,value]);
  mesh.material.setVector4=(key,value)=>{mesh.material[key]=value;};
  return mesh;
 }
 const clouds=shell('Cumulus');
 const pass=createCloudPass(scene,clouds,shell,shell('Cloud cascades'),state);
 const sun=state.cloudTransmission;
 assert.ok(state.aircraftShadow instanceof MeCloudShadow);
 assert.equal(bindings.length,1);
 assert.deepEqual(bindings[0],['Cumulus','aircraftSun',sun]);
 assert.equal(clouds.material.meCloudUV,state.aircraftShadow.uv);
 assert.equal(clouds.material.meCloudLight,state.aircraftShadow.light);
 const updates=[];
 sun.update=value=>updates.push(...value);
 for(const visible of [true,true,false,false,true]){
  clouds.isVisible=visible;
  pass.update('cinematic',true,'weather');
 }
 assert.deepEqual(updates,[1]);
 assert.ok(sun.getInternalTexture());
 assert.equal(sun.getSize().width,1);
 assert.equal(sun.getSize().height,1);
 pass.dispose();
 assert.equal(sun.getInternalTexture(),null);
 assert.equal(state.cloudTransmission,undefined);
 assert.equal(state.aircraftShadow,undefined);
});

test('Explorer keeps the world camera and bypasses aircraft-only targets, then cockpit captures resume',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true,renderWidth:1100,renderHeight:700});
 const scene=new Scene(engine);
 scene.activeCamera=new FreeCamera('pilot',Vector3.Zero(),scene);
 const canvas={dataset:{}};
 engine.getRenderingCanvas=()=>canvas;
 const source=new PilotCamera(50,1100/700,.01,80000);
 source.position.set(7400,300,-600);
 source.updateMatrixWorld();
 const root=sample.branch(),deck=sample.branch();
 deck.name='R2_Flight_deck';
 root.attach(deck);
 const pass=createMePass(scene,root);
 t.after(()=>{pass.dispose();engine.dispose();});
 const terrain=new Mesh('forest',scene);
 for(const landscapeOnly of [true,false,true]){
  source.userData.landscapeOnly=landscapeOnly;
  pass.begin(new FlightView().sync(source));
  pass.prepare();
  const targets=scene.customRenderTargets;
  const world=targets.find(target=>target.name==='Me landscape and clouds');
  assert.ok(world.renderList.includes(terrain));
  assert.deepEqual(world.activeCamera.position.asArray(),source.position.asArray());
  assert.equal(world.getRenderWidth(),1100);
  assert.equal(world.getRenderHeight(),700);
  if(landscapeOnly){
   assert.deepEqual(targets.map(target=>target.name),[world.name]);
   assert.equal(pass.state.capture,false);
   assert.equal(pass.state.refresh,false);
  }else{
   assert.ok(targets.some(target=>target.name==='Me cockpit 0'));
   assert.ok(targets.some(target=>target.name==='Me cockpit depth'));
  }
  pass.end();
  assert.equal(targets.length,0);
 }
});

test('water can delay each warm GGX stage once without publishing partial bands',async t=>{
 const engine=new NullEngine({renderWidth:1100,renderHeight:700});
 const scene=new Scene(engine);
 scene.activeCamera=new FreeCamera('pilot',Vector3.Zero(),scene);
 engine.getRenderingCanvas=()=>({dataset:{}});
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 const assets=await loadTakramAssets(async url=>new Uint8Array(await readFile(url)).buffer);
 const sky=createBabylonSky(scene,assets);
 const source=new PilotCamera(50,1100/700,.1,80000);
 const root=sample.branch(),deck=sample.branch();
 deck.name='R2_Flight_deck';
 root.attach(deck);
 const pass=createMePass(scene,root);
 t.after(()=>{pass.dispose();sky.dispose();engine.dispose();});
 const camera=new FlightView().sync(source);
 for(const mesh of scene.meshes){
  if(mesh.name.startsWith('Me GGX ')||mesh.name==='Me prefiltered sky')mesh.material.isReady=()=>true;
 }
 scene.flightBudget={captures:()=>({cabin:false,outdoor:true})};
 const water={stats:{filterDeferrals:0},begin(view){
  assert.equal(view,camera);
  this.active=!pass.state.refresh;
 }};
 function frame(){
  pass.begin(camera,false,water);
  const bands=scene.customRenderTargets.map(t=>t.name).filter(n=>n.startsWith('Me GGX ')||n==='Me prefiltered sky');
  pass.end();
  assert.equal(scene.customRenderTargets.length,0);
  return bands;
 }
 const cold=frame();
 assert.equal(cold.length,12);
 assert.deepEqual(frame(),cold.slice(0,1));
 assert.deepEqual(frame(),[]);
 assert.deepEqual(frame(),cold.slice(1,2));
 assert.deepEqual(frame(),[]);
 assert.deepEqual(frame(),cold.slice(2));
 assert.equal(water.stats.filterDeferrals,2);
});
