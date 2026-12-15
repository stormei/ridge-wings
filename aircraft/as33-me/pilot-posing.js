import {Quaternion, Vector3} from 'three';

export const pilotLimbs = {
 rightHand: ['upperarm01_R', 'lowerarm01_R', 'wrist_R'],
 leftHand: ['upperarm01_L', 'lowerarm01_L', 'wrist_L'],
 rightFoot: ['upperleg01_R', 'lowerleg01_R', 'foot_R'],
 leftFoot: ['upperleg01_L', 'lowerleg01_L', 'foot_L'],
};

const forearmTwist = {rightHand:'lowerarm02_R', leftHand:'lowerarm02_L'};

export function positionOf(object) {
 return object.getWorldPosition(new Vector3());
}

export function rotationOf(object) {
 return object.getWorldQuaternion(new Quaternion());
}

export function setWorldRotation(object, rotation) {
 object.quaternion.copy(rotationOf(object.parent).invert().multiply(rotation).normalize());
 object.updateWorldMatrix(false, true);
}

export function setWorldPosition(object, position) {
 object.position.copy(object.parent.worldToLocal(position.clone()));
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
 const change = new Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
 setWorldRotation(object, change.multiply(rotationOf(object)));
}

export function orientLimbEnd(bones, id, rotation, reference) {
 const end = bones.get(pilotLimbs[id][2]);
 const twist = bones.get(forearmTwist[id]);
 const rest = reference?.chain?.find(([name]) => name === twist?.name)?.[1];
 if (rest && reference.wrist) {
  twist.quaternion.copy(rest);
  end.quaternion.copy(reference.wrist);
  twist.updateWorldMatrix(true, true);
  const axis = positionOf(end).sub(positionOf(twist)).normalize();
  const difference = rotation.clone().multiply(rotationOf(end).invert());
  const axial = axis.clone().multiplyScalar(axis.dot(new Vector3(difference.x,difference.y,difference.z)));
  const twistRotation = new Quaternion(axial.x,axial.y,axial.z,difference.w).normalize();
  const shared = new Quaternion().slerp(twistRotation,.65);
  setWorldRotation(twist,shared.multiply(rotationOf(twist)));
 }
 setWorldRotation(end,rotation);
}

export function poseLimb(bones, id, target) {
 const [upper, lower, end] = pilotLimbs[id].map(name => bones.get(name));
 // Solve from the same joint rotations throughout the drag. Successive
 // shortest-arc rotations otherwise accumulate twist along a curved path.
 for (const [name, rotation] of target.chain ?? []) bones.get(name).quaternion.copy(rotation);
 upper.updateWorldMatrix(true, true);
 const start = positionOf(upper), middle = positionOf(lower), finish = positionOf(end);
 const a = start.distanceTo(middle), b = middle.distanceTo(finish);
 const axis = target.position.clone().sub(start);
 const reach = axis.length();
 if (reach < 1e-6) axis.copy(finish).sub(start);
 axis.normalize();
 const distance = Math.max(Math.abs(a - b) + .00001, Math.min(a + b - .00001, reach));
 const along = (a*a + distance*distance - b*b) / (2*distance);
 const bend = target.pole.clone().sub(start);
 bend.addScaledVector(axis, -bend.dot(axis));
 if (bend.lengthSq() < 1e-8) {
  const fallback = Math.abs(axis.y) < .9 ? new Vector3(0,1,0) : new Vector3(1,0,0);
  bend.copy(fallback).addScaledVector(axis, -fallback.dot(axis));
 }
 const elbow = start.clone().addScaledVector(axis, along)
  .addScaledVector(bend.normalize(), Math.sqrt(Math.max(0, a*a - along*along)));
 aim(upper, middle.sub(start), elbow.clone().sub(start));
 const newMiddle = positionOf(lower);
 const clampedTarget = start.clone().addScaledVector(axis, distance);
 aim(lower, positionOf(end).sub(newMiddle), clampedTarget.sub(newMiddle));
 orientLimbEnd(bones,id,target.rotation,target);
 return positionOf(end).distanceTo(target.position);
}
