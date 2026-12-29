import {PixelField} from '../../src/rendering/babylon/pixel-field.js';
import {bindAS33ExteriorLighting,prepareAS33ExteriorTrim} from './exterior-finish.js';
import {configureAS33Shadows} from './shadows.js';
import {Clamp as clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {AS33Mechanisms} from './mechanisms.js';
import {createAS33Avionics} from './avionics.js';

import {bindAS33YawString} from './cockpit-motion.js';

import {createAS33PanelControls} from '../as33-me/panel-controls.js';
import {prepareMaster} from '../as33-me/master-flight.js';
import {bindElectricPropeller} from '../as33-me/propeller.js';

export const as33Url=new URL('./AS33-18m.glb',import.meta.url).href;

export function prepareAS33({scene:model,animations,asset},{reflection=null,maxAnisotropy=1,discusFinish=null,panelLighting=true,onMacCready,drive,commands,visibility,pilot}={}){
 if(model.getObjectByName('R2_Flight_deck'))return prepareMaster({scene:model,animations,asset},{reflection,maxAnisotropy,onMacCready,drive,commands,visibility,pilot});
 prepareAS33ExteriorTrim(model);
 bindAS33ExteriorLighting(model,reflection,maxAnisotropy);
 const controls=new AS33Mechanisms(model,animations);
 const driveAction=controls.actions.get('Powerplant cycle');
 const shaftTrack=driveAction?.clip.tracks.find(track=>track.name.includes('propeller_shaft'));
 const shaft=shaftTrack&&model.getObjectByName(shaftTrack.name.split('.')[0]);
 if(driveAction&&!shaft)throw new Error('AS 33 Me propeller shaft binding missing');
 const panel=createAS33Avionics(model,{me:!!drive,onMacCready,refinedVario:discusFinish&&Boolean(model.getObjectByName('Electronic_vario_mounting_lip')?.userData.panelRefinement)});
 const panelControls=drive?createAS33PanelControls(model,{drive,navigation:panel.navigation,radioCompass:panel.radioCompass,onElectrical:panel.setFlightBus}):null;
 const finish=discusFinish?discusFinish(model,{reflection,anisotropy:maxAnisotropy,panelLighting}):null;
 configureAS33Shadows(model,true);
 const exposure=shaft&&bindElectricPropeller(shaft);
 const glass=[];
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
 model.traverse(o=>{
  if(!o.isMesh)return;
  geometries.add(o.geometry);if(o.isSkinnedMesh)skeletons.add(o.skeleton);
  for(const m of [].concat(o.material)){
   materials.add(m);
   for(const value of Object.values(m))if(value instanceof PixelField||value?.isTexture)textures.add(value);
  }
  // Select the exported transmissive primitive. Its bonded border stays opaque.
  if((o.material.surface==='coated'||o.material.isMeshPhysicalMaterial) && o.material.transmission>0){
   o.userData.as33Glass=true;
   glass.push(o);
  }
 });
 const yawString=bindAS33YawString(model);
 // Authored origin is the nose. Centre the visual on the flight dynamics frame.
 model.position.set(0,-.52,2.15);
 const eye=new Vector3(model.position.x,.816+model.position.y,-1.67+model.position.z);
 let distance=0,canopy=0,release=0,nextDisplay=0;
 return {model,glass,eye,yawString,finish,navigation:panel.navigation,radioCompass:panel.radioCompass,panelControls,
  setCockpitView(){},
  get canopyClosed(){return canopy<.01;},
  reset(){distance=canopy=release=nextDisplay=0;panel.reset();panelControls?.reset();yawString.reset();controls.gaiter();},
  pullRelease(){release=.42;},
  pose(dt,state){
   panelControls?.syncDrive();
   distance+=state.groundSpeed*dt;
   canopy=clamp(state.canopy,canopy-dt/3.2,canopy+dt/3.2);
   release=Math.max(0,release-dt);
   if(driveAction)driveAction.time=state.electricDrive?.travel??0;
   controls.pose({...state,canopy,groundDistance:distance,towRelease:Math.min(1,release*9,(.42-release)*18)},dt);
   // Compose against the authored pose each frame.
   if(shaft){
    shaft.userData.indexedRotation??=shaft.quaternion.clone();
    exposure.update(state.electricDrive?.rpm??0);
    const phase=-(state.electricDrive?.phase??0);
    if(shaft.node)shaft.userData.indexedRotation.multiplyToRef(Quaternion.RotationYawPitchRoll(0,0,phase),shaft.quaternion);
    else{shaft.quaternion.copy(shaft.userData.indexedRotation);shaft.rotateZ(phase);}
   }
  },
  // Build map/thermal data only when the instrument texture is being refreshed.
  display(now,state){
   if(now<nextDisplay&&!panel.navigation.needsDisplay)return;
   nextDisplay=now+125;
   panel.setFlightData(typeof state==='function'?state():state);
   if(drive)panel.navigation.needsDisplay=false;
  },
  dispose(){panelControls?.dispose();for(const skeleton of skeletons)skeleton.dispose();yawString.dispose();controls.poseTracks.dispose();model.parent?.remove(model);for(const group of [textures,materials,geometries])for(const item of group)item.dispose();}
 };
}

export {bindAS33ExteriorLighting} from './exterior-finish.js';
