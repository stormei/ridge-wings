import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Group,PerspectiveCamera} from 'three';
import {createMeTemporal} from '../src/rendering/babylon/as33-temporal.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {CubeTexture} from '@babylonjs/core/Materials/Textures/cubeTexture.js';
import {ggxDirections,levelRect,probeSize,createMeEnvironment} from '../src/rendering/babylon/as33-pmrem.js';

test('all six PMREM faces keep a border at each roughness level without overlapping a neighbour',()=>{
 const occupied=new Uint8Array(3*probeSize*4*probeSize);
 for(let level=0;level<=10;level++){
  const {x,y,size}=levelRect(level);
  assert.equal(size,Math.max(16,256>>level));
  assert.ok(x>=0 && y>=0 && x+3*size<=3*probeSize && y+2*size<=4*probeSize);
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

test('the AS 33 environment stages read only completed levels and release their targets',t=>{
 const engine=new NullEngine();
 t.after(()=>engine.dispose());
 const scene=new Scene(engine);
 const probe=new CubeTexture('',scene);
 const filter=createMeEnvironment(scene,probe);
 assert.equal(filter.targets.length,12);
 assert.equal(filter.texture.getRenderWidth(),768);
 assert.equal(filter.texture.getRenderHeight(),1024);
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
 const engine=new NullEngine({renderWidth:801,renderHeight:577});
 t.after(()=>engine.dispose());
 const scene=new Scene(engine);
 const camera=scene.activeCamera=new FreeCamera('pilot',Vector3.Zero(),scene);
 engine.getRenderingCanvas=()=>({dataset:{}});
 const source=new PerspectiveCamera(50,801/577,.01,80000);
 const part={},pane={material:{userData:{meComposite:true}}};
 const state={enabled:true,visible:true,jitter:new Vector4(),foreground:new WeakSet([part,pane]),airframe:new WeakSet([part])};
 const pass=createMeTemporal(scene,state,new Group());
 const plane=new Mesh('airframe',scene),terrain=new Mesh('forest',scene),glass=new Mesh('glass',scene);
 const mask=camera.layerMask;
 for(const enabled of [true,false,true]){
  state.enabled=enabled;
  pass.begin(source);
  pass.add(plane,part);
  pass.add(glass,pane);
  pass.prepare();
  const [world,frame,depth]=scene.customRenderTargets;
  assert.equal(world.samples,1);
  assert.equal(world.getRenderWidth(),801);
  assert.deepEqual(world.renderList.map(m=>m.name),['forest']);
  assert.equal(terrain.layerMask&camera.layerMask,0);
  assert.ok(glass.layerMask&camera.layerMask);
  if(enabled){
   assert.equal(frame.samples,4);
   assert.equal(frame.renderList[0].name,'Me scenery background');
   assert.equal(frame.renderList[1]?.name,plane.name);
   assert.equal(frame.renderList.length,2);
   assert.deepEqual(depth.renderList.map(m=>m.name),['airframe']);
  }else{
   assert.equal(frame?.name,undefined);
   assert.ok(plane.layerMask&camera.layerMask);
  }
  pass.end();
  assert.equal(camera.layerMask,mask);
  assert.equal(plane.layerMask,terrain.layerMask);
  assert.equal(glass.layerMask,terrain.layerMask);
  assert.equal(scene.customRenderTargets.length,0);
 }
 pass.dispose();
 assert.equal(scene.meshes.length,3);
});
