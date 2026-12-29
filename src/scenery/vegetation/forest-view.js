import {Quaternion,Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Frustum} from '@babylonjs/core/Maths/math.frustum.js';

// The flight camera supplies an absolute pose and a symmetric depth interval.
// Keep the original projection until after vegetation selection.
export function rotationOf(camera){
 const {x,y,z,w}=camera.quaternion;
 return new Quaternion(x,y,z,w);
}
export function forwardOf(camera,out){
 camera.updateWorldMatrix?.(true,false);
 const m=camera.matrixWorld.elements;
 return out.set(-m[8],-m[9],-m[10]).normalize();
}
export function viewpoint(camera,motion,planning=false){
 camera.updateMatrixWorld();
 const view=Matrix.FromArray(camera.matrixWorldInverse.elements);
 const projection=Matrix.FromArray(camera.projectionMatrix.elements);
 const [near,far,left,right,top,bottom]=Frustum.GetPlanes(view.multiply(projection));
 const planes=[right,left,bottom,top,far,near];
 const {x,y,z}=camera.position,position=new Vector3(x,y,z);
 const padded=planes.map((plane,i)=>{
  if(i>=4)return plane;
  const rate=Math.max(0,-Vector3.Dot(plane.normal,motion.turn))+motion.roll;
  const lead=Math.min(planning?1.12:.94,rate*(planning?66:49));
  const p=plane.clone();
  motion.forward.scaleAndAddToRef(lead,p.normal).normalize();
  p.d=-Vector3.Dot(p.normal,position);
  return p;
 });
 return {position,rotation:rotationOf(camera),planes,padded,aspect:camera.aspect,fov:camera.projectionMatrix.elements[5]};
}
