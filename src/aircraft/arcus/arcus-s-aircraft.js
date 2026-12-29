import {loadFlightGLTF} from '../flight-gltf.js';
import {FlightPart} from '../flight-part.js';
import {AircraftMap} from '../gltf-materials.js';
import {Vector3,Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {refineArcusHandle} from './arcus-handle-geometry.js';
import {prepareArcusPlacards} from './arcus-placard-surface.js';

import {bindArcusAsiDepth} from './arcus-asi-depth.js';
import {bindArcusControls} from '../../../aircraft/arcus-s/aircraft-controls.mjs';
import {ARCUS_ESTIMATES} from './arcus-s-config.js';
import {createArcusCockpitFinish} from './arcus-s-finish.js';
import {finishArcusExterior} from './arcus-exterior-finish.js';
import {repairArcusAirbrakeNormals} from './arcus-airbrake-finish.js';
import {chooseArcusLod,arcusFlexUpdateHz} from './arcus-motion-policy.js';
import {arcusDisplayKey,paintArcusDisplay} from './arcus-display-finish.js';
import {applyArcusAsiReference,finishArcusAsiReference} from './arcus-asi-reference.js';
import {applyArcusInstrumentFinish,finishArcusInstruments} from './arcus-instrument-finish.js';
import {refineArcusInteriorShell} from './arcus-interior-shell.js';
import {bindArcusSidewallContact} from './arcus-sidewall-contact.js';
import {refineArcusControlFitting} from './arcus-control-fittings.js';
import {createArcusYawStrings} from './arcus-yaw-string.js';
export {ARCUS_S} from './arcus-s-config.js';
const clamp=(v,a=-1,b=1)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:0));
export function prepareArcus(model,{anisotropy=1,reflection=null,lod=0,instrumentGlass=null,createCanopy=null,exteriorSurface=null,cockpitAssets=null,asiReference=true,instrumentFinish=true}={}){
 const glass=[],geometries=new Set(),materials=new Set(),textures=new Set();let triangles=0;
 const finish=createArcusCockpitFinish({instrumentGlass});
 model.updateMatrixWorld(true);
 const cg=model.getObjectByName('PHYSICS_CG');if(!cg)throw Error('Arcus missing PHYSICS_CG');
 const reference=Vector3.TransformCoordinates(cg.node.getAbsolutePosition(),model.node.getWorldMatrix().clone().invert());
 // Preserve the exported hierarchy and metre scale. Only offset its root to the
 // documented visual reference (placeholder CG); +Z is already host forward.
 model.position.subtractInPlace(reference);model.updateMatrixWorld(true);
 model.traverse(o=>{if(!o.isMesh)return;
  geometries.add(o.geometry);
  if(lod===0&&cockpitAssets){for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const t of Object.values(m))if(t instanceof AircraftMap&&t!==reflection&&!cockpitAssets.owns(t))textures.add(t);}cockpitAssets.apply(o);}
  if(lod===0&&cockpitAssets&&asiReference){
   geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
   const applied=instrumentFinish?applyArcusInstrumentFinish(o):applyArcusAsiReference(o);
   if(applied&&(o.material.userData.arcusAsiRole==='panel'||o.material.userData.arcusInstrumentRole==='panel'))o.material.userData.arcusAsiPanelMatrix=o.node.getWorldMatrix().multiply(model.node.getWorldMatrix().clone().invert());
  }
  if(lod===0&&cockpitAssets&&asiReference&&instrumentFinish){refineArcusControlFitting(o);refineArcusHandle(o);}
  if(lod===0&&cockpitAssets&&asiReference&&instrumentFinish)refineArcusInteriorShell(o);
  if(lod===0&&cockpitAssets)prepareArcusPlacards(o,{solid:asiReference&&instrumentFinish});
  triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;geometries.add(o.geometry);
  repairArcusAirbrakeNormals(o);
  const ms=Array.isArray(o.material)?o.material:[o.material];
  exteriorSurface?.bindMesh(o,lod);geometries.add(o.geometry);
  const glazing=ms.some(m=>(m.transparent||m.transmission>0)&&(/glass|glaz|acrylic|canopy|optical/i.test(m.name)));
  const decal=ms.some(m=>m.alphaTest>0||/decal/i.test(m.name));
  o.userData.foregroundCastsShadow=!glazing&&!decal;o.castShadow=false;o.receiveShadow=!glazing;
  o.userData.groundShadowCaster=!glazing&&!decal&&/^(Fuselage|WING_[LR]$|WINGLET_|TAILPLANE|ELEVATOR_|RUDDER$|AILERON_|FLAP_)/i.test(o.name);
  if(glazing){
   o.userData.glass=true;o.renderOrder=3;
   // Instrument lenses belong in the normal aircraft pass, where the panel
   // and fuselage depth-buffer occlude them. Only canopy sheets need the
   // separate transmission compositor (whose output has no depth buffer).
   const instrumentLens=ms.some(m=>/^Instrument cover \| optical glass/.test(m.name));
   if(instrumentLens)o.userData.arcusInstrumentLens=true;
   else{o.userData.arcusAuthoredGlass=true;glass.push(o);}
  }
  if(decal){o.renderOrder=2;o.userData.foregroundCastsShadow=false;}
  if(ms.some(m=>/^Dial artwork \|/.test(m.name))||/NEEDLE/.test(o.name)){
   // As on ASK21, sub-mm artwork/pointers must not self-shadow as solid cards.
   o.userData.foregroundCastsShadow=false;o.castShadow=false;o.receiveShadow=false;
  }
  for(const m of ms){if(!m.userData.arcusRuntimeFinished){
    // Retain ownership of embedded maps detached by the ASK21 finish.
    for(const t of Object.values(m))if(t instanceof AircraftMap&&t!==reflection&&!cockpitAssets?.owns(t))textures.add(t);
    cockpitAssets?.applyArtwork(m);
    if(reflection&&(m.surface==='pbr'||m.surface==='coated')){m.envMap=reflection;m.envMapIntensity=.35;}
    const asiRole=m.userData.arcusAsiRole,instrumentRole=m.userData.arcusInstrumentRole,instrumentLayout=m.userData.arcusInstrumentLayout,instrumentSeat=m.userData.arcusInstrumentSeat;
    finish.apply(m);
    finishArcusExterior(m);
    exteriorSurface?.apply(m);
    if(asiRole){m.userData.arcusAsiRole=asiRole;finishArcusAsiReference(m);}
    if(instrumentRole){Object.assign(m.userData,{arcusInstrumentRole:instrumentRole,arcusInstrumentLayout:instrumentLayout,arcusInstrumentSeat:instrumentSeat});finishArcusInstruments(m);}
    m.userData.arcusRuntimeFinished=true;
   }materials.add(m);if(glazing)m.depthWrite=false;
   for(const t of Object.values(m))if(t instanceof AircraftMap&&t!==reflection){if(!cockpitAssets?.owns(t))textures.add(t);t.anisotropy=Math.max(1,Math.min(/^LOD\d decal \| LIVERY_/.test(m.name)&&t===m.map?16:8,anisotropy));}
  }
 });
 exteriorSurface?.finishLod?.(lod);
 if(lod===0&&triangles>=100000)throw Error(`Arcus LOD0 exceeds budget: ${triangles}`);
 // The source helper owns cloned flex buffers. Collect both original and clone
 // geometry so unloading releases every allocation without editing source data.
 const controls=bindArcusControls(model,{cockpit:{displayKey:arcusDisplayKey,displayPainter:paintArcusDisplay,displayInterval:100}});model.traverse(o=>{if(o.geometry)geometries.add(o.geometry);});
 if(lod===0&&cockpitAssets&&asiReference&&instrumentFinish)bindArcusAsiDepth(model);
 const sidewallContact=lod===0&&cockpitAssets?bindArcusSidewallContact(model):null;
 const canopy=createCanopy?.(model)??null;
 const sticks=[];model.traverse(node=>{if(/^(FRONT|REAR) \| STICK$/.test(node.userData.simulator_node_name??node.name))sticks.push({node,rest:node.quaternion.clone(),pitch:(node.userData.stick_pitch_deg??18)*Math.PI/180,roll:(node.userData.stick_roll_deg??12)*Math.PI/180});});
 const stickPitch=new Quaternion(),stickRoll=new Quaternion(),stickX=new Vector3(1,0,0),stickZ=new Vector3(0,0,-1);
 const grips=sticks.map(({node})=>{let grip;node.traverse(o=>{if(o.isMesh&&(Array.isArray(o.material)?o.material:[o.material]).some(m=>m.name==='Controls17 | moulded grip'))grip=o;});if(!grip)return null;grip.geometry.computeBoundingBox();return {node,mesh:grip,point:grip.geometry.boundingBox.min.add(grip.geometry.boundingBox.max).scale(.5)};});
 const brakes=[];model.traverse(o=>{if(o.userData.control_role==='stick-mounted wheel brake; optional simulator binding')brakes.push({node:o,q:o.quaternion.clone(),axis:new Vector3(1,0,0),angle:(o.userData.visual_travel_degrees??12)*Math.PI/180});});
 let disposed=false;
 return {model,controls,glass,triangles,reference,canopy,sidewallContact,finishCounts:finish.counts,
  getStickGrip(seat,position,quaternion){const grip=grips[seat];if(!grip)return false;Vector3.TransformCoordinatesToRef(grip.point,grip.mesh.node.getWorldMatrix(),position);grip.node.node.getWorldMatrix().decompose(null,quaternion);return true;},
  getPilotEye(seat=0,target=new Vector3()){model.updateWorldMatrix(true,true);const eye=model.getObjectByName(seat?'REAR_COCKPIT_CAMERA':'COCKPIT_CAMERA');if(!eye)throw Error('Missing Arcus pilot eye');target.copyFrom(eye.node.getAbsolutePosition());return model.parent?.node?Vector3.TransformCoordinatesToRef(target,model.parent.node.getWorldMatrix().clone().invert(),target):target;},
  wheelBrake(value){for(const b of brakes)b.node.quaternion.copyFrom(b.q).multiplyInPlace(Quaternion.RotationAxis(b.axis,clamp(value,0,1)*b.angle));},
  // Correct the cockpit presentation independently of the supplied helper's
  // wing/elevator mapping. Both stick axes were reversed in the pilot views.
  setSticks(roll,pitch){for(const s of sticks){Quaternion.RotationAxisToRef(stickX,-clamp(pitch)*s.pitch,stickPitch);Quaternion.RotationAxisToRef(stickZ,-clamp(roll)*s.roll,stickRoll);s.node.quaternion.copyFrom(s.rest).multiplyInPlace(stickPitch).multiplyInPlace(stickRoll);}model.updateMatrixWorld(true);},
  dispose(){if(disposed)return;disposed=true;controls.resetFlightData();model.dispose();canopy?.dispose();finish.dispose();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}
 };
}
export async function loadArcus(scene,options={}){
 const root=new FlightPart(scene,'Arcus');root.name='ARCUS_S_RUNTIME';const levels=new Map(),pending=new Map();let disposed=false,desired=0,current=-1,seat=0,elapsed=1,flex=0,flexCostMs=0,lastState={},lastData=null,cockpitMode=false;
 async function load(lod){if(levels.has(lod))return levels.get(lod);if(pending.has(lod))return pending.get(lod);
  const task=(async()=>{
   const gltf=await (options.loadAsset??loadFlightGLTF)(scene,`/models/arcus-s/arcus-s-lod${lod}.glb`,options);
   let api;
   try{
    api=prepareArcus(gltf.scene,{...options,lod});
    const release=api.dispose;
    api.dispose=()=>{release();gltf.dispose?.();};
    if(disposed){api.dispose();return null;}
    api.canopy?.setCockpit(cockpitMode);api.model.visible=false;
    root.attach(api.model);levels.set(lod,api);return api;
   }catch(error){if(api)api.dispose();else gltf.dispose?.();throw error;}
  })();
  pending.set(lod,task);try{return await task;}finally{pending.delete(lod);}
 }
 let first,yawStrings;
 try{
  first=await load(0);
  current=0;first.model.visible=true;
  yawStrings=createArcusYawStrings(first.model);
  if(first.triangles+yawStrings.triangles>=100000)throw Error('Arcus yaw strings exceed LOD0 triangle budget');
 }catch(error){
  yawStrings?.dispose();first?.dispose();root.dispose();
  options.exteriorSurface?.dispose();options.cockpitAssets?.dispose();
  throw error;
 }
 const state={aileron:0,elevator:0,rudder:0,flaps:0,airbrake:0,gear:1,canopy:0,lock:0,frontWindow:0,rearWindow:0,trim:0,tow:0,vent:0,frontPedals:0,rearPedals:0,lighting:1,wheelBrake:0};
 function apply(api,s,force=false){const c=api.controls,old=lastState;const call=(key,fn)=>{if(force||s[key]!==old[key])fn();};
  call('aileron',()=>c.setAilerons(s.aileron));call('elevator',()=>c.setElevator(s.elevator));call('rudder',()=>c.setRudder(s.rudder));call('flaps',()=>c.setFlaps(s.flaps));call('airbrake',()=>c.setAirbrakes(s.airbrake));
  if(force||s.aileron!==old.aileron||s.elevator!==old.elevator)api.setSticks(s.aileron,s.elevator);
  // Supplied helper uses 0=down, 1=stowed, opposite JSBSim gear extension.
  call('gear',()=>c.setGear(1-s.gear));call('canopy',()=>{c.setCanopy(s.canopy);api.canopy?.setOpen(s.canopy>.001);});call('lock',()=>c.setCanopyLock(s.canopy>0?1:s.lock));
  call('frontWindow',()=>c.setWindow(1,s.frontWindow));call('rearWindow',()=>c.setWindow(2,s.rearWindow));call('trim',()=>c.setTrim(s.trim));call('tow',()=>c.setTowRelease(s.tow));call('vent',()=>c.setVentilation(s.vent));
  if(force||s.frontPedals!==old.frontPedals||s.rearPedals!==old.rearPedals)c.setPedalAdjustment(s.frontPedals,s.rearPedals);
  call('lighting',()=>c.setInstrumentLighting(s.lighting));call('wheelBrake',()=>api.wheelBrake(s.wheelBrake));
 }
 apply(first,state,true);
 return {model:root,glass:first.glass,levels,state,yawStrings,
  setCockpit(enabled){cockpitMode=!!enabled;for(const api of levels.values())api.canopy?.setCockpit(cockpitMode);},
  get currentLod(){return current;},get cockpitState(){return levels.get(current)?.controls.cockpitState;},get flexMetres(){return flex;},get flexBudget(){return {hz:arcusFlexUpdateHz(current,flexCostMs),cpuMs:flexCostMs};},
  getPilotEye(target=new Vector3()){return first.getPilotEye(seat,target);},setSeat(value){seat=value?1:0;},
  getStickGrip(seat,position,quaternion){return levels.get(current)?.getStickGrip(seat,position,quaternion)??false;},
  update(values={},dt=1/60){Object.assign(state,values);for(const k of Object.keys(state))state[k]=clamp(state[k],['gear','canopy','lock','frontWindow','rearWindow','airbrake','tow','vent','lighting','wheelBrake'].includes(k)?0:-1,1);const api=levels.get(current);apply(api,state);lastState={...state};elapsed+=dt;},
  updateFlex(loadFactor,dt){
   if(!Number.isFinite(dt)||dt<=0)return;
   const dtBounded=Math.min(dt,.1);
   const target=clamp(ARCUS_ESTIMATES.flexAtOneG+ARCUS_ESTIMATES.flexPerG*(clamp(loadFactor,-2,5)-1),-.35,1.2);
   flex+=(target-flex)*(1-Math.exp(-dtBounded/ARCUS_ESTIMATES.flexTimeConstant));
   // Source deformer preserves moving-part alignment. Close detail gets 30Hz,
   // medium/distant levels 15/8Hz, with no work while paused or unchanged.
   // no deformation work for invisible LODs or unchanging sub-mm load response.
   if(elapsed>=1/arcusFlexUpdateHz(current,flexCostMs)){elapsed=0;const api=levels.get(current);if(Math.abs((api.lastFlex??Infinity)-flex)>.002){const start=performance.now();api.controls.setWingFlex(flex,flex);flexCostMs+=(performance.now()-start-flexCostMs)*.25;api.lastFlex=flex;}}
  },
  setFlightData(data){lastData=data;levels.get(current)?.controls.setFlightData(data);},
  async selectLod(distance,cockpit=false){const next=chooseArcusLod(distance,current,cockpit);desired=next;if(disposed||next===current)return false;const api=await load(next);if(!api||disposed||desired!==next||current===next)return false;levels.get(current).model.visible=false;current=next;api.model.visible=true;apply(api,state,true);api.controls.setWingFlex(flex,flex);api.lastFlex=flex;if(lastData)api.controls.setFlightData(lastData);return true;},
  dispose(){if(disposed)return;disposed=true;yawStrings.dispose();for(const api of levels.values())api.dispose();levels.clear();root.dispose();options.exteriorSurface?.dispose();options.cockpitAssets?.dispose();}
 };
}
