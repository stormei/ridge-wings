import {createDepthList,createColourList} from './as33-depth.js';
import {reflectsInMeCockpit} from '../../../aircraft/as33-me/master-batches.js';
import {createMeEnvironment,probeSize} from './as33-pmrem.js';
import {createMeLighting} from './as33-lighting.js';
import {MeCloudShadow} from './as33-cloud.js';
import {skyForScene} from './sky.js';
import {createMeTemporal} from './as33-temporal.js';
import {ReflectionProbe} from '@babylonjs/core/Probes/reflectionProbe.js';
import {Matrix,Vector4,Vector3 as Origin} from '@babylonjs/core/Maths/math.vector.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';
import {Matrix4,Vector3} from 'three';

const eye=new Vector3(0,.735,-1.35);
const inverse=new Matrix4();

// Babylon uses +X, -X, -Y, +Y, -Z, +Z for right-handed probes.
// Reject a sphere only when all of it lies outside a 90 degree face.
// Leave extra room for near edges and aircraft far from the origin.
export function overlapsFace(face,x,y,z,r){
 const span=1.415*r+.02;
 if(face<2)return (face===0?x:-x)+span>=Math.max(Math.abs(y),Math.abs(z));
 if(face<4)return (face===2?-y:y)+span>=Math.max(Math.abs(x),Math.abs(z));
 return (face===4?-z:z)+span>=Math.max(Math.abs(x),Math.abs(y));
}

// Long rails can span the capture point with their bounding sphere. A face
// can still be excluded if even the farthest point along its axis cannot
// reach the nearest side plane of the box. Keep the same 2 cm seam margin.
export function boxOverlapsFace(face,p,{minimumWorld:lo,maximumWorld:hi}){
 const x=Math.max(lo.x-p.x,p.x-hi.x,0);
 const y=Math.max(lo.y-p.y,p.y-hi.y,0);
 const z=Math.max(lo.z-p.z,p.z-hi.z,0);
 if(face<2)return (face===0?hi.x-p.x:p.x-lo.x)+.02>=Math.max(y,z);
 if(face<4)return (face===2?p.y-lo.y:hi.y-p.y)+.02>=Math.max(x,z);
 return (face===4?p.z-lo.z:hi.z-p.z)+.02>=Math.max(x,y);
}

function filterProbe(probe,skyCount=0){
 const faces=Array.from({length:6},()=>[]);
 probe.cubeTexture.getCustomRenderList=(face,list,count)=>{
  if(!list)return null;
  const out=faces[face],p=probe.position;
  out.length=0;
  for(let i=0;i<count;i++){
   const part=list[i];
   if(i>=skyCount){
    const info=part.getBoundingInfo(),b=info.boundingSphere,c=b.centerWorld;
    if(!overlapsFace(face,c.x-p.x,c.y-p.y,c.z-p.z,b.radiusWorld))continue;
    // Only the cabin uses rigid reflectors. Terrain retains the sphere
    // path because its shader can move the surface outside the raw box.
    if(!skyCount&&!boxOverlapsFace(face,p,info.boundingBox))continue;
   }
   out.push(part);
  }
  return out;
 };
}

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
  filterProbe(probe);
  const target=probe.cubeTexture;
  target.clearColor=new Color4(0,0,0,0);
  target.refreshRate=0;
  target.renderParticles=false;
  target.onBeforeBindObservable.add(()=>{state.capturing=true;});
  target.onAfterUnbindObservable.add(()=>{state.capturing=false;});
  return probe;
 });
 // Capture only scenery, before the interior probes sample the new light.
 // The mirror and GGX projection both sample level zero explicitly.
 // Only the interior probes require a hardware mip chain.
 const outdoor=new ReflectionProbe('Me outdoor',probeSize,scene,false,true,true);
 filterProbe(outdoor,2);
 const environment=outdoor.cubeTexture;
 // The sky is at reverse depth zero. Let terrain reject hidden sky pixels.
 environment.setRenderingOrder(0,(a,b)=>{
  const x=a.getMesh(),y=b.getMesh();
  if(x===y)return 0;
  if(x===ground[0])return 1;
  if(y===ground[0])return -1;
  return x.material.uniqueId-y.material.uniqueId;
 });
 const filtered=createMeEnvironment(scene,environment);
 environment.refreshRate=0;
 environment.renderParticles=false;
 const center=new Vector3(),draws=[],ground=[];
 const currentPose=new Matrix4(),previousPose=new Matrix4(),basis=new Matrix4();
 const state=scene.mePass={origin:new Origin(),currentBasis:Matrix.Identity(),previousBasis:Matrix.Identity(),worldToModel:Matrix.Identity(),probe:new Vector4(),jitter:new Vector4(),
  outdoor:environment,filtered:filtered.texture,cubeView:{isCubeCamera:true},ground,capturing:false,foreground,airframe,interior,current:probes[0].cubeTexture,previous:probes[1].cubeTexture};
 state.cloudShadow=new MeCloudShadow();
 if(rig){
  state.lighting=createMeLighting(scene,rig);
  state.sun=rig.sun;
 }
 state.rigid=new WeakMap();
 state.sunList=createDepthList(scene,state.rigid);
 state.panelList=createDepthList(scene,state.rigid);
 // Each camera needs its own selection and index buffer. The mirror
 // includes the rear airframe, while the probe sees only cabin reflectors.
 const cabinColour=createColourList(scene,state.rigid);
 state.mirrorColour=createColourList(scene,state.rigid);
 const temporal=createMeTemporal(scene,state,anchor);
 // Keep the previous atlas live until all eleven new bands are ready.
 // Cold start is synchronous. Subsequent probes separate the six-face
 // capture, largest convolution and remaining bands across three frames.
 const stages=[[environment,filtered.targets[0]],[filtered.targets[1]],filtered.targets.slice(2)];
 const initial=[environment,...filtered.targets];
 let pending=0,scheduled=null;
 let lastOutdoor=-Infinity,last=-Infinity,next=0,count=0;
 function begin(camera){
  state.lighting?.sync(state.origin);
  const now=performance.now();
  const enabled=camera.near<.05&&root.visible;
  const wantCabin=enabled&&now-last>(count<2?90:420);
  const sky=skyForScene(scene);
  state.panelLighting=enabled&&!!rig?.panelLighting;
  state.cloudShadow.update(sky,state.origin,state.panelLighting?rig.weatherDirect:undefined);
  scheduled=null;
  const wantOutdoor=!pending&&!!sky&&root.visible&&now-lastOutdoor>(enabled?1000:1500);
  const schedule=scene.flightBudget?.captures(wantCabin,wantOutdoor,!!pending,count<2,!Number.isFinite(lastOutdoor));
  const capture=schedule?.cabin??wantCabin;
  state.refresh=schedule?.outdoor??wantOutdoor;
  if(state.refresh){
   center.set(0,1.2,0).applyMatrix4(root.matrixWorld);
   outdoor.position.set(center.x,center.y,center.z);
   ground.length=0;
   ground.push(sky.sky,sky.reflected);
   environment.resetRefreshCounter();
   const ready=filtered.prepare();
   scheduled=ready&&Number.isFinite(lastOutdoor)?stages[0]:initial;
   if(scheduled===stages[0])pending=1;
   if(ready)lastOutdoor=now;
  }else if(pending){
   scheduled=stages[pending++];
   if(pending===stages.length)pending=0;
  }
  if(scheduled)scene.customRenderTargets.push(...scheduled);
  draws.length=0;
  if(capture){
   previousPose.copy(currentPose);currentPose.copy(anchor.matrixWorld);
   const probe=probes[next];
   next=1-next;
   state.previous=state.current;
   state.current=probe.cubeTexture;
   if(!count)state.previous=probes[next].cubeTexture;
   center.copy(eye).applyMatrix4(anchor.matrixWorld).sub(state.origin);
   probe.position.set(center.x,center.y,center.z);
   state.current.resetRefreshCounter();
   scene.customRenderTargets.push(state.current);
   last=now;
   count++;
  }
  center.copy(eye).applyMatrix4(anchor.matrixWorld).sub(state.origin);
  state.probe.set(center.x,center.y,center.z,enabled?(count<2?1:Math.min(1,(now-last)/150)):-1);
  Matrix.FromArrayToRef(inverse.copy(anchor.matrixWorld).invert().elements,0,state.worldToModel);
  Matrix.FromArrayToRef(basis.multiplyMatrices(currentPose,inverse).elements,0,state.currentBasis);
  Matrix.FromArrayToRef(basis.multiplyMatrices(previousPose,inverse).elements,0,state.previousBasis);
  state.capture=capture;
  state.enabled=enabled;
  state.visible=root.visible;
  temporal.begin(camera);
  // The local camera belongs only to the aircraft. Keep the weather and
  // outdoor reflection capture aligned with the landscape, also in chase.
  environment.activeCamera=temporal.landscapeCamera;
  sky?.setCloudCamera?.(temporal.landscapeCamera);
 }
 function add(mesh,part){
  temporal.add(mesh,part);
  if(state.refresh&&part.material?.userData?.clipMin&&!part.userData.compactTerrain)ground.push(mesh);
  if(state.capture&&interior.has(part))draws.push(mesh);
 }
 function prepare(){
  temporal.prepare();
  if(state.refresh)environment.renderList=ground.slice();
  if(state.capture)state.current.renderList=cabinColour.collect(draws).slice();
  const canvas=scene.getEngine().getRenderingCanvas();
  canvas.dataset.meProbe=String(count);
 }
 function end(){
  temporal.end();
  if(scheduled)scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(scheduled[0]),scheduled.length);
  if(state.capture)scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(state.current),1);
 }
 return {begin,add,prepare,end,state,dispose(){
  skyForScene(scene)?.setCloudCamera?.(null);
  temporal.dispose();
  cabinColour.dispose();state.mirrorColour.dispose();
  state.sunList.dispose();state.panelList.dispose();
  state.lighting?.dispose();
  filtered.dispose();
  outdoor.dispose();
  for(const probe of probes)probe.dispose();
  delete scene.mePass;
 }};
}
