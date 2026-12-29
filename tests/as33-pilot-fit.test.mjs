import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {flightModel} from './fixtures/flight-model.js';
import {FlightPart} from '../src/aircraft/flight-part.js';
const scene=flightModel(test).node.getScene();
const part=(isBone=false)=>Object.assign(new FlightPart(scene,''),{isBone});
import {createPilotRig, parsePilotProfile, readPilotProfile, pilotStorageKey} from '../aircraft/as33-me/pilot-profile.js';
import {angleBetween,limbTargets, orientLimbEnd, poseLimb, positionOf, rotationOf, setWorldPosition, setWorldRotation} from '../aircraft/as33-me/pilot-posing.js';

test('AS 33 flight and showcase do not attach a saved editor pilot', () => {
 for (const path of ['../src/app/game.js','../aircraft/as33/flight.js','../src/flight/cloud-film.js']) {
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
 const model = part(), head = part(true), hair = part();
 head.name = 'head';
 hair.userData.hair = 'swept';
 model.attach(head);model.attach(hair);
 const pilot = createPilotRig(model);
 pilot.model.position.y = .03;
 head.quaternion.copyFrom(Quaternion.RotationAxis(Vector3.Right(),.1));
 pilot.appearance('tee','swept');
 const profile = pilot.snapshot();
 assert.equal(profile.translations, undefined);
 const storage = {getItem:key=>key === pilotStorageKey ? JSON.stringify(profile) : null};
 pilot.reset();
 assert.equal(hair.visible,false);
 pilot.apply(readPilotProfile(storage));
 assert.ok(Math.abs(head.quaternion.toEulerAngles().x-.1)<1e-7);
 assert.equal(model.position.y,.03);
 assert.equal(hair.visible,true);
 assert.equal(pilot.snapshot().outfit,'tee');
 assert.throws(()=>parsePilotProfile({...profile,placement:{...profile.placement,scale:Infinity}}));
 assert.equal(readPilotProfile({getItem:()=>'{bad json'}),null);
});

test('individual joint moves and rotations survive saving without moving the parent', () => {
 const model = part(), torso = part(true), head = part(true);
 torso.name = 'spine01';
 head.name = 'head';
 head.position.y = .3;
 model.attach(torso);
 torso.attach(head);
 const pilot = createPilotRig(model);
 model.quaternion.copyFrom(Quaternion.RotationAxis(Vector3.Forward(),.18));
 model.scale.setAll(.9);
 const parentPosition = positionOf(torso);
 const headPosition = positionOf(head).add(new Vector3(.02,.03,-.02));
 const headRotation = Quaternion.RotationAxis(new Vector3(0,1,0), .35);
 setWorldPosition(head,headPosition);
 setWorldRotation(head,headRotation);
 const profile = pilot.snapshot();
 assert.equal(profile.translations[0][0],'head');
 pilot.reset();
 assert.ok(Math.abs(head.position.y-.3)<1e-7);
 pilot.apply(JSON.stringify(profile));
 assert.ok(Vector3.Distance(positionOf(head),headPosition)<1e-7);
 assert.ok(Vector3.Distance(positionOf(torso),parentPosition)<1e-7);
 assert.ok(angleBetween(rotationOf(head),headRotation)<1e-7);
 assert.throws(()=>parsePilotProfile({...profile,translations:[['head',[0,0,NaN]]]}));
});

test('limb targets preserve section lengths, end orientation and reachable contact', () => {
 const upper = part(true), elbow = part(true), wrist = part(true);
 const root = part();
 root.attach(upper); upper.attach(elbow); elbow.attach(wrist);
 elbow.position.set(0,-.3,0);
 wrist.position.set(0,-.22,0);
 const bones = new Map([['upperarm01_R',upper],['lowerarm01_R',elbow],['wrist_R',wrist]]);
 const target = {position:new Vector3(.14,-.37,.1), rotation:Quaternion.Identity(), pole:new Vector3(.17,-.24,0)};
 assert.ok(poseLimb(bones,'rightHand',target)<1e-5);
 assert.ok(Vector3.Distance(positionOf(wrist),target.position)<1e-5);
 assert.ok(angleBetween(rotationOf(wrist),target.rotation)<1e-5);
 assert.ok(Math.abs(Vector3.Distance(positionOf(upper),positionOf(elbow))-.3)<1e-5);
 assert.ok(poseLimb(bones,'rightHand',{...target,position:new Vector3(0,-1,0)})>.47);
});

test('wrist twist is distributed across the forearm and drag results are independent of the path', () => {
 const root = part(), bones = new Map();
 const names = ['upperarm01_R','lowerarm01_R','lowerarm02_R','wrist_R'];
 let parent = root;
 for (const [i,name] of names.entries()) {
  const bone = part(true);
  bone.name = name;
  bone.position.set(i === 1 ? .12 : 0, i ? -.14 : 0, 0);
  bones.set(name,bone);
  parent.attach(bone);
  parent = bone;
 }
 const wrist = bones.get('wrist_R'), twist = bones.get('lowerarm02_R');
 const start = limbTargets(bones,['rightHand']).rightHand;
 const desired = Quaternion.RotationAxis(new Vector3(0,-1,0),.65);
 orientLimbEnd(bones,'rightHand',desired,start);
 assert.ok(angleBetween(rotationOf(wrist),desired)<1e-7);
 assert.ok(Vector3.Distance(positionOf(wrist),start.position)<1e-7);
 assert.ok(angleBetween(twist.quaternion,Quaternion.Identity())>.3);
 const target = {...start,position:start.position.clone().add(new Vector3(.04,.04,.03))};
 poseLimb(bones,'rightHand',target);
 const expected = names.map(name=>bones.get(name).quaternion.clone());
 poseLimb(bones,'rightHand',{...start,position:start.position.clone().add(new Vector3(-.08,.07,-.04))});
 poseLimb(bones,'rightHand',target);
 assert.ok(names.every((name,i)=>angleBetween(bones.get(name).quaternion,expected[i])<1e-7));
});

test('refitting the hands preserves the pilot placement and uses the thigh as the left hand anchor', () => {
 const model = part();
 for (const side of ['L','R']) {
  const upper = part(true), lower = part(true), wrist = part(true), finger = part(true);
  upper.name = 'upperarm01_'+side;
  lower.name = 'lowerarm01_'+side;
  wrist.name = 'wrist_'+side;
  finger.name = 'finger2-1_'+side;
  upper.position.set(side === 'L' ? .2 : -.2,.9,0);
  lower.position.set(0,-.22,.08);
  wrist.position.set(0,-.12,-.19);
  finger.position.set(0,-.055,0);
  model.attach(upper); upper.attach(lower); lower.attach(wrist); wrist.attach(finger);
 }
 const thigh = part(true);
 thigh.name = 'upperleg01_L';
 thigh.position.set(.15,.55,0);
 model.attach(thigh);
 const pilot = createPilotRig(model);
 const left = pilot.bones.get('wrist_L'), right = pilot.bones.get('wrist_R');
 const gripPoint = positionOf(right), lapPoint = positionOf(left);
 const pose = pilot.snapshot();
 pose.placement.position[0] = .02;
 pose.rotations.push(['finger2-1_R',Quaternion.RotationAxis(new Vector3(0,0,1),.45).asArray()]);
 delete pose.handFit;
 pilot.apply(pose);
 assert.equal(model.position.x,.02);
 assert.ok(Vector3.Distance(positionOf(right),gripPoint)<1e-5);
 assert.ok(Vector3.Distance(positionOf(left),lapPoint.add(new Vector3(.02,0,0)))<1e-5);
 assert.ok(angleBetween(pilot.bones.get('finger2-1_R').quaternion,Quaternion.Identity())<1e-6);
});
