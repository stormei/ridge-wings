// Revision 41 visuals use the supplied adapter unchanged. Flight dynamics are
// explicitly borrowed for preview until a Discus polar/mass/contacts are validated.
import {createYawStringResponse} from '../../flight/yaw-string-dynamics.js';
import {DISCUS_2B,loadDiscus2b} from '../../../aircraft/discus-2b/discus2b-aircraft.mjs';
export const DISCUS2B={...DISCUS_2B,name:'Discus-2b',intro:'DISCUS-2B R41 · VISUAL PREVIEW · LS8 PHYSICS',modelUrl:'/models/discus-2b/discus-2b-lod0.glb?v=41',wingspanM:15,modelRotationY:Math.PI,marker:'DISCUS_2B_AUTHORED',cockpitFov:78,cockpitPitchDeg:-5,initialGear:1,retractableGear:true,limits:'VISUAL PREVIEW: LS8 PHYSICS · LIVE GAUGES · RETRACTABLE GEAR'};
export async function loadAuthoredDiscus(loader,options){
 const visual=await loadDiscus2b(loader,options);
 const mesh=visual.model.getObjectByName('Yaw_string')??visual.model.getObjectByName('Yaw string');
 if(mesh){
  const positions=mesh.geometry.attributes.position,rest=positions.array.slice();
  mesh.geometry.computeBoundingBox();
  const bounds=mesh.geometry.boundingBox,length=bounds.max.z-bounds.min.z;
  const response=createYawStringResponse(1.3,.3);
  visual.yawString={update(input){
   response.update(input);
   for(let i=0;i<positions.count;i++){
    const z=rest[i*3+2],t=(bounds.max.z-z)/length;
    positions.setXYZ(i,rest[i*3]+response.leftAt(t)*length/.18,rest[i*3+1],bounds.max.z-response.aftAt(t)*length/.18);
   }
   positions.needsUpdate=true;mesh.geometry.computeVertexNormals();
  }};
 }
 return visual;
}
// Host legacy aircraft use +Z forward; the supplied adapter uses -Z forward.
// Bridge at the aircraft parent, never by modifying the authored model.
export function alignDiscusFlightFrame(aircraft){aircraft.rotateY(Math.PI);}
export function discusControlState(input,get){return {aileron:input.aileron,elevator:-get('fcs/elevator-pos-norm'),rudder:input.rudder,airbrake:get('fcs/speedbrake-pos-norm'),canopyOpen:0,wheelBrake:Math.max(get('fcs/left-brake-cmd-norm'),get('fcs/right-brake-cmd-norm'))};}
