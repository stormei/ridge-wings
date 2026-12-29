import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionFrame,InspectionCamera} from './inspection.js';
import {linearSwatch} from '../clouds/sky-colour.js';

// The absolute flight frame holds scenery submissions. GPU meshes belong
// to the renderer scene and are rebased only when preparing a pass.
export class FlightWorld extends InspectionFrame {
 constructor(horizon,density){
  super();
  this.fog={isFogExp2:true,color:linearSwatch(horizon),density};
 }
 updateWorldMatrix(parents,children){if(children)this.updateMatrixWorld();}
 add(...branches){
  for(const branch of branches){
   if(branch===this)throw new Error('A world cannot contain itself');
   if(branch.parent===this)continue;
   branch.parent?.remove(branch);
   branch.parent=this;
   this.children.push(branch);
  }
  return this;
 }
 remove(...branches){
  for(const branch of branches){
   const index=this.children.indexOf(branch);
   if(index===-1)continue;
   this.children.splice(index,1);
   branch.parent=null;
  }
  return this;
 }
 traverse(visit){
  visit(this);
  for(const child of this.children)child.traverse?child.traverse(visit):visit(child);
 }
}

const axisX=Vector3.Right(),axisY=Vector3.Up(),axisZ=new Vector3(0,0,1);
export class PilotCamera extends InspectionCamera {
 orthographic=false;
 delta=Quaternion.Identity();
 clone(){
  const copy=new PilotCamera(this.fov,this.aspect,this.near,this.far);
  copy.position.copyFrom(this.position);
  copy.up.copyFrom(this.up);
  copy.quaternion.copyFrom(this.quaternion);
  copy.layers.mask=this.layers.mask;
  copy.userData={...this.userData};
  copy.updateMatrixWorld();
  return copy;
 }
 rotate(axis,angle){
  Quaternion.RotationAxisToRef(axis,angle,this.delta);
  this.quaternion.multiplyInPlace(this.delta);
  return this;
 }
 rotateX(angle){return this.rotate(axisX,angle);}
 rotateY(angle){return this.rotate(axisY,angle);}
 rotateZ(angle){return this.rotate(axisZ,angle);}
 rotateOnWorldAxis(axis,angle){
  Quaternion.RotationAxisToRef(axis,angle,this.delta);
  this.delta.multiplyToRef(this.quaternion,this.quaternion);
  return this;
 }
 getWorldDirection(out){
  this.updateMatrixWorld();
  const m=this.world.m;
  return out.set(-m[8],-m[9],-m[10]).normalize();
 }
}

// Transform absolute coordinates before the cockpit pass shifts the origin.
const pose=Matrix.Identity(),offset=new Vector3(),roll=Quaternion.Identity();
export function placePilot(camera,aircraft,seat,right,up,forward,sway,heave,fore,angle){
 aircraft.updateWorldMatrix(true,false);
 Matrix.FromArrayToRef(aircraft.matrixWorld.elements,0,pose);
 Vector3.TransformCoordinatesFromFloatsToRef(seat.x,seat.y,seat.z,pose,camera.position);
 camera.position.addInPlaceFromFloats(right.x*sway+up.x*heave+forward.x*fore,
  right.y*sway+up.y*heave+forward.y*fore,right.z*sway+up.z*heave+forward.z*fore);
 offset.set(forward.x,forward.y,forward.z);
 Quaternion.RotationAxisToRef(offset,angle,roll);
 camera.up.set(up.x,up.y,up.z).applyRotationQuaternionInPlace(roll);
}
