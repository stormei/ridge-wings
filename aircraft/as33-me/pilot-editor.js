import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {bindAS33ExteriorLighting, prepareAS33ExteriorTrim} from '../as33/exterior-finish.js';
import {loadAS33MePanelRefinement, loadAS33MeRadioRefinement, loadAS33MeQualityRefinement} from './panel-refinement.js';
import {applyAS33MeDiscusFinish} from './discus-finish.js';
import {createInspectionRenderer,inspectionDraw,setInspectionLight} from '../inspection-renderer.js';
import {createPilotRig, parsePilotProfile, pilotHairstyles, pilotOutfits, pilotRigUrl, pilotStorageKey, readPilotProfile} from './pilot-profile.js';
import {editablePilotJoints, limbTargets, orientLimbEnd, pilotLimbs, poseLimb, positionOf, rotationOf, setWorldPosition, setWorldRotation} from './pilot-posing.js';

const $ = id => document.getElementById(id);
const viewport = document.querySelector('.viewport');
const canvas = viewport.querySelector('canvas');
const views = {
 cockpit: {target:[0,.65,-1.32], eye:[-1.05,1.29,-.84], fov:45, horizontal:54},
 seat: {target:[0,.65,-1.42], eye:[-1.30,.81,-1.33], fov:40, horizontal:42, cutaway:'seat'},
 stick: {target:[.04,.59,-1.284], eye:[-.32,1.06,-1.105], fov:40},
 pedals: {target:[0,.46,-.80], eye:[-.41,.73,-.57], fov:42, cutaway:'pedal'},
 pilot: {target:[0,.63,-1.30], eye:[-1.3,1.04,-.47], fov:49, horizontal:51},
 aircraft: {target:[0,.53,-2.9], eye:[10,5,10], fov:47, horizontal:62},
};
const handles = {
 placement:{label:'Hips / whole pilot', bone:'spine05', whole:true, pin:true},
 back:{label:'Lower back / recline', bone:'spine05', pin:true},
 chest:{label:'Upper back / shoulders', bone:'spine01', pin:true},
 neck:{label:'Neck', bone:'neck01'},
 head:{label:'Head', bone:'head'},
 rightHand:{label:'Right hand', bone:pilotLimbs.rightHand[2], limb:'rightHand'},
 leftHand:{label:'Left hand', bone:pilotLimbs.leftHand[2], limb:'leftHand'},
 rightFoot:{label:'Right foot', bone:pilotLimbs.rightFoot[2], limb:'rightFoot'},
 leftFoot:{label:'Left foot', bone:pilotLimbs.leftFoot[2], limb:'leftFoot'},
 rightKnee:{label:'Right knee', bone:pilotLimbs.rightFoot[1]},
 leftKnee:{label:'Left knee', bone:pilotLimbs.leftFoot[1]},
 rightElbow:{label:'Right elbow', bone:pilotLimbs.rightHand[1]},
 leftElbow:{label:'Left elbow', bone:pilotLimbs.leftHand[1]},
};
const moveLabels = ['Left / right', 'Height', 'Fore / aft'];
const angleLabels = ['Pitch', 'Yaw', 'Roll'];
const coordinateInputs = [...document.querySelectorAll('#coordinates input')];
const viewButtons = [...document.querySelectorAll('[data-view]')];
const dial = new THREE.Euler(0,0,0,'YXZ');

function setOptions(element, options) {
 for (const [value,label] of Object.entries(options)) element.add(new Option(label, value));
}
setOptions($('outfit'), pilotOutfits);
setOptions($('hair'), pilotHairstyles);

try {
 const renderer = await createInspectionRenderer(canvas);
 const scene = new THREE.Scene();
 scene.background = new THREE.Color(0xafbdc8);
 setInspectionLight(renderer,[-2,5,-3],2.1,1.45,new THREE.Color(0xfff5e9));
 const camera = new THREE.PerspectiveCamera(44,1,.005,80);
 let currentView = 'cockpit';
 const orbit = new OrbitControls(camera, canvas);
 orbit.minDistance = .09;
 orbit.maxDistance = 40;
 const gizmo = new TransformControls(camera, canvas);
 gizmo.setSize(.75);
 const handleProxy = new THREE.Object3D();
 scene.add(handleProxy, gizmo.getHelper());
 const draw = inspectionDraw(renderer,scene,camera);
 function sizeFieldOfView() {
  const view = views[currentView];
  const required = Math.atan(Math.tan(THREE.MathUtils.degToRad((view.horizontal ?? 0) / 2)) / camera.aspect);
  camera.fov = Math.max(view.fov, THREE.MathUtils.radToDeg(required * 2));
  camera.updateProjectionMatrix();
 }
 const resize = new ResizeObserver(() => {
  renderer.setSize(viewport.clientWidth, viewport.clientHeight, false);
  camera.aspect = viewport.clientWidth / Math.max(1, viewport.clientHeight);
  sizeFieldOfView();
  draw();
 });
 resize.observe(viewport);
 orbit.addEventListener('change', draw);

 const loader = new GLTFLoader();
 const [aircraft, pilotAsset] = await Promise.all([
  loader.loadAsync(new URL('./AS33-Me-electric.glb', import.meta.url).href),
  loader.loadAsync(pilotRigUrl),
 ]);
 const model = aircraft.scene;
 await loadAS33MePanelRefinement(model, loader);
 await loadAS33MeRadioRefinement(model, loader);
 await loadAS33MeQualityRefinement(model, loader);
 prepareAS33ExteriorTrim(model);
 const anisotropy = renderer.capabilities.getMaxAnisotropy();
 bindAS33ExteriorLighting(model, scene.environment, anisotropy);
 applyAS33MeDiscusFinish(model, {reflection:scene.environment, anisotropy});

 const pilot = createPilotRig(pilotAsset.scene);
 scene.add(model, pilot.model);
 const canopy = aircraft.animations.find(clip => clip.name === 'Canopy');
 const mixer = new THREE.AnimationMixer(model);
 const canopyAction = mixer.clipAction(canopy);
 canopyAction.play();
 canopyAction.paused = true;
 const hidden = new THREE.MeshBasicMaterial({visible:false});
 const inspectionMeshes = [];
 model.traverse(object => {
  if (!object.isMesh) return;
  let pedal = false, seat = false;
  for (let part = object; part; part = part.parent) {
   const name = (part.userData.as33ReplaceName ?? part.name).replaceAll('_', ' ');
   pedal ||= /pedal/i.test(name);
   seat ||= /^(?:interior |detail Interior )?(?:Adjustable headrest|Reclined seat back|Seat cushion|Seat \||Seat side bolster|headrest double topstitch|topstitch \| (?:Seat cushion|Reclined seat back))/i.test(name);
  }
  inspectionMeshes.push({object, material:object.material, pedal, seat});
 });

 const markerGroup = new THREE.Group();
 const markerGeometry = new THREE.SphereGeometry(.012, 14, 10);
 const normalMarker = new THREE.MeshBasicMaterial({color:0x3ac4dc, depthTest:false});
 const activeMarker = new THREE.MeshBasicMaterial({color:0xffbe6e, depthTest:false});
 const markers = new Map();
 for (const id of ['placement','back','chest','head','rightHand','leftHand','rightFoot','leftFoot']) {
  const marker = new THREE.Mesh(markerGeometry, normalMarker);
  marker.userData.handle = id;
  marker.renderOrder = 3;
  markerGroup.add(marker);
  markers.set(id, marker);
 }
 scene.add(markerGroup);

 const mainOptions = Object.fromEntries(Object.entries(handles).map(([id, handle]) => [id, handle.label]));
 setOptions($('handle'), mainOptions);
 const joints = document.createElement('optgroup');
 joints.label = 'Individual joints';
 for (const name of editablePilotJoints(pilot.model)) {
  const id = 'joint:' + name;
  handles[id] = {label:name, bone:name};
  joints.append(new Option(name.replaceAll('_',' '), id));
 }
 $('handle').append(joints);
 let id = 'placement', mode = 'translate', dirty = false, dragTargets = null;
 const undo = [], redo = [];
 const limits = {position:500, angle:360};
 const toDegrees = THREE.MathUtils.radToDeg;
 const toRadians = THREE.MathUtils.degToRad;
 const neutral = new Map();
 function handleWorld(handle) {
  const bone = pilot.bones.get(handle.bone);
  return {position:positionOf(bone), rotation:rotationOf(handle.whole ? pilot.model : bone)};
 }
 for (const [name,handle] of Object.entries(handles)) neutral.set(name, handleWorld(handle));
 let commitSnapshot = readPilotProfile();
 if (commitSnapshot) {
  pilot.apply(commitSnapshot);
  commitSnapshot = pilot.snapshot();
 }
 let lastTargetError = 0;

 function syncStatus(message = '') {
  $('status').textContent = message || (dirty ? 'Unsaved pilot changes' : '');
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  $('reach').hidden = lastTargetError < .012;
  $('reach').textContent = $('reach').hidden ? '' : 'A limb reached its limit. Move the hips or adjust that handle.';
 }

 function syncInputs(force = false) {
  $('move').setAttribute('aria-pressed', String(mode === 'translate'));
  $('rotate').setAttribute('aria-pressed', String(mode === 'rotate'));
  const reference = neutral.get(id);
  const values = mode === 'translate'
   ? handleProxy.position.clone().sub(reference.position).multiply(new THREE.Vector3(100,100,-100)).toArray()
   : dial.setFromQuaternion(handleProxy.quaternion.clone().multiply(reference.rotation.clone().invert()), 'YXZ').toArray().slice(0,3).map(toDegrees);
  for (const [index,input] of coordinateInputs.entries()) {
   const label = input.parentElement.querySelector('span');
   const text = (mode === 'translate' ? moveLabels : angleLabels)[index];
   if (label.textContent !== text) label.textContent = text;
   if (force || input !== document.activeElement) input.value = (Math.round(values[index]*10)/10).toString();
  }
  $('transform-help').textContent = mode === 'translate' ? 'Centimetres from the starting pose' : 'Degrees from the starting pose';
 }

 function updateMarkers() {
  markerGroup.visible = $('markers').checked && currentView !== 'aircraft';
  for (const [key, marker] of markers) {
   const position = handleWorld(handles[key]).position;
   if (key === 'back') position.y += .062;
   marker.position.copy(position);
   marker.material = key === id ? activeMarker : normalMarker;
  }
 }

 function syncHandle(force = false) {
  const transform = handleWorld(handles[id]);
  handleProxy.position.copy(transform.position);
  handleProxy.quaternion.copy(transform.rotation);
  handleProxy.updateMatrixWorld(true);
  if ($('markers').checked && currentView !== 'aircraft') gizmo.attach(handleProxy);
  else gizmo.detach();
  syncInputs(force === true);
  updateMarkers();
  draw();
 }

 function selectHandle(key) {
  id = key;
  $('handle').value = id;
  gizmo.setMode(mode);
  gizmo.setSpace('world');
  syncHandle();
 }

 function syncProfile() {
  const {outfit, hair, placement} = pilot.snapshot();
  $('outfit').value = outfit;
  $('hair').value = hair;
  $('size').value = Math.round(placement.scale*100);
  syncHandle();
 }
 function remember() {
  undo.push(pilot.snapshot());
  if (undo.length > 60) undo.shift();
  redo.length = 0;
 }
 function changed() {
  dirty = JSON.stringify(pilot.snapshot()) !== JSON.stringify(commitSnapshot);
  syncStatus();
 }
 function restore(profile) {
  pilot.apply(profile);
  lastTargetError = 0;
  syncProfile();
  changed();
 }
 function history(source, target) {
  if (!source.length) return;
  target.push(pilot.snapshot());
  restore(source.pop());
 }

 function translateOrRotate() {
  const handle = handles[id];
  const bone = pilot.bones.get(handle.bone);
  const movingLimb = handle.limb && mode === 'translate';
  const pinned = handle.pin && $('pins').checked;
  const targets = handle.limb || pinned ? dragTargets ?? limbTargets(pilot.bones) : null;
  lastTargetError = 0;
  if (movingLimb) {
   lastTargetError = poseLimb(pilot.bones, handle.limb, {...targets[handle.limb], position:handleProxy.position});
  } else if (handle.limb) {
   orientLimbEnd(pilot.bones,handle.limb,handleProxy.quaternion,targets[handle.limb]);
  } else if (handle.whole) {
   const pivot = positionOf(bone);
   const change = handleProxy.quaternion.clone().multiply(pilot.model.quaternion.clone().invert());
   pilot.model.position.sub(pivot).applyQuaternion(change).add(handleProxy.position);
   pilot.model.quaternion.copy(handleProxy.quaternion);
   pilot.model.updateMatrixWorld(true);
  } else if (mode === 'translate') {
   setWorldPosition(bone, handleProxy.position);
  } else {
   setWorldRotation(bone, handleProxy.quaternion);
  }
  if (pinned) for (const [key, target] of Object.entries(targets)) {
   const endpoint = pilot.bones.get(pilotLimbs[key][2]);
   if (positionOf(endpoint).distanceToSquared(target.position) > 1e-10 ||
       rotationOf(endpoint).angleTo(target.rotation) > .00001) {
    lastTargetError = Math.max(lastTargetError, poseLimb(pilot.bones, key, target));
   }
  }
  updateMarkers();
  syncInputs();
  changed();
  draw();
 }

 function show(view) {
  const preset = views[view];
  currentView = view;
  model.visible = view !== 'pilot';
  for (const entry of inspectionMeshes) {
   entry.object.material = !preset.cutaway || entry[preset.cutaway] ? entry.material : hidden;
  }
  canopyAction.time = view === 'aircraft' ? 0 : canopy.duration;
  mixer.update(0);
  sizeFieldOfView();
  orbit.target.set(...preset.target);
  camera.position.set(...preset.eye);
  orbit.update();
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  syncHandle();
 }

 gizmo.addEventListener('dragging-changed', ({value}) => {
  orbit.enabled = !value;
  if (!value) syncHandle();
 });
 gizmo.addEventListener('mouseDown', () => {
  remember();
  dragTargets = limbTargets(pilot.bones);
 });
 gizmo.addEventListener('mouseUp', () => { dragTargets = null; });
 gizmo.addEventListener('objectChange', translateOrRotate);
 gizmo.addEventListener('change', draw);
 const pointer = new THREE.Vector2(), raycaster = new THREE.Raycaster();
 canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !markerGroup.visible || gizmo.axis) return;
  const rect = canvas.getBoundingClientRect();
  pointer.set((event.clientX-rect.left)/rect.width*2-1, -(event.clientY-rect.top)/rect.height*2+1);
  raycaster.setFromCamera(pointer, camera);
  const [hit] = raycaster.intersectObjects(markerGroup.children);
  if (hit) selectHandle(hit.object.userData.handle);
 });

 $('handle').onchange = () => selectHandle($('handle').value);
 $('move').onclick = () => { mode = 'translate'; gizmo.setMode(mode); syncHandle(); };
 $('rotate').onclick = () => { mode = 'rotate'; gizmo.setMode(mode); syncHandle(); };
 $('markers').onchange = syncHandle;
 for (const input of coordinateInputs) input.addEventListener('change', () => {
  const values = coordinateInputs.map(field => field.valueAsNumber);
  const limit = limits[mode === 'translate' ? 'position' : 'angle'];
  if (!values.every(value => Number.isFinite(value) && Math.abs(value) <= limit)) {
   input.blur();
   syncInputs();
   syncStatus('Enter a value within the pose control range.');
   return;
  }
  remember();
  const reference = neutral.get(id);
  if (mode === 'translate') handleProxy.position.copy(reference.position).add(new THREE.Vector3(values[0]/100,values[1]/100,-values[2]/100));
  else handleProxy.quaternion.setFromEuler(dial.set(...values.map(toRadians),'YXZ')).multiply(reference.rotation);
  translateOrRotate();
  syncHandle(true);
 });
 for (const control of ['outfit','hair']) $(control).onchange = () => {
  remember();
  pilot.appearance($('outfit').value,$('hair').value);
  changed();
  draw();
 };
 $('size').onchange = () => {
  const size = $('size').valueAsNumber/100;
  if (!(size >= .75 && size <= 1.25)) {syncProfile(); return;}
  remember();
  const pinned = $('pins').checked ? limbTargets(pilot.bones) : {};
  const anchor = positionOf(pilot.bones.get('spine05'));
  pilot.model.scale.setScalar(size);
  pilot.model.updateMatrixWorld(true);
  pilot.model.position.add(anchor.sub(positionOf(pilot.bones.get('spine05'))));
  pilot.model.updateMatrixWorld(true);
  lastTargetError = 0;
  for (const [key, target] of Object.entries(pinned)) lastTargetError = Math.max(lastTargetError, poseLimb(pilot.bones,key,target));
  syncHandle();
  changed();
 };
 $('undo').onclick = () => history(undo,redo);
 $('redo').onclick = () => history(redo,undo);
 $('fit-hands').onclick = () => {
  remember();
  lastTargetError = pilot.fitHands();
  show('stick');
  changed();
 };
 $('reset').onclick = () => {
  remember();
  const {outfit,hair} = pilot.snapshot();
  pilot.reset();
  pilot.appearance(outfit,hair);
  lastTargetError = 0;
  syncProfile();
  changed();
 };
 $('save').onclick = () => {
  try {
   const profile = parsePilotProfile(pilot.snapshot());
   localStorage.setItem(pilotStorageKey, JSON.stringify(profile));
   commitSnapshot = profile;
   dirty = false;
   syncStatus('Draft saved in this browser.');
  } catch (error) { syncStatus('Could not save. Export the profile to keep your work.'); }
 };
 $('export').onclick = () => {
  const data = new Blob([JSON.stringify(pilot.snapshot(),null,2)],{type:'application/json'});
  const uri = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = uri;
  link.download = 'as33-me-pilot.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(uri), 1000);
 };
 $('import').onclick = () => $('profile-file').click();
 $('profile-file').onchange = async () => {
  const file = $('profile-file').files[0];
  if (!file) return;
  try {
   if (file.size > 65536) throw new Error('The pilot profile is too large.');
   const profile = parsePilotProfile(await file.text());
   remember();
   restore(profile);
  } catch (error) {
   syncStatus(error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message);
  } finally {
   $('profile-file').value = '';
  }
 };
 addEventListener('keydown', event => {
  if (!(event.metaKey || event.ctrlKey) || event.target.closest('input, select')) return;
  if (event.key.toLowerCase() !== 'z') return;
  event.preventDefault();
  if (event.shiftKey) history(redo,undo);
  else history(undo,redo);
 });
 for (const button of viewButtons) button.onclick = () => show(button.dataset.view);
 document.querySelector('.inspector').inert = false;
 syncProfile();
 show('cockpit');
 syncStatus(commitSnapshot ? 'Loaded your saved pilot.' : '');
} catch (error) {
 $('status').textContent = 'Pilot editor could not load. ' + error.message;
 console.error(error);
}
