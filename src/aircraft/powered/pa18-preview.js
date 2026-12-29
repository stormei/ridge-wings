import {InspectionCamera,InspectionOrbit} from '../../rendering/babylon/inspection.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {CreateGroundVertexData} from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import {loadFlightGLTF} from '../flight-gltf.js';
import {FlightMaterial,loadAircraftMap} from '../gltf-materials.js';
import {FlightPart} from '../flight-part.js';
import {flightGeometryFromVertexData} from '../flight-geometry.js';
import {flightBounds} from '../flight-bounds.js';
import {loadBabylonSky} from '../../rendering/babylon/sky.js';
import {applyLs8ExteriorFinish,createExteriorCanopyMaterial} from '../aircraft-exterior.js';
import {createInspectionRenderer,setInspectionLight} from '../../../aircraft/inspection-renderer.js';

const $=s=>document.querySelector(s),renderer=await createInspectionRenderer();
renderer.setSize(innerWidth,innerHeight);
document.body.prepend(renderer.domElement);
const scene=new FlightPart(renderer.scene,'PA18 preview'),camera=new InspectionCamera(43,innerWidth/innerHeight,.015,2000);
const controls=new InspectionOrbit(camera,renderer.domElement);
controls.minDistance=1;controls.maxDistance=26;controls.maxPolarAngle=Math.PI*.49;
function ground(name,width,height,y,tint,roughness){
 const geometry=flightGeometryFromVertexData(CreateGroundVertexData({width,height,subdivisions:1}));
 const material=new FlightMaterial({color:Color3.FromHexString(tint).toLinearSpace(true),roughness});
 const part=new FlightPart(renderer.scene,name,geometry,material);
 part.position.y=y;part.receiveShadow=true;scene.attach(part);
}
ground('Grass',1500,1500,0,'#667151',1);
ground('Apron',22,27,.002,'#727875',.94);
const sky=renderer.sky=await loadBabylonSky(renderer.scene);
let model,mode='exterior',lightIndex=0,glassEnabled=true,yaw=0,pitch=-.13;
const sunDirection=new Vector3(),glassMeshes=[];
const eye=new Vector3(0,-.20,.42),worldEye=new Vector3();
function updateLighting(){
 const directions=[[-.55,.75,-.6],[.8,.4,-.25],[-.45,.45,.8]];
 Vector3.FromArrayToRef(directions[lightIndex],0,sunDirection).normalize();
 setInspectionLight(renderer,sunDirection.asArray(),3,1.1,Color3.FromHexString('#fff4df').toLinearSpace(true));
 sky.update({sunDirection,weather:{cover:0}});
}

function setView(next){
 mode=next;controls.enabled=mode!=='cockpit';
 for(const id of ['exterior','cockpit','detail'])$('#'+id).setAttribute('aria-pressed',String(id===next));
 if(mode==='cockpit'){yaw=0;pitch=-.13;camera.fov=66;camera.position.copyFrom(worldEye);}
 else {camera.fov=43;controls.target.set(0,1.6,1);camera.position.set(mode==='detail'?3.4:8,mode==='detail'?2.7:4.5,mode==='detail'?-3.8:-9);controls.update();}
 camera.updateProjectionMatrix();
 for(const mesh of glassMeshes)mesh.visible=glassEnabled;
 $('#hint').textContent=mode==='cockpit'?'Drag to look around · Scroll to zoom · Static instruments':'Drag to orbit · Scroll to zoom';
 updateLighting();
}

async function load(){
 updateLighting();
 const airframeNormal=await loadAircraftMap('/models/pa18/airframe-normal.png');airframeNormal.flipY=false;
 model=(await loadFlightGLTF(renderer.scene,'/models/pa18/pa18-bush-preview.glb')).scene;
 // Nose points -Z. A modest tail-down parking attitude seats the tailwheel.
 Quaternion.RotationAxisToRef(Vector3.Right(),13.2*Math.PI/180,model.quaternion);
 // Exact vertices: a rotated fuselage AABB extends below the real tyres and
 // would leave the complete aircraft visibly hovering above its shadow.
 model.updateMatrixWorld(true);model.position.y=-flightBounds(model).min.y+.012;scene.attach(model);model.updateMatrixWorld(true);Vector3.TransformCoordinatesToRef(eye,model.node.getWorldMatrix(),worldEye);
 const maxAniso=renderer.capabilities.getMaxAnisotropy();
 model.traverse(o=>{
  if(!o.isMesh)return;
  const n=(o.userData.sourceName??o.name).toLowerCase();
  // Instrument cover glass gets the physical sheet but is not a cabin pane.
  const gaugeGlass=o.userData.glass&&!/^(screen$|window_(l_0|r_0|rear_l_0|rear_r_0|top)$)/.test(n);
  if(o.userData.glass){
   o.castShadow=false;o.receiveShadow=false;o.renderOrder=gaugeGlass?1:2;
   o.material=createExteriorCanopyMaterial(null);
   o.material.side=Mesh.DOUBLESIDE;
   if(gaugeGlass)o.userData.instrumentGlass=true;
   else glassMeshes.push(o);
   return;
  }
  o.castShadow=true;o.receiveShadow=true;
  o.userData.cockpitCapture=o.userData.instrument||/interior|seat|stick|panel|frame|floor|cable|window.*[1]|throttle|door|trim|rudderpedal|brake_front|handle/.test(n);
  const convert=source=>{
   const m=source.clone();m.surface='coated';
   const sourceColor=source.color.clone();applyLs8ExteriorFinish(m);
   m.color.copyFrom(sourceColor);m.onBeforeCompile=()=>{};m.customProgramCacheKey=()=> 'pa18-painted-fabric-v1';
   m.roughness=.43;m.clearcoat=.28;m.clearcoatRoughness=.29;m.envMapIntensity=.8;
   m.side=Mesh.DOUBLESIDE;m.shadowSide=Mesh.DOUBLESIDE;
   if(o.userData.cockpitCapture){m.roughness=.68;m.clearcoat=.08;m.envMapIntensity=.6;}
   if(/tyre|tail_wheel_bush/.test(n)){m.color=Color3.FromHexString('#252728').toLinearSpace(true);m.map=null;m.roughness=.89;m.clearcoat=0;}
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
renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.003;pitch=Clamp(pitch-(e.clientY-drag[1])*.003,-1.2,1.1);drag=[e.clientX,e.clientY];});
renderer.domElement.addEventListener('pointerup',()=>{drag=null;});renderer.domElement.addEventListener('pointercancel',()=>{drag=null;});
renderer.domElement.addEventListener('wheel',e=>{if(mode==='cockpit'){e.preventDefault();camera.fov=Clamp(camera.fov+e.deltaY*.025,35,85);camera.updateProjectionMatrix();}},{passive:false});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
renderer.setAnimationLoop(()=>{
 if(mode==='cockpit'&&model){const dir=new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));Vector3.TransformNormalToRef(dir,model.node.getWorldMatrix(),dir).normalize();camera.position.copyFrom(worldEye);camera.lookAt(worldEye.clone().add(dir));}else controls.update();
 renderer.render(scene,camera);
 renderer.domElement.dataset.view=mode;
 renderer.domElement.dataset.camera=JSON.stringify({eye:camera.position.asArray(),direction:camera.getWorldDirection(new Vector3()).asArray(),yaw,pitch});
});
load().catch(e=>{$('#error').hidden=false;$('#error').textContent=e.message||'An aircraft asset could not be loaded. Reload the preview after the asset build completes.';$('#status').textContent='Preview failed';console.error(e);});
