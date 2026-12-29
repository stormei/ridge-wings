import * as THREE from 'three';
import {contactY} from './runway-pavement.js';
import {BJORLI_RUNWAY as strip} from '../scenery/bjorli/bjorli-airfield-layout.js';

const heading=strip.headingDeg*Math.PI/180,s=Math.sin(heading),c=Math.cos(heading);
export function stripHeight({x,z}){
 const dx=x-strip.centerX,dz=z-strip.centerZ;
 const along=Math.abs(dx*s-dz*c),cross=Math.abs(dx*c+dz*s);
 if(along>strip.lengthM/2+12||cross>32)return null;
 return along<=strip.lengthM/2&&cross<=strip.widthM/2 ? contactY : .05;
}

export function contactStrength(height,range){
 return 1-THREE.MathUtils.smoothstep(height,0,range);
}

// Soft occlusion under the airframe complements Babylon's directional
// shadow. Use local contact points so a lifted wing clears independently.
export function createMeGroundShadow(scene,frame){
 // The authored runway is in ENLB metres even on a flight from another site.
 const local=new THREE.Vector3(),elevation=frame?.y??0;
 const heightAt=p=>stripHeight(frame?frame.local(p,local):p);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
 gradient.addColorStop(0,'black');gradient.addColorStop(.45,'rgba(0,0,0,.55)');
 gradient.addColorStop(1,'transparent');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
 const map=new THREE.CanvasTexture(canvas),geometry=new THREE.PlaneGeometry(1,1);
 const group=new THREE.Group();group.name='Me ground contact';scene.add(group);
 const patches=[];
 function add(x,y,z,width,length,opacity,range){
  const material=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.rotation.order='YXZ';mesh.rotation.x=-Math.PI/2;mesh.scale.set(width,length,1);
  group.add(mesh);
  patches.push({mesh,point:new THREE.Vector3(x,y,z),opacity,range});
  return mesh;
 }
 add(0,-.28,.48,2.75,6.4,.68,2);
 const wheel=add(0,-.6,0,.7,1.25,.8,.46);
 add(0,-.22,-3.7,.55,.9,.7,.48);
 for(const side of [-1,1]){
  add(side*3,.15,0,8,2.45,.39,1.8);
  add(side*7,.28,-.24,5,1.4,.55,1.45);
  add(side*8.91,.4,-.53,.95,.48,.68,.45);
 }
 const forward=new THREE.Vector3();
 function update(aircraft,gear){
  const {position,quaternion}=aircraft;
  group.visible=aircraft.visible&&position.y-elevation<4&&heightAt(position)!==null;
  if(!group.visible)return;
  forward.set(0,0,1).applyQuaternion(quaternion);
  const yaw=Math.atan2(forward.x,forward.z);
  for(const {mesh,point,opacity,range} of patches){
   const p=mesh.position.copy(point).applyQuaternion(quaternion).add(position);
   const ground=heightAt(p),height=p.y-elevation;
   mesh.visible=ground!==null&&height<range&&(mesh!==wheel||gear>.9);
   if(!mesh.visible)continue;
   mesh.material.opacity=opacity*contactStrength(height,range);
   mesh.rotation.y=yaw;p.y=elevation+ground;
  }
 }
 return {update,dispose(){
  group.removeFromParent();geometry.dispose();map.dispose();
  for(const {mesh} of patches)mesh.material.dispose();
 }};
}
