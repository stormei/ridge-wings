import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {smoothstep} from '../scenery/terrain/terrain-math.js';

export function groundShadowSettings(position,sun,ground){
 if(sun.y<=.035)return {strength:0,extent:28};
 let distance=0;
 for(let i=0;i<8;i++){
  const height=ground(position.x-sun.x*distance,position.z-sun.z*distance);
  if(!Number.isFinite(height))return {strength:0,extent:28};
  distance=Math.max(0,(position.y-height)/sun.y);
 }
 const separation=distance*sun.y;
 return {strength:.68*(1-smoothstep(separation,100,650))*smoothstep(sun.y,.035,.16),extent:28+Math.min(separation,650)*.025,radius:1.5+Math.min(separation,650)*.025};
}

// A proxy shares the deformed vertex buffers. It only participates in
// the world shadow pass, leaving cockpit colour and depth independent.
export function createAircraftGroundShadow(scene,aircraft,generator){
 const group=new TransformNode('AIRCRAFT_GROUND_SHADOW',scene);
 const material=new StandardMaterial('Shadow only',scene);
 material.disableColorWrite=true;material.disableDepthWrite=true;material.backFaceCulling=false;
 const copies=[];
 for(const source of aircraft.getChildMeshes()){
  if(!source.geometry||!source.metadata?.groundShadowCaster&&!/^(fuselage|wing_[lr]_p18|tailplane_p18|nose_p18|tyre|wings|hstab|RUDDER_|ELEVATOR_|AILERON_|AIRBRAKE_|GEAR_|canopyframe$)/i.test(source.name))continue;
  const copy=new Mesh(source.name+' shadow',scene);
  source.geometry.applyToMesh(copy);
  copy.material=material;copy.layerMask=1;copy.parent=group;
  generator?.addShadowCaster(copy);
  copies.push({source,copy});
 }
 return {
  update(enabled){
   group.setEnabled(enabled);
   if(!enabled)return;
   aircraft.computeWorldMatrix(true);
   for(const {source,copy} of copies){
    copy.isVisible=source.isVisible&&source.isEnabled();
    if(source.geometry!==copy.geometry)source.geometry.applyToMesh(copy);
    copy.freezeWorldMatrix(source.computeWorldMatrix(true));
   }
  },
  dispose(){
   for(const {copy} of copies)generator?.removeShadowCaster(copy);
   group.dispose();material.dispose();
  },
  get count(){return copies.length;}
 };
}
