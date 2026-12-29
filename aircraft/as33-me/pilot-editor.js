import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {CreateSphereVertexData} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import {PositionGizmo} from '@babylonjs/core/Gizmos/positionGizmo.js';
import {RotationGizmo} from '@babylonjs/core/Gizmos/rotationGizmo.js';
import {UtilityLayerRenderer} from '@babylonjs/core/Rendering/utilityLayerRenderer.js';
import {InspectionCamera,InspectionOrbit,inspectionRay} from '../../src/rendering/babylon/inspection.js';
import {loadFlightGLTF,createFlightRoot} from '../../src/aircraft/flight-gltf.js';
import {FlightPart} from '../../src/aircraft/flight-part.js';
import {flightGeometryFromVertexData} from '../../src/aircraft/flight-geometry.js';
import {FlightMaterial} from '../../src/aircraft/gltf-materials.js';
import {bindPoseTracks} from '../as33/pose-tracks.js';
import {bindAS33ExteriorLighting, prepareAS33ExteriorTrim} from '../as33/exterior-finish.js';
import {loadAS33MePanelRefinement, loadAS33MeRadioRefinement, loadAS33MeQualityRefinement} from './panel-refinement.js';
import {applyAS33MeDiscusFinish} from './discus-finish.js';
import {createInspectionRenderer,inspectionDraw,setInspectionLight} from '../inspection-renderer.js';
import {createPilotRig, parsePilotProfile, pilotHairstyles, pilotOutfits, pilotRigUrl, pilotStorageKey, readPilotProfile} from './pilot-profile.js';
import {angleBetween,editablePilotJoints, limbTargets, orientLimbEnd, pilotLimbs, poseLimb, positionOf, rotationOf, setWorldPosition, setWorldRotation} from './pilot-posing.js';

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
const toDegrees=r=>r*180/Math.PI,toRadians=d=>d*Math.PI/180;

function setOptions(element, options) {
 for (const [value,label] of Object.entries(options)) element.add(new Option(label, value));
}
setOptions($('outfit'), pilotOutfits);
setOptions($('hair'), pilotHairstyles);

try {
 const renderer = await createInspectionRenderer(canvas);
 const scene=createFlightRoot(renderer.scene);
 setInspectionLight(renderer,[-2,5,-3],2.1,1.45,Color3.FromInts(255,245,233).toLinearSpace(true));
 const camera = new InspectionCamera(44,1,.005,80);
 let currentView = 'cockpit';
 const orbit = new InspectionOrbit(camera, canvas);
 orbit.minDistance = .09;
 orbit.maxDistance = 40;
 const layer=new UtilityLayerRenderer(renderer.scene);
 const move=new PositionGizmo(layer),rotate=new RotationGizmo(layer);
 const handleProxy=createFlightRoot(renderer.scene,'Pilot handle');
 scene.attach(handleProxy);
 const draw = inspectionDraw(renderer,scene,camera);
 function sizeFieldOfView() {
  const view = views[currentView];
  const required = Math.atan(Math.tan(toRadians((view.horizontal ?? 0) / 2)) / camera.aspect);
  camera.fov = Math.max(view.fov, toDegrees(required * 2));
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

 const loader = {loadAsync:url=>loadFlightGLTF(renderer.scene,url)};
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
 scene.attach(model);scene.attach(pilot.model);
 const canopy = aircraft.animations.find(clip => clip.name === 'Canopy');
 const mixer=bindPoseTracks(model,[canopy]);
 const canopyAction=mixer.actions.get('Canopy');
 const hidden=new FlightMaterial({visible:false});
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

 const markerGroup=createFlightRoot(renderer.scene,'Joint markers');
 const markerGeometry=flightGeometryFromVertexData(CreateSphereVertexData({diameter:.024,segments:12}));
 const markerMaterial=color=>new FlightMaterial({color,emissive:color,depthTest:false,depthWrite:false});
 const normalMarker=markerMaterial(Color3.FromInts(58,196,220).toLinearSpace(true));
 const activeMarker=markerMaterial(Color3.FromInts(255,190,110).toLinearSpace(true));
 const markers = new Map();
 for (const id of ['placement','back','chest','head','rightHand','leftHand','rightFoot','leftFoot']) {
  const marker = new FlightPart(renderer.scene,id,markerGeometry,normalMarker);
  marker.userData.handle = id;
  marker.renderOrder = 3;
  markerGroup.attach(marker);
  markers.set(id, marker);
 }
 scene.attach(markerGroup);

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
   ? handleProxy.position.subtract(reference.position).multiply(new Vector3(100,100,-100)).asArray()
   : handleProxy.quaternion.multiply(Quaternion.Inverse(reference.rotation)).toEulerAngles().asArray().map(toDegrees);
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
   marker.position.copyFrom(position);
   marker.material = key === id ? activeMarker : normalMarker;
  }
 }

 function syncHandle(force = false) {
  const transform = handleWorld(handles[id]);
  handleProxy.position.copyFrom(transform.position);
  handleProxy.quaternion.copyFrom(transform.rotation);
  handleProxy.updateMatrixWorld(true);
  const enabled=$('markers').checked&&currentView!=='aircraft';
  move.attachedNode=enabled&&mode==='translate'?handleProxy.node:null;
  rotate.attachedNode=enabled&&mode==='rotate'?handleProxy.node:null;
  syncInputs(force === true);
  updateMarkers();
  draw();
 }

 function selectHandle(key) {
  id = key;
  $('handle').value = id;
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
   const change = handleProxy.quaternion.multiply(Quaternion.Inverse(pilot.model.quaternion));
   pilot.model.position.subtractInPlace(pivot).rotateByQuaternionToRef(change,pilot.model.position);
   pilot.model.position.addInPlace(handleProxy.position);
   pilot.model.quaternion.copyFrom(handleProxy.quaternion);
   pilot.model.updateMatrixWorld(true);
  } else if (mode === 'translate') {
   setWorldPosition(bone, handleProxy.position);
  } else {
   setWorldRotation(bone, handleProxy.quaternion);
  }
  if (pinned) for (const [key, target] of Object.entries(targets)) {
   const endpoint = pilot.bones.get(pilotLimbs[key][2]);
   if (Vector3.DistanceSquared(positionOf(endpoint),target.position) > 1e-10 ||
       angleBetween(rotationOf(endpoint),target.rotation) > .00001) {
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

 for(const gizmo of [move,rotate]){
  gizmo.scaleRatio=.75;
  gizmo.updateGizmoRotationToMatchAttachedMesh=false;
  gizmo.onDragStartObservable.add(()=>{
   orbit.enabled=false;
   remember();
   dragTargets=limbTargets(pilot.bones);
  });
  gizmo.onDragObservable.add(translateOrRotate);
  gizmo.onDragEndObservable.add(()=>{
   orbit.enabled=true;dragTargets=null;syncHandle();
  });
 }
 canvas.addEventListener('pointerdown', event => {
  if(event.button!==0||!markerGroup.visible||move.isHovered||rotate.isHovered)return;
  const rect=canvas.getBoundingClientRect();
  const ray=inspectionRay(camera,(event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
  let nearest=Infinity,hit=null;
  for(const marker of markerGroup.children){
   const delta=marker.position.subtract(ray.origin),along=Vector3.Dot(delta,ray.direction);
   if(along<0||along>=nearest||delta.lengthSquared()-along*along>.012**2)continue;
   hit=marker;nearest=along;
  }
  if(hit)selectHandle(hit.userData.handle);
 });
 addEventListener('pagehide',()=>{move.dispose();rotate.dispose();layer.dispose();orbit.dispose();},{once:true});

 $('handle').onchange = () => selectHandle($('handle').value);
 $('move').onclick = () => { mode = 'translate'; syncHandle(); };
 $('rotate').onclick = () => { mode = 'rotate'; syncHandle(); };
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
  if (mode === 'translate') handleProxy.position.copyFrom(reference.position).addInPlace(new Vector3(values[0]/100,values[1]/100,-values[2]/100));
  else Quaternion.FromEulerAngles(...values.map(toRadians)).multiplyToRef(reference.rotation,handleProxy.quaternion);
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
  pilot.model.scale.setAll(size);
  pilot.model.updateMatrixWorld(true);
  pilot.model.position.addInPlace(anchor.subtract(positionOf(pilot.bones.get('spine05'))));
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
