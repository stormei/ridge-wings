import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
export const angleBetween=(a,b)=>2*Math.acos(Math.min(1,Math.abs(Quaternion.Dot(a,b))));

export const pilotLimbs = {
 rightHand: ['upperarm01_R', 'lowerarm01_R', 'wrist_R'],
 leftHand: ['upperarm01_L', 'lowerarm01_L', 'wrist_L'],
 rightFoot: ['upperleg01_R', 'lowerleg01_R', 'foot_R'],
 leftFoot: ['upperleg01_L', 'lowerleg01_L', 'foot_L'],
};

const forearmTwist = {rightHand:'lowerarm02_R', leftHand:'lowerarm02_L'};

export function positionOf(object) {
 object.updateWorldMatrix(true,false);
 return object.node.getWorldMatrix().getTranslation();
}

export function rotationOf(object) {
 object.updateWorldMatrix(true,false);
 return object.node.absoluteRotationQuaternion.clone().normalize();
}

export function setWorldRotation(object, rotation) {
 object.quaternion.copyFrom(Quaternion.Inverse(rotationOf(object.parent)).multiply(rotation).normalize());
 object.updateWorldMatrix(false, true);
}

export function setWorldPosition(object, position) {
 object.parent.updateWorldMatrix(true,false);
 Vector3.TransformCoordinatesToRef(position,Matrix.Invert(object.parent.node.getWorldMatrix()),object.position);
 object.updateWorldMatrix(false, true);
}

export function editablePilotJoints(model) {
 const joints = new Set();
 model.traverse(mesh => {
  if (!mesh.isSkinnedMesh) return;
  const indices = mesh.geometry.getAttribute('skinIndex');
  const weights = mesh.geometry.getAttribute('skinWeight');
  if (!indices || !weights) return;
  for (let vertex = 0; vertex < weights.count; vertex++) {
   for (let slot = 0; slot < weights.itemSize; slot++) {
    if (weights.getComponent(vertex, slot) < .05) continue;
    for (let bone = mesh.skeleton.bones[indices.getComponent(vertex, slot)]; bone?.isBone; bone = bone.parent) {
     if (bone.name !== 'neutral_bone') joints.add(bone.name);
    }
   }
  }
 });
 return [...joints].sort();
}

export function limbTargets(bones, ids = Object.keys(pilotLimbs)) {
 return Object.fromEntries(ids.map(id => {
  const [upper, lower, endpoint] = pilotLimbs[id];
  const end = bones.get(endpoint);
  const chain = [bones.get(upper), bones.get(lower), bones.get(forearmTwist[id])].filter(Boolean);
  return [id, {
   position:positionOf(end), rotation:rotationOf(end), pole:positionOf(bones.get(lower)),
   chain:chain.map(bone => [bone.name, bone.quaternion.clone()]),
   wrist:end.quaternion.clone(),
  }];
 }));
}

function aim(object, from, to) {
 const change = Quaternion.FromUnitVectorsToRef(from.normalize(),to.normalize(),new Quaternion());
 setWorldRotation(object, change.multiply(rotationOf(object)));
}

export function orientLimbEnd(bones, id, rotation, reference) {
 const end = bones.get(pilotLimbs[id][2]);
 const twist = bones.get(forearmTwist[id]);
 const rest = reference?.chain?.find(([name]) => name === twist?.name)?.[1];
 if (rest && reference.wrist) {
  twist.quaternion.copyFrom(rest);
  end.quaternion.copyFrom(reference.wrist);
  twist.updateWorldMatrix(true, true);
  const axis = positionOf(end).subtract(positionOf(twist)).normalize();
  const difference = rotation.clone().multiply(Quaternion.Inverse(rotationOf(end)));
  const axial = axis.clone().scale(axis.dot(new Vector3(difference.x,difference.y,difference.z)));
  const twistRotation = new Quaternion(axial.x,axial.y,axial.z,difference.w).normalize();
  const shared = Quaternion.Slerp(Quaternion.Identity(),twistRotation,.65);
  setWorldRotation(twist,shared.multiply(rotationOf(twist)));
 }
 setWorldRotation(end,rotation);
}

export function poseLimb(bones, id, target) {
 const [upper, lower, end] = pilotLimbs[id].map(name => bones.get(name));
 // Solve from the same joint rotations throughout the drag. Successive
 // shortest-arc rotations otherwise accumulate twist along a curved path.
 for (const [name, rotation] of target.chain ?? []) bones.get(name).quaternion.copyFrom(rotation);
 upper.updateWorldMatrix(true, true);
 const start = positionOf(upper), middle = positionOf(lower), finish = positionOf(end);
 const a = Vector3.Distance(start,middle), b = Vector3.Distance(middle,finish);
 const axis = target.position.clone().subtract(start);
 const reach = axis.length();
 if (reach < 1e-6) axis.copyFrom(finish).subtractInPlace(start);
 axis.normalize();
 const distance = Math.max(Math.abs(a - b) + .00001, Math.min(a + b - .00001, reach));
 const along = (a*a + distance*distance - b*b) / (2*distance);
 const bend = target.pole.clone().subtract(start);
 bend.subtractInPlace(axis.scale(bend.dot(axis)));
 if (bend.lengthSquared() < 1e-8) {
  const fallback = Math.abs(axis.y) < .9 ? new Vector3(0,1,0) : new Vector3(1,0,0);
  bend.copyFrom(fallback).subtractInPlace(axis.scale(fallback.dot(axis)));
 }
 const elbow = start.add(axis.scale(along))
  .add(bend.normalize().scale(Math.sqrt(Math.max(0, a*a - along*along))));
 aim(upper, middle.subtract(start), elbow.clone().subtract(start));
 const newMiddle = positionOf(lower);
 const clampedTarget = start.add(axis.scale(distance));
 aim(lower, positionOf(end).subtract(newMiddle), clampedTarget.subtract(newMiddle));
 orientLimbEnd(bones,id,target.rotation,target);
 return Vector3.Distance(positionOf(end),target.position);
}
