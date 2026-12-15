import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Bone, Group, Quaternion, Vector3} from 'three';
import {createPilotRig, parsePilotProfile, readPilotProfile, pilotStorageKey} from '../aircraft/as33-me/pilot-profile.js';
import {limbTargets, orientLimbEnd, poseLimb, positionOf, rotationOf, setWorldPosition, setWorldRotation} from '../aircraft/as33-me/pilot-posing.js';

test('AS 33 flight and showcase do not attach a saved editor pilot', () => {
 for (const path of ['../src/app/game.js','../aircraft/as33/flight.js','../src/showcase/showcase-gliders.js']) {
  const source = readFileSync(new URL(path,import.meta.url),'utf8');
  assert.doesNotMatch(source, /loadSavedPilot|customPilot|pilot-profile\.js/,path);
 }
 assert.equal(readPilotProfile({getItem:()=>null}), null);
});

test('the exported rig contains weighted skin, three outfits and two hairstyles', () => {
 const bytes = readFileSync(new URL('../aircraft/as33-me/pilot-rig.glb',import.meta.url));
 const jsonSize = bytes.readUInt32LE(12);
 const rig = JSON.parse(bytes.subarray(20,20+jsonSize));
 const binaryStart = 28+jsonSize;
 // The presence of JOINTS_0 alone misses the regression where the exporter
 // gave every shoe vertex the neutral joint and discarded the limb weights.
 function component(index, vertex, slot) {
  const accessor = rig.accessors[index], view = rig.bufferViews[accessor.bufferView];
  const size = {5121:1,5123:2,5126:4}[accessor.componentType];
  const address = binaryStart+(view.byteOffset??0)+(accessor.byteOffset??0)+vertex*(view.byteStride??4*size)+slot*size;
  if (size === 1) return bytes.readUInt8(address);
  if (size === 2) return bytes.readUInt16LE(address);
  return bytes.readFloatLE(address);
 }
 function influences(node) {
  const totals = new Map();
  for (const {attributes} of rig.meshes[node.mesh].primitives) {
   for (let vertex = 0; vertex < rig.accessors[attributes.JOINTS_0].count; vertex++) {
    for (let slot = 0; slot < 4; slot++) {
     if (!component(attributes.WEIGHTS_0,vertex,slot)) continue;
     const joint = rig.nodes[rig.skins[node.skin].joints[component(attributes.JOINTS_0,vertex,slot)]].name;
     totals.set(joint,(totals.get(joint)??0)+1);
    }
   }
  }
  return totals;
 }
 assert.ok(rig.skins[0].joints.length > 100);
 for (const node of rig.nodes.filter(node => node.mesh !== undefined)) {
  assert.equal(node.skin, 0, node.name);
  for (const {attributes} of rig.meshes[node.mesh].primitives) {
   assert.ok(attributes.JOINTS_0 !== undefined && attributes.WEIGHTS_0 !== undefined, node.name);
  }
 }
 assert.deepEqual(new Set(rig.nodes.flatMap(node=>node.extras?.outfit ?? [])),new Set(['stripe','workwear','tee']));
 assert.deepEqual(new Set(rig.nodes.flatMap(node=>node.extras?.hair ?? [])),new Set(['short','swept']));
 const shoes = influences(rig.nodes.find(node=>node.name.startsWith('Pilot shoes')));
 for (const side of ['L','R']) assert.ok(shoes.get('foot_'+side)>100,side+' shoe');
 for (const node of rig.nodes.filter(node=>node.name.startsWith('Clothes_'))) {
  const weights = influences(node);
  for (const bone of ['upperleg01_L','upperleg01_R','lowerleg01_L','lowerleg01_R','upperarm01_L','upperarm01_R']) {
   assert.ok(weights.get(bone)>10,`${node.name}: ${bone}`);
  }
 }
 const skin = influences(rig.nodes.find(node=>node.name==='Skin_stripe'));
 for (const side of ['L','R']) {
  assert.ok(skin.get('wrist_'+side)>20,side+' hand');
  assert.ok(skin.get('finger2-2_'+side)>5,side+' finger');
 }
});

test('saved placement, bone rotations and appearance round-trip through the flight profile', () => {
 const model = new Group(), head = new Bone(), hair = new Group();
 head.name = 'head';
 hair.userData.hair = 'swept';
 model.add(head,hair);
 const pilot = createPilotRig(model);
 pilot.model.position.y = .03;
 head.rotateX(.1);
 pilot.appearance('tee','swept');
 const profile = pilot.snapshot();
 assert.equal(profile.translations, undefined);
 const storage = {getItem:key=>key === pilotStorageKey ? JSON.stringify(profile) : null};
 pilot.reset();
 assert.equal(hair.visible,false);
 pilot.apply(readPilotProfile(storage));
 assert.ok(Math.abs(head.rotation.x-.1)<1e-7);
 assert.equal(model.position.y,.03);
 assert.equal(hair.visible,true);
 assert.equal(pilot.snapshot().outfit,'tee');
 assert.throws(()=>parsePilotProfile({...profile,placement:{...profile.placement,scale:Infinity}}));
 assert.equal(readPilotProfile({getItem:()=>'{bad json'}),null);
});

test('individual joint moves and rotations survive saving without moving the parent', () => {
 const model = new Group(), torso = new Bone(), head = new Bone();
 torso.name = 'spine01';
 head.name = 'head';
 head.position.y = .3;
 model.add(torso);
 torso.add(head);
 const pilot = createPilotRig(model);
 model.rotation.z = .18;
 model.scale.setScalar(.9);
 const parentPosition = positionOf(torso);
 const headPosition = positionOf(head).add(new Vector3(.02,.03,-.02));
 const headRotation = new Quaternion().setFromAxisAngle(new Vector3(0,1,0), .35);
 setWorldPosition(head,headPosition);
 setWorldRotation(head,headRotation);
 const profile = pilot.snapshot();
 assert.equal(profile.translations[0][0],'head');
 pilot.reset();
 assert.ok(Math.abs(head.position.y-.3)<1e-7);
 pilot.apply(JSON.stringify(profile));
 assert.ok(positionOf(head).distanceTo(headPosition)<1e-7);
 assert.ok(positionOf(torso).distanceTo(parentPosition)<1e-7);
 assert.ok(head.getWorldQuaternion(new Quaternion()).angleTo(headRotation)<1e-7);
 assert.throws(()=>parsePilotProfile({...profile,translations:[['head',[0,0,NaN]]]}));
});

test('limb targets preserve section lengths, end orientation and reachable contact', () => {
 const upper = new Bone(), elbow = new Bone(), wrist = new Bone();
 const root = new Group();
 root.add(upper); upper.add(elbow); elbow.add(wrist);
 elbow.position.set(0,-.3,0);
 wrist.position.set(0,-.22,0);
 const bones = new Map([['upperarm01_R',upper],['lowerarm01_R',elbow],['wrist_R',wrist]]);
 const target = {position:new Vector3(.14,-.37,.1), rotation:new Quaternion(), pole:new Vector3(.17,-.24,0)};
 assert.ok(poseLimb(bones,'rightHand',target)<1e-5);
 assert.ok(positionOf(wrist).distanceTo(target.position)<1e-5);
 assert.ok(wrist.getWorldQuaternion(new Quaternion()).angleTo(target.rotation)<1e-5);
 assert.ok(Math.abs(positionOf(upper).distanceTo(positionOf(elbow))-.3)<1e-5);
 assert.ok(poseLimb(bones,'rightHand',{...target,position:new Vector3(0,-1,0)})>.47);
});

test('wrist twist is distributed across the forearm and drag results are independent of the path', () => {
 const root = new Group(), bones = new Map();
 const names = ['upperarm01_R','lowerarm01_R','lowerarm02_R','wrist_R'];
 let parent = root;
 for (const [i,name] of names.entries()) {
  const bone = new Bone();
  bone.name = name;
  bone.position.set(i === 1 ? .12 : 0, i ? -.14 : 0, 0);
  bones.set(name,bone);
  parent.add(bone);
  parent = bone;
 }
 const wrist = bones.get('wrist_R'), twist = bones.get('lowerarm02_R');
 const start = limbTargets(bones,['rightHand']).rightHand;
 const desired = new Quaternion().setFromAxisAngle(new Vector3(0,-1,0),.65);
 orientLimbEnd(bones,'rightHand',desired,start);
 assert.ok(rotationOf(wrist).angleTo(desired)<1e-7);
 assert.ok(positionOf(wrist).distanceTo(start.position)<1e-7);
 assert.ok(twist.quaternion.angleTo(new Quaternion())>.3);
 const target = {...start,position:start.position.clone().add(new Vector3(.04,.04,.03))};
 poseLimb(bones,'rightHand',target);
 const expected = names.map(name=>bones.get(name).quaternion.clone());
 poseLimb(bones,'rightHand',{...start,position:start.position.clone().add(new Vector3(-.08,.07,-.04))});
 poseLimb(bones,'rightHand',target);
 assert.ok(names.every((name,i)=>bones.get(name).quaternion.angleTo(expected[i])<1e-7));
});

test('refitting the hands preserves the pilot placement and uses the thigh as the left hand anchor', () => {
 const model = new Group();
 for (const side of ['L','R']) {
  const upper = new Bone(), lower = new Bone(), wrist = new Bone(), finger = new Bone();
  upper.name = 'upperarm01_'+side;
  lower.name = 'lowerarm01_'+side;
  wrist.name = 'wrist_'+side;
  finger.name = 'finger2-1_'+side;
  upper.position.set(side === 'L' ? .2 : -.2,.9,0);
  lower.position.set(0,-.22,.08);
  wrist.position.set(0,-.12,-.19);
  finger.position.set(0,-.055,0);
  model.add(upper); upper.add(lower); lower.add(wrist); wrist.add(finger);
 }
 const thigh = new Bone();
 thigh.name = 'upperleg01_L';
 thigh.position.set(.15,.55,0);
 model.add(thigh);
 const pilot = createPilotRig(model);
 const left = pilot.bones.get('wrist_L'), right = pilot.bones.get('wrist_R');
 const gripPoint = positionOf(right), lapPoint = positionOf(left);
 const pose = pilot.snapshot();
 pose.placement.position[0] = .02;
 pose.rotations.push(['finger2-1_R',new Quaternion().setFromAxisAngle(new Vector3(0,0,1),.45).toArray()]);
 delete pose.handFit;
 pilot.apply(pose);
 assert.equal(model.position.x,.02);
 assert.ok(positionOf(right).distanceTo(gripPoint)<1e-5);
 assert.ok(positionOf(left).distanceTo(lapPoint.add(new Vector3(.02,0,0)))<1e-5);
 assert.ok(pilot.bones.get('finger2-1_R').quaternion.angleTo(new Quaternion())<1e-6);
});
