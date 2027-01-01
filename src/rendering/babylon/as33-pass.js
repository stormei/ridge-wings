import {probeBlocks} from '../../scenery/terrain/visibility-wasm.js';
import {atmosphereTier} from './atmosphere-profile.js';
import {createDepthList,createColourList,updatePassList} from './as33-depth.js';
import {reflectsInMeCockpit} from '../../../aircraft/as33-me/reflection-surface.js';
import {createMeEnvironment,probeSize} from './as33-pmrem.js';
import {createMeLighting} from './as33-lighting.js';
import {skyForScene} from './sky.js';
import {createMeTemporal} from './as33-temporal.js';
import {ReflectionProbe} from '@babylonjs/core/Probes/reflectionProbe.js';
import {Matrix,Vector4,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';

const eye=new Vector3(0,.735,-1.35);
const panelEye=new Vector3(0,.687,-1.223);

// A travelling glider does not move its pilot relative to the panel.
export function cabinEyePosition(out,camera,worldToModel){
 return Vector3.TransformCoordinatesToRef(camera.position,worldToModel,out);
}

// Alternate the eye and forward captures. A static view needs little work,
// but a moving head, bank or change in sunlight invalidates the radiance.
export function cabinInterval(travel,turn,lightChange,settled=false){
 if(travel>.018||turn>.055||lightChange>.10)return 145;
 // Only back off after both captures have been populated twice. Keep the
 // normal cadence for small head shifts and gradual changes in the weather.
 return settled&&travel<.003&&turn<.012&&lightChange<.025?570:380;
}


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

// The outdoor probe shares a single index range across all six faces.
// Trim only complete invisible bands from either end of each face, keeping
// triangle order, seams and shoreline holes intact. The main camera uses
// a different submesh and is never trimmed by the probe.
export function terrainFaceRanges({boxes,data,visible,bands,width},eye,world,mask=63){
 const ranges=Array.from({length:6},()=>({start:Infinity,end:0}));
 const lo=new Vector3(),hi=new Vector3(),corner=new Vector3();
 const bounds={minimumWorld:lo,maximumWorld:hi};
 const transform=world.m?world:Matrix.FromArray(world.elements);
 const native=probeBlocks(data,eye,transform);
 for(let i=0;i<boxes.length;i++){
  if(!visible[i])continue;
  const row=Math.floor(i/width);
  if(!native){
   const {min,max}=boxes[i];
   lo.setAll(Infinity);hi.setAll(-Infinity);
   for(let j=0;j<8;j++){
    Vector3.TransformCoordinatesFromFloatsToRef(j&1?max.x:min.x,j&2?max.y:min.y,j&4?max.z:min.z,transform,corner);
    lo.minimizeInPlace(corner);hi.maximizeInPlace(corner);
   }
  }
  for(let face=0;face<6;face++){
   const range=ranges[face];
   if(!(mask&(1<<face))||range.end>bands[row]||(native?!(native[i]&(1<<face)):!boxOverlapsFace(face,eye,bounds)))continue;
   range.start=Math.min(range.start,bands[row]);
   range.end=bands[row+1];
  }
 }
 return ranges;
}

// An inclined rail can cross the world AABB of a face without crossing
// the face itself. Reject only if one separating plane excludes all eight
// transformed corners. Retain seam crossings and near-eye hardware.
export function cornersOverlapFace(face,p,corners,margin=.02){
 const axis=face>>1,sign=face===0||face===3||face===5?1:-1;
 let remaining=15;
 for(let i=0;i<corners.length;i++){
  const c=corners[i],x=c.x-p.x,y=c.y-p.y,z=c.z-p.z;
  const forward=sign*(axis===0?x:axis===1?y:z)+margin;
  const u=axis===0?y:x,v=axis===2?y:z;
  if(forward>=u)remaining&=~1;
  if(forward>=-u)remaining&=~2;
  if(forward>=v)remaining&=~4;
  if(forward>=-v)remaining&=~8;
  if(!remaining)return true;
 }
 return false;
}

// Only panelReturn in as33-shaders.js samples the forward probe. In model
// coordinates its ray ends on an ellipse centred at (0,-.107,.20529)
// relative to panelEye. Allow the full 1.09 ellipse, 49 mm depth
// refinement in any direction and extra room for the mip 0/1 footprint.
// Reject only if all corners fail the same plane, including in a bank.
export function inPanelCone(corners,origin,inverse){
 const m=inverse.m??inverse.elements;
 let outside=15;
 for(const c of corners){
  const dx=c.x-origin.x,dy=c.y-origin.y,dz=c.z-origin.z;
  const x=m[0]*dx+m[4]*dy+m[8]*dz;
  const y=m[1]*dx+m[5]*dy+m[9]*dz;
  const z=m[2]*dx+m[6]*dy+m[10]*dz;
  if(x<=2*z+.002)outside&=~1;
  if(-x<=2*z+.002)outside&=~2;
  if(y<=z+.002)outside&=~4;
  if(-y<=3.25*z+.002)outside&=~8;
  if(!outside)return true;
 }
 return false;
}

// panelReturn samples only the tilted instrument ellipse. Test its
// farthest point against each cube side plane in the captured pose.
// Expand by the 49 mm depth correction plus 21 mm for the two filtered
// mip levels (under 4% of a ray shorter than 0.5 m). Translation cancels.
export function panelFaceMask(pose){
 const m=pose.m??pose.elements;
 let mask=0;
 faces:for(let face=0;face<6;face++){
  const axis=face>>1,sign=face===0||face===3||face===5?1:-1;
  for(let side=0;side<3;side++){
   if(side===axis)continue;
   for(let s=-1;s<=1;s+=2){
    const x=sign*m[axis]+s*m[side];
    const y=sign*m[4+axis]+s*m[4+side];
    const z=sign*m[8+axis]+s*m[8+side];
    const centre=-.107*y+.20529*z;
    const reach=1.09*Math.hypot(.20*x,.19*(y+.157*z));
    if(centre+reach+.070*Math.hypot(x,y,z)<0)continue faces;
   }
  }
  mask|=1<<face;
 }
 return mask;
}

// A one-shot target forces a complete mesh and shadow readiness walk
// by default. Keep it for explicit readiness queries. During rendering
// Mesh.render checks the active material per submesh and shadow passes
// check their own casters. Retain the one-shot pipeline wait guarantee.
export function reflectionReady(mesh,_rate,checking){
 return mesh.isReady(checking);
}

// Compute visibility before packing rigid parts. Two fittings on opposite
// rails can share a draw without making the empty gap visible in four
// more directions. The cabin and pupil share a local origin, so a 1 mm
// margin covers projection roundoff. World-space terrain keeps 2 cm.
export function cabinFaceMask(p,box){
 let mask=0;
 for(let face=0;face<6;face++){
  if(boxOverlapsFace(face,p,box)&&cornersOverlapFace(face,p,box.vectorsWorld,.001))mask|=1<<face;
 }
 return mask;
}

function filterCabin(probe,masks){
 const faces=Array.from({length:6},()=>[]);
 probe.cubeTexture.getCustomRenderList=(face,list,count)=>{
  if(!list)return null;
  const out=faces[face],bit=1<<face;
  out.length=0;
  for(let i=0;i<count;i++)if((masks.get(list[i])??63)&bit)out.push(list[i]);
  return out;
 };
}

// One 512 px face per scheduled capture. All six faces must be
// complete before the mirror or the first GGX level sees the new texture.
export const outdoorMasks=Object.freeze([1,16,2,32,4,8]);
// Standard Bjorli skies can render two faces per submission. Keep the
// vertical pair together so the expensive bottom face shares the sky face.
const pairedMasks=Object.freeze([1|16,2|32,4|8]);
export function outdoorSchedule(localBudget,tier){
 return localBudget?(tier===3?outdoorMasks:pairedMasks):null;
}
function filterOutdoor(probe,terrainRanges,selection){
 if(selection){
  // Babylon still binds all six faces. Suppress both clearing and drawing
  // the inactive ones so previous chunks survive in the staging cube.
  const target=probe.cubeTexture;
  target.onBeforeRenderObservable.add(face=>{target.skipInitialClear=!(selection.mask&(1<<face));});
  target.onAfterUnbindObservable.add(()=>{target.skipInitialClear=false;});
 }

 const faces=Array.from({length:6},()=>[]);
 probe.cubeTexture.getCustomRenderList=(face,list,count)=>{
  if(!list)return null;
  const out=faces[face],p=probe.position;
  out.length=0;
  if(selection&&!(selection.mask&(1<<face)))return out;
  for(let i=0;i<count;i++){
   const part=list[i];
   if(i>=2){ // Sky and reflected clouds are always visible.
    const info=part.getBoundingInfo(),b=info.boundingSphere,c=b.centerWorld;
    if(!overlapsFace(face,c.x-p.x,c.y-p.y,c.z-p.z,b.radiusWorld))continue;
    const range=terrainRanges?.get(part)?.ranges[face];
    if(range){
     if(range.end<=range.start)continue;
     const sub=part.subMeshes[0];
     sub.indexStart=range.start;
     sub.indexCount=range.end-range.start;
    }
   }
   out.push(part);
  }
  return out;
 };
}

// Opaque cabin draws supply two spatial probes. Glass is excluded from both.
// A separate render list keeps the transmissive receivers out of both.
export function createMePass(scene,root,rig,optimized=false){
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
 const cabinMasks=new WeakMap();
 const probes=[0,1].map(i=>{
  const probe=new ReflectionProbe('Me cockpit '+i,i===0?512:256,scene,true,true,true);
  filterCabin(probe,cabinMasks);
  scene.flightGraph?.register(probe.cubeTexture,'cabin');
  const target=probe.cubeTexture;
  target.clearColor=new Color4(0,0,0,0);
  target.refreshRate=0;
  target.customIsReadyFunction=reflectionReady;
  target.renderParticles=false;
  target.onBeforeBindObservable.add(()=>{
   // Only the full cabin cube warrants an extra submission. Queue the
   // smaller panel capture with the weather and submit both before the
   // cockpit changes the shared materials back to the pilot camera.
   const engine=scene.getEngine();
   if(i===0&&engine.isWebGPU)engine.flushFramebuffer();
   state.capturing=true;
  });
  target.onAfterUnbindObservable.add(()=>{state.capturing=false;});
  return probe;
 });
 // Capture only scenery, before the interior probes sample the new light.
 // The mirror and GGX projection both sample level zero explicitly.
 // Only the interior probes require a hardware mip chain.
 const terrainRanges=new WeakMap(),selection={mask:63};
 const split=outdoorSchedule(skyForScene(scene)?.localBudget,atmosphereTier);
 const outdoorProbes=Array.from({length:split?2:1},()=>{
  const probe=new ReflectionProbe('Me outdoor',probeSize,scene,false,true,true);
  filterOutdoor(probe,terrainRanges,split?selection:null);
  const environment=probe.cubeTexture;
  // The sky is at reverse depth zero. Let terrain reject hidden sky pixels.
  environment.setRenderingOrder(0,(a,b)=>{
   const x=a.getMesh(),y=b.getMesh();
   if(x===y)return 0;
   if(x===ground[0])return 1;
   if(y===ground[0])return -1;
   return x.material.uniqueId-y.material.uniqueId;
  });
  environment.refreshRate=0;
  environment.renderParticles=false;
  return probe;
 });
 let outdoor=outdoorProbes[0],environment=outdoor.cubeTexture;
 const probeBands=new URLSearchParams(globalThis.location?.search).get('probeBands')==='1';
 const filtered=createMeEnvironment(scene,environment,probeBands);
 for(const probe of outdoorProbes)scene.flightGraph?.register(probe.cubeTexture,'reflection');
 for(const t of filtered.targets)scene.flightGraph?.register(t,'filter');
 const capturedWind=new Vector4();
 const center=new Vector3(),solar=new Vector3(),draws=[],ground=[];
 const currentPose=Matrix.Identity(),panelPose=Matrix.Identity(),anchorWorld=Matrix.Identity(),rootWorld=Matrix.Identity();
 const state=scene.mePass={optimized,origin:new Vector3(),currentBasis:Matrix.Identity(),panelBasis:Matrix.Identity(),worldToModel:Matrix.Identity(),probe:new Vector4(),captureOrigin:new Vector3(),railSun:new Vector4(),localSky:new Vector3(),jitter:new Vector4(),
  outdoor:environment,filtered:filtered.texture,cubeView:{isCubeCamera:true},ground,capturing:false,foreground,airframe,interior,current:probes[0].cubeTexture,panel:probes[1].cubeTexture};
 if(rig){
  state.lighting=createMeLighting(scene,rig);
  state.sun=rig.sun;
 }
 state.rigid=new WeakMap();
 const aircraft={root,origin:state.origin,optimized};
 state.sunList=createDepthList(scene,state.rigid,null,aircraft);
 state.panelList=createDepthList(scene,state.rigid,null,aircraft);
 // Each camera needs its own selection and index buffer. The mirror
 // includes the rear airframe, while the probe sees only cabin reflectors.
 const cabinColour=createColourList(scene,state.rigid,aircraft);
 state.mirrorColour=createColourList(scene,state.rigid,aircraft);
 const temporal=createMeTemporal(scene,state,anchor,aircraft);
 // Keep the previous atlas live until all eleven new bands are ready.
 // Cold start stays synchronous. Finish convolution only after the
 // staging cube is complete. The published atlas stays live meanwhile.
 const stages=[[filtered.targets[1]],filtered.targets.slice(2)];
 let heldFilter=false,pending=0,chunk=0,scheduled=null,publish=false,captureId=0;
 let lastOutdoor=-Infinity,last=-Infinity,count=0,lastLight=0;
 let cabinDue,outdoorDue,visibleFaces=63;
 const inverse=state.worldToModel;
 const head=new Vector3(),look=new Vector3(),priorLook=new Vector3(),priorPosition=new Vector3(),up=new Vector3(),priorUp=new Vector3();
 function begin(camera,mirror=false,water){
  const sky=skyForScene(scene);
  const now=performance.now();
  // The landscape backdrop uses the same scenery resolve without the
  // empty multisample, eye-depth and transmission passes in Explorer.
  const receivers=root.visible&&!camera.userData.landscapeOnly;
  const enabled=camera.near<.05&&receivers;
  Vector3.FromArrayToRef(camera.world.m,8,look);
  Matrix.FromArrayToRef(anchor.matrixWorld.elements,0,anchorWorld);
  Vector3.FromArrayToRef(anchorWorld.m,4,up).normalize();
  const light=state.sun?.intensity??0;
  anchorWorld.invertToRef(inverse);
  const skyDirection=sky?.directionalSky;
  state.localSky.set(skyDirection?.x??0,skyDirection?.y??1,skyDirection?.z??0);
  Vector3.TransformNormalToRef(state.localSky,inverse,state.localSky).normalize();
  state.panelLighting=enabled&&!!rig?.panelLighting;
  state.lighting?.sync(state.origin,sky);
  cabinEyePosition(head,camera,inverse);
  const interval=cabinInterval(Vector3.Distance(head,priorPosition),
   Math.max(Vector3.Distance(look,priorLook),Vector3.Distance(up,priorUp)),Math.abs(light-lastLight),count>=4);
  const wantCabin=enabled&&now-last>(count<2?90:interval);
  sky?.aircraftShadow?.update(sky,state.origin,state.panelLighting?rig.weatherDirect:undefined);
  scheduled=null;
  const continuing=!!(chunk||pending);
  const outdoorInterval=enabled?1000:1500;
  const wantOutdoor=continuing||!!sky&&receivers&&now-lastOutdoor>outdoorInterval;
  // Keep the original cadence when the scheduler moves a capture a
  // frame or two. Drop stale debt on a pause or a change of view.
  if(!wantCabin)cabinDue=undefined;
  else cabinDue??=now;
  if(continuing||!wantOutdoor)outdoorDue=undefined;
  else outdoorDue??=now;
  const schedule=scene.flightBudget?.captures(wantCabin,wantOutdoor,continuing,count<2,!Number.isFinite(lastOutdoor),mirror);
  const capture=schedule?.cabin??wantCabin;
  const advance=schedule?.outdoor??wantOutdoor;
  state.refresh=advance&&!pending;
  // A cube capture already excludes the lake. Convolution can also
  // cost several ms, but does not need the current water image.
  water?.begin(camera);
  publish=false;
  if(state.refresh){
   if(!chunk){
    captureId++;
    const warm=Number.isFinite(lastOutdoor);
    if(split&&warm){
     outdoor=outdoor===outdoorProbes[0]?outdoorProbes[1]:outdoorProbes[0];
     environment=outdoor.cubeTexture;
    }
    Matrix.FromArrayToRef(root.matrixWorld.elements,0,rootWorld);
    Vector3.TransformCoordinatesFromFloatsToRef(0,1.2,0,rootWorld,center);
    outdoor.position.set(center.x,center.y,center.z);
    capturedWind.copyFrom(sky.wind);
    const ready=filtered.prepare(environment);
    if(ready)lastOutdoor=Math.max(outdoorDue,now-.25*outdoorInterval);
    outdoorDue=undefined;
    if(ready&&warm){
     if(split)chunk=1;
     else pending=1;
    }else scheduled=[environment,...filtered.targets];
   }
   ground.length=0;
   ground.push(sky.sky,sky.reflected);
   environment.resetRefreshCounter();
   selection.mask=chunk?split[chunk-1]:63;
   if(chunk){
    sky.reflected.material.setVector4('wind',capturedWind);
    if(chunk===split.length){chunk=0;pending=1;}
    else chunk++;
   }
   publish=!chunk;
   scheduled??=publish?[environment,filtered.targets[0]]:[environment];
  }else if(advance&&pending){
   // Yield at most one granted slot per stage. Keep the complete
   // previous atlas bound until the final pack, including during a cut.
   if(water?.active&&!heldFilter){
    heldFilter=true;
    water.stats.filterDeferrals++;
   }else{
    heldFilter=false;
    scheduled=stages[pending-1];
    // Split only the first warm convolution. Leave pending on that
    // stage until both halves have actually submitted their draws.
    if(filtered.split&&pending===1)filtered.split.begin();
    else pending=pending===stages.length?0:pending+1;
   }
  }
  if(scheduled)scene.customRenderTargets.push(...scheduled);
  draws.length=0;
  if(capture){
   priorLook.copyFrom(look);priorUp.copyFrom(up);priorPosition.copyFrom(head);lastLight=light;
   const forward=count%2===1;
   (forward?panelPose:currentPose).copyFrom(anchorWorld);
   visibleFaces=forward?panelFaceMask(panelPose):63;
   const probe=probes[count%2];
   state.target=probe.cubeTexture;
   Vector3.TransformCoordinatesToRef(forward?panelEye:eye,anchorWorld,center).subtractInPlace(state.origin);
   state.captureOrigin.copyFrom(center);
   probe.position.set(center.x,center.y,center.z);
   state.target.resetRefreshCounter();
   scene.customRenderTargets.push(state.target);
   last=Math.max(cabinDue,now-.25*interval);
   cabinDue=undefined;
   count++;
  }
  Vector3.TransformCoordinatesToRef(eye,anchorWorld,center).subtractInPlace(state.origin);
  state.probe.set(center.x,center.y,center.z,enabled?(count>=2?1:0):-1);
  inverse.multiplyToRef(currentPose,state.currentBasis);
  // Panel intersections are computed directly in model coordinates.
  state.panelBasis.copyFrom(panelPose);
  if(state.sun&&enabled){
   const light=state.sun;
   const a=light.position,b=light.target.position;
   solar.set(a.x-b.x,a.y-b.y,a.z-b.z);
   const local=Vector3.TransformNormalToRef(solar,inverse,solar).normalize();
   state.railSun.set(local.x,local.y,local.z,Math.min(.9,.24*light.intensity));
  }else state.railSun.set(0,0,0,0);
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
  if(state.capture&&interior.has(part)){
   const box=mesh.getBoundingInfo().boundingBox;
   if(state.target===state.panel&&!inPanelCone(box.vectorsWorld,state.captureOrigin,inverse))return;
   const mask=visibleFaces&cabinFaceMask(state.captureOrigin,box);
   if(!mask)return;
   cabinMasks.set(mesh,mask);
   draws.push(mesh);
  }
 }
 function addProbeTerrain(mesh,bands,world){
  if(bands&&mesh.subMeshes.length===1&&scene.getEngine().compatibilityMode){
   // Compute all six face bounds once per fixed probe position. A
   // shifted ring or a repacked clip hole invalidates the selection.
   const old=terrainRanges.get(mesh);
   if(old?.captureId!==captureId||old.bands!==bands||!old.world.equals(world)){
    const ranges=terrainFaceRanges(bands,outdoor.position,world);
    terrainRanges.set(mesh,{captureId,bands,world:world.clone(),ranges});
   }
  }else terrainRanges.delete(mesh);
  ground.push(mesh);
 }
 function prepare(){
  temporal.prepare();
  if(state.refresh)updatePassList(environment,ground);
  if(state.capture)updatePassList(state.target,cabinColour.collect(draws,cabinMasks));
  const canvas=scene.getEngine().getRenderingCanvas();
  canvas.dataset.meProbe=String(count);
  canvas.dataset.mePanelCaptures=String(Math.floor(count/2));
 }
 function end(){
  temporal.end();
  if(filtered.split&&scheduled===stages[0]&&filtered.split.finish())pending=2;
  if(publish)state.outdoor=environment;
  if(scheduled)scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(scheduled[0]),scheduled.length);
  if(state.capture)scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(state.target),1);
 }
 // A briefing draw must not publish stationary reflections in flight.
 function resetCabin(){
  count=0;last=-Infinity;cabinDue=undefined;
 }
 return {begin,add,addProbeTerrain,prepare,end,state,resetCabin,dispose(){
  skyForScene(scene)?.setCloudCamera?.(null);
  temporal.dispose();
  cabinColour.dispose();state.mirrorColour.dispose();
  state.sunList.dispose();state.panelList.dispose();
  state.lighting?.dispose();
  filtered.dispose();
  for(const probe of outdoorProbes)probe.dispose();
  for(const probe of probes)probe.dispose();
  delete scene.mePass;
 }};
}
