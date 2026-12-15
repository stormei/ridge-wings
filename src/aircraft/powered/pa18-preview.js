import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {loadBabylonSky} from '../../rendering/babylon/sky.js';
import {applyLs8ExteriorFinish,createExteriorCanopyMaterial} from '../aircraft-exterior.js';
import {createInspectionRenderer,setInspectionLight} from '../../../aircraft/inspection-renderer.js';

const $=s=>document.querySelector(s),renderer=await createInspectionRenderer();
renderer.setSize(innerWidth,innerHeight);
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.015,2000);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=1;controls.maxDistance=26;controls.maxPolarAngle=Math.PI*.49;
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1500,1500),new THREE.MeshStandardMaterial({color:0x667151,roughness:1}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
const apron=new THREE.Mesh(new THREE.PlaneGeometry(22,27),new THREE.MeshStandardMaterial({color:0x727875,roughness:.94}));apron.rotation.x=-Math.PI/2;apron.position.y=.002;apron.receiveShadow=true;scene.add(apron);
const sky=renderer.sky=await loadBabylonSky(renderer.scene);
let model,mode='exterior',lightIndex=0,glassEnabled=true,yaw=0,pitch=-.13;
const sunDirection=new THREE.Vector3(),glassMeshes=[];
const eye=new THREE.Vector3(0,-.20,.42),worldEye=new THREE.Vector3();
function updateLighting(){
 const directions=[[-.55,.75,-.6],[.8,.4,-.25],[-.45,.45,.8]];
 sunDirection.fromArray(directions[lightIndex]).normalize();
 setInspectionLight(renderer,sunDirection.toArray(),3,1.1,new THREE.Color(0xfff4df));
 sky.update({sunDirection,weather:{cover:0}});
}

function setView(next){
 mode=next;controls.enabled=mode!=='cockpit';
 for(const id of ['exterior','cockpit','detail'])$('#'+id).setAttribute('aria-pressed',String(id===next));
 if(mode==='cockpit'){yaw=0;pitch=-.13;camera.fov=66;camera.position.copy(worldEye);}
 else {camera.fov=43;controls.target.set(0,1.6,1);camera.position.set(mode==='detail'?3.4:8,mode==='detail'?2.7:4.5,mode==='detail'?-3.8:-9);controls.update();}
 camera.updateProjectionMatrix();
 for(const mesh of glassMeshes)mesh.visible=glassEnabled;
 $('#hint').textContent=mode==='cockpit'?'Drag to look around · Scroll to zoom · Static instruments':'Drag to orbit · Scroll to zoom';
 updateLighting();
}

async function load(){
 updateLighting();
 const airframeNormal=await new THREE.TextureLoader().loadAsync('/models/pa18/airframe-normal.png');airframeNormal.flipY=false;
 model=(await new GLTFLoader().loadAsync('/models/pa18/pa18-bush-preview.glb')).scene;
 // Nose points -Z. A modest tail-down parking attitude seats the tailwheel.
 model.rotation.x=THREE.MathUtils.degToRad(13.2);
 // Exact vertices: a rotated fuselage AABB extends below the real tyres and
 // would leave the complete aircraft visibly hovering above its shadow.
 model.updateMatrixWorld(true);model.position.y=-new THREE.Box3().setFromObject(model,true).min.y+.012;scene.add(model);model.updateMatrixWorld(true);worldEye.copy(eye).applyMatrix4(model.matrixWorld);
 const maxAniso=renderer.capabilities.getMaxAnisotropy();
 model.traverse(o=>{
  if(!o.isMesh)return;
  const n=(o.userData.sourceName??o.name).toLowerCase();
  // Instrument cover glass gets the physical sheet but is not a cabin pane.
  const gaugeGlass=o.userData.glass&&!/^(screen$|window_(l_0|r_0|rear_l_0|rear_r_0|top)$)/.test(n);
  if(o.userData.glass){
   o.castShadow=false;o.receiveShadow=false;o.renderOrder=gaugeGlass?1:2;
   o.material=createExteriorCanopyMaterial(null);
   o.material.side=THREE.DoubleSide;
   if(gaugeGlass)o.userData.instrumentGlass=true;
   else glassMeshes.push(o);
   return;
  }
  o.castShadow=true;o.receiveShadow=true;
  o.userData.cockpitCapture=o.userData.instrument||/interior|seat|stick|panel|frame|floor|cable|window.*[1]|throttle|door|trim|rudderpedal|brake_front|handle/.test(n);
  const convert=source=>{
   const m=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(m,source);
   const sourceColor=source.color.clone();applyLs8ExteriorFinish(m);
   m.color.copy(sourceColor);m.onBeforeCompile=()=>{};m.customProgramCacheKey=()=> 'pa18-painted-fabric-v1';
   m.roughness=.43;m.clearcoat=.28;m.clearcoatRoughness=.29;m.envMapIntensity=.8;
   m.side=THREE.DoubleSide;m.shadowSide=THREE.DoubleSide;
   if(o.userData.cockpitCapture){m.roughness=.68;m.clearcoat=.08;m.envMapIntensity=.6;}
   if(/tyre|tail_wheel_bush/.test(n)){m.color.set(0x252728);m.map=null;m.roughness=.89;m.clearcoat=0;}
   if(/seat/.test(n)){m.roughness=.85;m.clearcoat=0;}
   if(/axle|coil|brake_cable|exhaust|hinge/.test(n)){m.metalness=.55;m.roughness=.42;}
   if(/nose_p18|propeller_[01]/.test(n)){m.roughness=.3;m.clearcoat=.45;}
   if(!o.userData.cockpitCapture&&/^(wing_[lr]_p18|nose_p18|fuselage_p18|tailplane_p18|rudder_p18|elevator_p18|aileron_[lr]|flaps_p18)/.test(n)){
    m.normalMap=airframeNormal;m.normalScale.set(.16,.16);
   }
   for(const key of ['map','normalMap','roughnessMap','aoMap'])if(m[key])m[key].anisotropy=maxAniso;
   return m;
  };
  o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);
 });
 setView(new URLSearchParams(location.search).get('view')==='cockpit'?'cockpit':'exterior');
 $('#status').textContent=`PA-18 ready · ${glassMeshes.length} cabin panes`;
 renderer.domElement.dataset.ready='true';
}
for(const id of ['exterior','cockpit','detail'])$('#'+id).onclick=()=>setView(id);
$('#light').onclick=()=>{lightIndex=(lightIndex+1)%3;updateLighting();};
$('#glass').onclick=()=>{glassEnabled=!glassEnabled;for(const m of glassMeshes)m.visible=glassEnabled;$('#glass').textContent=glassEnabled?'Glass on':'Glass off';$('#glass').setAttribute('aria-pressed',String(glassEnabled));};
let drag=null;renderer.domElement.addEventListener('pointerdown',e=>{if(mode==='cockpit'){drag=[e.clientX,e.clientY];renderer.domElement.setPointerCapture(e.pointerId);}});
renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.003;pitch=THREE.MathUtils.clamp(pitch-(e.clientY-drag[1])*.003,-1.2,1.1);drag=[e.clientX,e.clientY];});
renderer.domElement.addEventListener('pointerup',()=>{drag=null;});renderer.domElement.addEventListener('pointercancel',()=>{drag=null;});
renderer.domElement.addEventListener('wheel',e=>{if(mode==='cockpit'){e.preventDefault();camera.fov=THREE.MathUtils.clamp(camera.fov+e.deltaY*.025,35,85);camera.updateProjectionMatrix();}},{passive:false});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
renderer.setAnimationLoop(()=>{
 if(mode==='cockpit'&&model){const dir=new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));dir.transformDirection(model.matrixWorld);camera.position.copy(worldEye);camera.lookAt(worldEye.clone().add(dir));}else controls.update();
 renderer.render(scene,camera);
 renderer.domElement.dataset.view=mode;
 renderer.domElement.dataset.camera=JSON.stringify({eye:camera.position.toArray(),direction:camera.getWorldDirection(new THREE.Vector3()).toArray(),yaw,pitch});
});
load().catch(e=>{$('#error').hidden=false;$('#error').textContent=e.message||'An aircraft asset could not be loaded. Reload the preview after the asset build completes.';$('#status').textContent='Preview failed';console.error(e);});
