import {limbTargets, pilotLimbs, poseLimb, positionOf, rotationOf} from './pilot-posing.js';

export const pilotRigUrl = new URL('./pilot-rig.glb', import.meta.url).href;
export const pilotStorageKey = 'flightline.pilot.as33me.v1';
export const pilotOutfits = {stripe: 'Striped shirt', workwear: 'Denim workwear', tee: 'T-shirt and jeans'};
export const pilotHairstyles = {short: 'Short', swept: 'Swept', shaved: 'Shaved'};

const vector = (value, size, limit) => Array.isArray(value) && value.length === size &&
 value.every(number => Number.isFinite(number) && Math.abs(number) <= limit);
const rotation = value => vector(value, 4, 1.001) &&
 Math.abs(Math.hypot(...value) - 1) < .01;
const jointTransforms = (list, validate) => Array.isArray(list) && list.length <= 240 &&
 list.every(entry => Array.isArray(entry) && entry.length === 2 &&
  typeof entry[0] === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(entry[0]) && validate(entry[1]));

export function parsePilotProfile(data) {
 const profile = typeof data === 'string' ? JSON.parse(data) : data;
 const root = profile?.placement;
 if (profile?.version !== 1 || profile.aircraft !== 'as33me' ||
     !Object.hasOwn(pilotOutfits, profile.outfit) || !Object.hasOwn(pilotHairstyles, profile.hair) ||
     !vector(root?.position, 3, 5) || !rotation(root.quaternion) ||
     !Number.isFinite(root.scale) || root.scale < .75 || root.scale > 1.25 ||
     !jointTransforms(profile.rotations, rotation) ||
     !jointTransforms(profile.translations ?? [], value => vector(value, 3, 5))) {
  throw new Error('This file is not a valid AS 33 Me pilot profile.');
 }
 return profile;
}

export function readPilotProfile(storage) {
 try {
  const data = (storage ?? globalThis.localStorage).getItem(pilotStorageKey);
  return data ? parsePilotProfile(data) : null;
 } catch {
  return null;
 }
}

export function createPilotRig(model) {
 const bones = new Map();
 const variants = [];
 const original = new Map();
 const geometry = new Set(), materials = new Set(), skeletons = new Set(), textures = new Set();
 model.name = 'Custom glider pilot';
 model.traverse(object => {
  if (object.isBone) {
   object.quaternion.normalize();
   bones.set(object.name, object);
   original.set(object.name, {rotation:object.quaternion.clone(), position:object.position.clone()});
  }
  const {outfit, hair} = object.userData;
  if (outfit || hair) variants.push({object, outfit, hair});
  if (!object.isMesh) return;
  object.castShadow = object.receiveShadow = true;
  geometry.add(object.geometry);
  if (object.isSkinnedMesh) {
   // The rest-pose bounds become stale while dragging a limb in WebGL.
   object.frustumCulled = false;
   skeletons.add(object.skeleton);
  }
  for (const material of [].concat(object.material)) {
   materials.add(material);
   for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
  }
 });
 const rest = {position:model.position.clone(), quaternion:model.quaternion.clone()};
 let outfit, hair;
 function appearance(selectedOutfit, selectedHair) {
  outfit = selectedOutfit;
  hair = selectedHair;
  for (const variant of variants) {
   variant.object.visible = (!variant.outfit || variant.outfit === outfit) &&
    (!variant.hair || variant.hair === hair);
  }
 }
 function reset() {
  model.position.copy(rest.position);
  model.quaternion.copy(rest.quaternion);
  model.scale.setScalar(1);
  for (const [name, bone] of bones) {
   const transform = original.get(name);
   bone.quaternion.copy(transform.rotation);
   bone.position.copy(transform.position);
  }
  appearance('stripe', 'short');
  model.updateMatrixWorld(true);
 }
 function snapshot() {
  const translations = [];
  const rotations = [];
  for (const [name, bone] of bones) {
   const transform = original.get(name);
   if (bone.quaternion.angleTo(transform.rotation) > .00001) rotations.push([name, bone.quaternion.toArray()]);
   if (bone.position.distanceToSquared(transform.position) > 1e-10) translations.push([name, bone.position.toArray()]);
  }
  return {
   version:1, handFit:1, aircraft:'as33me', outfit, hair,
   placement:{position:model.position.toArray(), quaternion:model.quaternion.toArray(), scale:model.scale.x},
   rotations, ...(translations.length ? {translations} : {}),
  };
 }
 function apply(data) {
  const profile = parsePilotProfile(data);
  reset();
  model.position.fromArray(profile.placement.position);
  model.quaternion.fromArray(profile.placement.quaternion).normalize();
  model.scale.setScalar(profile.placement.scale);
  for (const [name, rotation] of profile.rotations) bones.get(name)?.quaternion.fromArray(rotation).normalize();
  for (const [name, position] of profile.translations ?? []) bones.get(name)?.position.fromArray(position);
  appearance(profile.outfit, profile.hair);
  model.updateMatrixWorld(true);
  if (!profile.handFit) fitHands();
 }
 function fitHands() {
  if (!handContact) return 0;
  for (const [name,bone] of bones) {
   if (!/^(?:upperarm0[12]|lowerarm0[12]|wrist|finger\d-\d|metacarpal\d)_[LR]$/.test(name)) continue;
   bone.position.copy(original.get(name).position);
   bone.quaternion.copy(original.get(name).rotation);
  }
  model.updateMatrixWorld(true);
  const {grip, thigh, palmOffset, palmRotation} = handContact;
  const targets = limbTargets(bones,['rightHand','leftHand']);
  const left = {
   ...targets.leftHand,
   position:thigh.localToWorld(palmOffset.clone()),
   rotation:rotationOf(thigh).multiply(palmRotation),
  };
  const right = {...targets.rightHand,position:grip.position,rotation:grip.rotation};
  let maxError = 0;
  for (const [id, goal] of Object.entries({leftHand:left,rightHand:right})) {
   const wrist = bones.get(pilotLimbs[id][2]);
   if (positionOf(wrist).distanceToSquared(goal.position) < 1e-10 &&
       rotationOf(wrist).angleTo(goal.rotation) < .00001) continue;
   maxError = Math.max(maxError,poseLimb(bones,id,goal));
  }
  return maxError;
 }
 function dispose() {
  model.removeFromParent();
  for (const resource of [skeletons, geometry, materials, textures]) {
   for (const item of resource) item.dispose();
  }
 }
 reset();
 const thigh = bones.get('upperleg01_L');
 let handContact;
 if (thigh && ['rightHand','leftHand'].every(id => pilotLimbs[id].every(name => bones.has(name)))) {
  const {rightHand:grip,leftHand:palm} = limbTargets(bones,['rightHand','leftHand']);
  handContact = {
   grip, thigh, palmOffset:thigh.worldToLocal(palm.position.clone()),
   palmRotation:rotationOf(thigh).invert().multiply(palm.rotation),
  };
 }
 return {model, bones, appearance, reset, snapshot, apply, fitHands, dispose};
}


