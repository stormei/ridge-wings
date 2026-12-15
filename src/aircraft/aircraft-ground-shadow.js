import * as THREE from 'three';

export function groundShadowSettings(position,sun,ground){
 if(sun.y<=.035)return {strength:0,extent:28};
 let distance=0;
 for(let i=0;i<8;i++){
  const height=ground(position.x-sun.x*distance,position.z-sun.z*distance);
  if(!Number.isFinite(height))return {strength:0,extent:28};
  distance=Math.max(0,(position.y-height)/sun.y);
 }
 const separation=distance*sun.y;
 return {strength:.68*(1-THREE.MathUtils.smoothstep(separation,100,650))*THREE.MathUtils.smoothstep(sun.y,.035,.16),extent:28+Math.min(separation,650)*.025,radius:1.5+Math.min(separation,650)*.025};
}

// Layer-0 shadow-only copies allow the layer-1 aircraft to cast into the world
// pass without putting its colour/depth through the cloud temporal renderer.
export function createAircraftGroundShadow(scene,aircraft){
 const group=new THREE.Group();group.name='AIRCRAFT_GROUND_SHADOW';scene.add(group);
 const material=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:THREE.DoubleSide});
 const copies=[];
 aircraft.traverse(source=>{
  if(!source.isMesh||!source.userData.groundShadowCaster&&! /^(fuselage|wing_[lr]_p18|tailplane_p18|nose_p18|tyre|wings|hstab|RUDDER_|ELEVATOR_|AILERON_|AIRBRAKE_|GEAR_|canopyframe$)/i.test(source.name))return;
  const copy=new THREE.Mesh(source.geometry,material);copy.matrixAutoUpdate=false;copy.castShadow=true;copy.frustumCulled=false;group.add(copy);copies.push({source,copy});
 });
 return {
  update(enabled){group.visible=enabled;if(!enabled)return;aircraft.updateWorldMatrix(true,true);for(const {source,copy} of copies){let visible=true;for(let p=source;p;p=p.parent)if(!p.visible){visible=false;break;}copy.visible=visible;copy.geometry=source.geometry;copy.matrix.copy(source.matrixWorld);copy.matrixWorldNeedsUpdate=true;}},
  dispose(){group.removeFromParent();material.dispose();},
  get count(){return copies.length;}
 };
}
