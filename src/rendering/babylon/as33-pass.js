import {reflectsInMeCockpit} from '../../../aircraft/as33-me/master-batches.js';
import {createMeEnvironment,probeSize} from './as33-pmrem.js';
import {createMeLighting} from './as33-lighting.js';
import {skyForScene} from './sky.js';
import {createMeTemporal} from './as33-temporal.js';
import {ReflectionProbe} from '@babylonjs/core/Probes/reflectionProbe.js';
import {Matrix,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';
import {Matrix4,Vector3} from 'three';

const eye=new Vector3(0,.735,-1.35);
const inverse=new Matrix4();

// The two probes alternate. Nobody samples the one being rendered.
// A separate render list keeps the transmissive receivers out of both.
export function createMePass(scene,root,rig){
 const model=root.getObjectByName('R2_Flight_deck');
 if(!model)return;
 let anchor=model;
 while(anchor.parent&&anchor.parent!==root)anchor=anchor.parent;
 const interior=new WeakSet(),airframe=new WeakSet(),foreground=new WeakSet();
 root.traverse(part=>foreground.add(part));
 anchor.traverse(part=>{
  if(!part.isMesh||part.material.transparent||part.material.transmission)return;
  airframe.add(part);
  if(reflectsInMeCockpit(part))interior.add(part);
 });
 const probes=[0,1].map(i=>{
  const probe=new ReflectionProbe('Me cockpit '+i,512,scene,true,true,true);
  const target=probe.cubeTexture;
  target.clearColor=new Color4(0,0,0,0);
  target.refreshRate=0;
  target.renderParticles=false;
  target.onBeforeBindObservable.add(()=>{state.capturing=true;});
  target.onAfterUnbindObservable.add(()=>{state.capturing=false;});
  return probe;
 });
 // Capture only scenery, before the interior probes sample the new light.
 const outdoor=new ReflectionProbe('Me outdoor',probeSize,scene,true,true,true);
 const environment=outdoor.cubeTexture;
 const filtered=createMeEnvironment(scene,environment);
 environment.refreshRate=0;
 environment.renderParticles=false;
 const center=new Vector3(),draws=[],ground=[];
 const currentPose=new Matrix4(),previousPose=new Matrix4(),basis=new Matrix4();
 const state=scene.mePass={currentBasis:Matrix.Identity(),previousBasis:Matrix.Identity(),worldToModel:Matrix.Identity(),probe:new Vector4(),jitter:new Vector4(),
  outdoor:environment,filtered:filtered.texture,cubeView:{isCubeCamera:true},ground,capturing:false,foreground,airframe,interior,current:probes[0].cubeTexture,previous:probes[1].cubeTexture};
 if(rig){
  state.lighting=createMeLighting(scene,rig);
  state.sun=rig.sun;
 }
 const temporal=createMeTemporal(scene,state,anchor);
 let lastOutdoor=-Infinity,last=-Infinity,next=0,count=0;
 function begin(camera){
  state.lighting?.sync();
  const now=performance.now();
  const enabled=camera.near<.05&&root.visible;
  const capture=enabled&&now-last>(count<2?90:420);
  const sky=skyForScene(scene);
  state.refresh=!!sky&&root.visible&&now-lastOutdoor>(enabled?1000:1500);
  if(state.refresh){
   center.set(0,1.2,0).applyMatrix4(root.matrixWorld);
   outdoor.position.set(center.x,center.y,center.z);
   ground.length=0;
   ground.push(sky.sky,sky.reflected);
   environment.resetRefreshCounter();
   scene.customRenderTargets.push(environment,...filtered.targets);
   if(filtered.prepare())lastOutdoor=now;
  }
  draws.length=0;
  if(capture){
   previousPose.copy(currentPose);currentPose.copy(anchor.matrixWorld);
   const probe=probes[next];
   next=1-next;
   state.previous=state.current;
   state.current=probe.cubeTexture;
   if(!count)state.previous=probes[next].cubeTexture;
   center.copy(eye).applyMatrix4(anchor.matrixWorld);
   probe.position.set(center.x,center.y,center.z);
   state.current.resetRefreshCounter();
   scene.customRenderTargets.push(state.current);
   last=now;
   count++;
  }
  center.copy(eye).applyMatrix4(anchor.matrixWorld);
  state.probe.set(center.x,center.y,center.z,enabled?(count<2?1:Math.min(1,(now-last)/150)):-1);
  Matrix.FromArrayToRef(inverse.copy(anchor.matrixWorld).invert().elements,0,state.worldToModel);
  Matrix.FromArrayToRef(basis.multiplyMatrices(currentPose,inverse).elements,0,state.currentBasis);
  Matrix.FromArrayToRef(basis.multiplyMatrices(previousPose,inverse).elements,0,state.previousBasis);
  state.capture=capture;
  state.enabled=enabled;
  state.visible=root.visible;
  temporal.begin(camera);
 }
 function add(mesh,part){
  temporal.add(mesh,part);
  if(state.refresh&&part.material?.userData?.clipMin&&!part.userData.compactTerrain)ground.push(mesh);
  if(state.capture&&interior.has(part))draws.push(mesh);
 }
 function prepare(){
  temporal.prepare();
  if(state.refresh)environment.renderList=ground.slice();
  if(state.capture)state.current.renderList=draws.slice();
  const canvas=scene.getEngine().getRenderingCanvas();
  canvas.dataset.meProbe=String(count);
 }
 function end(){
  temporal.end();
  if(state.refresh)scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(environment),1+filtered.targets.length);
  if(state.capture)scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(state.current),1);
 }
 return {begin,add,prepare,end,state,dispose(){
  temporal.dispose();
  state.lighting?.dispose();
  filtered.dispose();
  outdoor.dispose();
  for(const probe of probes)probe.dispose();
  delete scene.mePass;
 }};
}
