import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene} from '@babylonjs/core/scene.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {CubeTexture} from '@babylonjs/core/Materials/Textures/cubeTexture.js';
import {createMeEnvironment} from '../src/rendering/babylon/as33-pmrem.js';
import {createMePass} from '../src/rendering/babylon/as33-pass.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {FlightView} from '../src/rendering/babylon/camera.js';
import {loadTakramAssets} from '../src/rendering/babylon/takram.js';
import {createBabylonSky} from '../src/rendering/babylon/sky.js';
import {branch} from './fixtures/render-source.mjs';

function fixture(){
 const engine=new NullEngine({renderWidth:1280,renderHeight:800});
 const scene=new Scene(engine),canvas={dataset:{}};
 scene.activeCamera=new FreeCamera('pilot',Vector3.Zero(),scene);
 engine.getRenderingCanvas=()=>canvas;
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 return {engine,scene,canvas};
}

test('the warm split keeps all original PMREM extents and kernels, covering every first-band texel exactly once',t=>{
 const {scene,engine}=fixture();
 const probe=new CubeTexture('',scene);
 const control=createMeEnvironment(scene,probe),trial=createMeEnvironment(scene,probe,true);
 t.after(()=>{trial.dispose();control.dispose();engine.dispose();});
 assert.equal(control.split,null);
 assert.equal(trial.targets.length,12);
 for(const [i,target] of trial.targets.entries()){
  const old=control.targets[i];
  assert.equal(target.getRenderWidth(),old.getRenderWidth());
  assert.equal(target.getRenderHeight(),old.getRenderHeight());
  const a=target.renderList[0].material.shaderPath,b=old.renderList[0].material.shaderPath;
  assert.equal(a.fragmentSource,b.fragmentSource);
  if(i!==1)assert.equal(a.vertexSource,b.vertexSource);
  else assert.match(a.vertexSource,/\.5\*\(p.x\+uniforms.probeBand\)/);
 }
 const target=trial.targets[1],width=target.getRenderWidth(),height=target.getRenderHeight();
 assert.deepEqual([width,height],[384,256]);
 const mask=new Uint8Array(width*height),mesh=target.renderList[0];
 for(const sign of [-1,1]){
  trial.split.begin();
  assert.equal(mesh.material._floats.probeBand,sign);
  assert.equal(target.skipInitialClear,sign===1);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const centre=2*(x+.5)/width-1;
   if(centre>.5*(sign-1)&&centre<.5*(sign+1))mask[y*width+x]++;
  }
  mesh.onAfterRenderObservable.notifyObservers(mesh);
  assert.equal(trial.split.finish(),sign===1);
  assert.equal(target.skipInitialClear,false);
  assert.equal(mesh.material._floats.probeBand,0);
 }
 assert.ok(mask.every(count=>count===1));
});

test('full cold start, water and budget deferrals, warm halves, failed strip and complete atlas pack',async t=>{
 const previous=globalThis.location;
 globalThis.location={search:'?probeBands=1'};
 t.after(()=>{if(previous)globalThis.location=previous;else delete globalThis.location;});
 const {engine,scene,canvas}=fixture();
 const assets=await loadTakramAssets(async url=>new Uint8Array(await readFile(url)).buffer);
 const sky=createBabylonSky(scene,assets);
 const root=branch(),deck=branch();
 deck.name='R2_Flight_deck';root.attach(deck);
 const pass=createMePass(scene,root);
 t.after(()=>{pass.dispose();sky.dispose();engine.dispose();assert.equal(canvas.dataset.meProbeBands,undefined);});
 const camera=new FlightView().sync(new PilotCamera(50,1.6,.1,80000));
 for(const mesh of scene.meshes){
  if(mesh.name.startsWith('Me GGX ')||mesh.name==='Me prefiltered sky')mesh.material.isReady=()=>true;
 }
 const atlas=pass.state.filtered;
 let now=0;
 t.mock.method(performance,'now',()=>now);
 const stats=()=>JSON.parse(canvas.dataset.meProbeBands);
 function frame({water=false,allow=true,skip=false}={}){
  now+=16.7;
  scene.flightBudget={captures:(_,wanted)=>({cabin:false,outdoor:allow&&wanted})};
  pass.begin(camera,false,{stats:{filterDeferrals:0},begin(){this.active=water;}});
  const targets=scene.customRenderTargets.filter(t=>t.name.startsWith('Me GGX ')||t.name==='Me prefiltered sky');
  const band=targets.find(t=>t.name==='Me GGX 1'),plane=band?.renderList[0];
  const phase=plane?.material._floats.probeBand;
  if(plane){
   assert.equal(band.skipInitialClear,phase===1);
   if(!skip)plane.onAfterRenderObservable.notifyObservers(plane);
  }
  pass.end();
  if(plane)assert.equal(band.skipInitialClear,false);
  assert.equal(scene.customRenderTargets.length,0);
  assert.equal(pass.state.filtered,atlas);
  return [targets.length,phase,targets.includes(atlas)];
 }
 const none=[0,undefined,false],start=[1,undefined,false],pack=[10,undefined,true];
 assert.deepEqual(frame(),[12,0,true]);
 now+=1500;
 assert.deepEqual(frame(),start);
 assert.deepEqual(frame({water:true}),none);
 assert.deepEqual(frame({water:true}),[1,-1,false]);
 assert.deepEqual(frame({allow:false}),none);
 assert.deepEqual(frame(),[1,1,false]);
 assert.deepEqual(frame(),pack);
 assert.deepEqual(stats(),{left:1,right:1,retries:0,full:0});
 now+=1500;
 assert.deepEqual(frame(),start);
 assert.deepEqual(frame(),[1,-1,false]);
 assert.deepEqual(frame({skip:true}),[1,1,false]);
 assert.deepEqual(frame(),[1,0,false]);
 assert.deepEqual(frame(),pack);
 assert.deepEqual(stats(),{left:2,right:1,retries:1,full:1});
});
