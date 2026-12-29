import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';

export function geometryCentre(geometry){
 geometry.computeBoundingBox();
 const {min,max}=geometry.boundingBox;
 return new Vector3((min.x+max.x)*.5,(min.y+max.y)*.5,(min.z+max.z)*.5);
}

// The exported knob or switch may have a baked pivot away from its
// transform origin. Rotate around that centre, then translate along the
// shaft. Some earlier fixtures express the travel in parent coordinates.
export function controlPose(object,centre){
 const q=object.quaternion,p=object.position;
 const rest=new Quaternion(q.x,q.y,q.z,q.w),base=new Vector3(p.x,p.y,p.z);
 const turn=new Quaternion(),rotation=new Quaternion(),delta=new Vector3();
 return (axis,angle,along,distance=0,parentShift=null)=>{
  Quaternion.RotationAxisToRef(axis,angle,turn);
  rest.multiplyToRef(turn,rotation);
  delta.copyFrom(centre).applyRotationQuaternionInPlace(turn).negateInPlace().addInPlace(centre);
  if(distance)along.scaleAndAddToRef(distance,delta);
  delta.applyRotationQuaternionInPlace(rest).addInPlace(base);
  if(parentShift)delta.addInPlace(parentShift);
  object.position.set(delta.x,delta.y,delta.z);
  object.quaternion.set(rotation.x,rotation.y,rotation.z,rotation.w);
 };
}
