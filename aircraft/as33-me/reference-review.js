import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {configureAS33InspectionKey} from './inspection-lighting.js';
import {createInspectionRenderer,setInspectionLight} from '../inspection-renderer.js';
import {inspectionNavigation} from './inspection-data.js';
import {loadAS33MeInteriorRefinement} from './interior-refinement.js';
import {loadAS33MePanelRefinement,loadAS33MeRadioRefinement,loadAS33MeQualityRefinement} from './panel-refinement.js';
import {applyAS33MeDiscusFinish} from './discus-finish.js';
import {ElectricDrive} from './drive.js';
import {bindAS33PanelInteraction,createAS33PanelControls} from './panel-controls.js';
import {bindAS33LXInteraction} from '../as33/lx9070-controls.js';
import {createAS33Avionics} from '../as33/avionics.js';
import {bindAS33RadioInteraction,formatAS33Channel} from '../as33/radio-compass.js';
import {prepareAS33ExteriorTrim,bindAS33ExteriorLighting} from '../as33/exterior-finish.js';
import {configureAS33Shadows} from '../as33/shadows.js';

const $=selector=>document.querySelector(selector);
const camera=new THREE.PerspectiveCamera(42,1,.005,100);
const canvases=[$('#before'),$('#after')];
const renderers=await Promise.all(canvases.map(canvas=>createInspectionRenderer(canvas,1.75)));
const scenes=renderers.map(()=>{
 const scene=new THREE.Scene();scene.background=new THREE.Color('#bfc5c4');
 const sun=new THREE.DirectionalLight(0xfff2df,2.6);sun.name='inspection-key';sun.position.set(-3,6,-3);sun.castShadow=true;
 sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-1,right:1,top:1,bottom:-1,near:.1,far:15});sun.shadow.camera.updateProjectionMatrix();
 sun.target.position.set(0,.6,-1);configureAS33InspectionKey(sun);
 const fill=new THREE.DirectionalLight(0xe6edf0,.8);fill.name='stick-inspection-fill';fill.position.set(.3,.95,-2.0);fill.target.position.set(.015,.57,-1.26);fill.visible=false;scene.add(fill,fill.target);
 scene.add(sun,sun.target);
 return scene;
});
function drawInspection(i){
 const scene=scenes[i],renderer=renderers[i],sun=scene.getObjectByName('inspection-key');
 const fill=scene.getObjectByName('stick-inspection-fill');
 const direction=sun.position.clone().sub(sun.target.position);
 setInspectionLight(renderer,direction.toArray(),sun.intensity||.65,1.76+(fill.visible ? .35 : 0),sun.color);
 renderer.render(scene,camera);
 if(!renderer.scene.isReady())settleFrames=3;
}
const controls=new OrbitControls(camera,$('#after'));
controls.minDistance=.035;controls.maxDistance=35;controls.enableDamping=true;controls.dampingFactor=.12;
const presets={
 seatwidth:{target:[0,.52,-1.36],eye:[-.50,1.50,-2.15],fov:46,time:123,open:true,photoAspect:1.5},
 fittingsopen:{target:[.025,.676,-1.005],eye:[-.348,1.576,-2.01],fov:53.3,time:214,open:true,canopyTravel:.61,photoAspect:1.5},
 fittings:{target:[.25,.58,-1.06],eye:[.04,.77,-1.30],fov:45,time:214,open:false},
 walljoin:{target:[.09,0.610,-1.013],eye:[.34,0.900,-1.458],fov:53,time:155,open:false},
 rimreturn:{target:[.18,0.560,-1.013],eye:[.32,0.680,-1.218],fov:46,time:155,open:false},
 coverprofile:{target:[0,.65,-.70],eye:[.95,.76,-.70],fov:42,time:155,open:false},
 rimjoin:{target:[.10,0.670,-0.998],eye:[.32,0.790,-1.188],fov:48,time:155,open:false},
 closedcover:{target:[0,.68,-1.14],eye:[2.15,.90,-1.42],fov:48,time:155,open:false},
 motorcontrols:{target:[0,0.422,-1.032],eye:[.08,0.530,-1.308],fov:38,time:242,open:false},
 dashboardwidth:{target:[0,0.623,-1.018],eye:[.055,0.752,-1.578],fov:42,time:161,open:false,photoAspect:1014/752},
 forwardcover:{target:[0,.69,-.70],eye:[.58,1.13,-.54],fov:44,time:155,open:false},
 dashboard:{target:[0,0.630,-1.013],eye:[0,0.790,-1.578],fov:42,time:155,open:false},
 pedals:{target:[.080,.425,-.75],eye:[.090,.47,-1.055],fov:43,time:155,open:true},
 pedalpair:{target:[0,.433,-.75],eye:[0,.48,-1.12],fov:43,time:155,open:true},
 pedalstructure:{target:[0,.35,-.81],eye:[.37,.47,-1.15],fov:50,time:155,open:true},
 footwell:{target:[0,.35,-.85],eye:[.17,.69,-1.13],fov:49,time:155,open:true},
 pedalprofile:{target:[.080,.423,-.75],eye:[.25,.48,-1.01],fov:43,time:155,open:true},
 cockpit:{target:[0,.65,-.99],eye:[.02,.816,-1.67],fov:48,time:192},
 panel:{target:[0,0.630,-1.018],eye:[.006,0.750,-1.538],fov:43,time:242},
 lx:{target:[-.001,0.634,-1.007],eye:[.076,0.700,-1.318],fov:40,time:242},
 avionicsright:{target:[-.103,.609,-1.014],eye:[-.075,.661,-1.257],fov:33,time:242,photoAspect:1.15},
 instrumentlayout:{target:[0,.595,-1.014],eye:[.035,.705,-1.566],fov:41,time:242,photoAspect:1014/752},
 gauges:{target:[.116,0.616,-1.010],eye:[.19,0.690,-1.278],fov:31,time:242},
 encoder:{target:[.048,0.550,-1.019],eye:[.104,0.608,-1.183],fov:30,time:242},
 interior:{target:[0,.44,-1.43],eye:[.76,1.32,-.35],fov:45,time:123,open:true},
 seat:{target:[0,.60,-1.64],eye:[.67,1.13,-1.01],fov:48,time:123,open:true},
 seatplan:{target:[0,.49,-1.49],eye:[.03,1.55,-1.31],fov:42,time:155,open:true},
 seatbaseprofile:{target:[0,.424,-1.36],eye:[.48,.92,-1.35],fov:36,time:155,open:true},
 thighcutout:{target:[0,.432,-1.29],eye:[.015,.90,-1.77],fov:39,time:155,open:true},
 cushion:{target:[0,.425,-1.41],eye:[.38,.87,-1.04],fov:40,time:155,open:true},
 headrest:{target:[0,.843,-1.80],eye:[.34,1.05,-1.38],fov:36,time:123,open:true},
 buckle:{target:[0,.43,-1.52],eye:[.10,.67,-1.33],fov:30,time:123,open:true},
 fit:{target:[0,.485,-1.55],eye:[.30,.79,-1.24],fov:33,time:123,open:true},
 harness:{target:[0,.61,-1.62],eye:[.31,.94,-1.23],fov:38,time:123,open:true},
 airbrake:{target:[.244,.51,-1.22],eye:[.04,.64,-1.20],fov:38,time:155,open:true},
 trim:{target:[.26,.43,-1.364],eye:[.095,.60,-1.32],fov:30,time:155,open:true},
 catches:{target:[.278,.576,-1.119],eye:[.15,.66,-1.27],fov:34,time:155,open:false},
 release:{target:[.217,.503,-1.082],eye:[.04,.64,-1.03],fov:30,time:155,open:true},
 handles:{target:[.235,.525,-1.18],eye:[-.025,.69,-1.10],fov:34,time:155,open:true},
 decals:{target:[.268,.550,-1.177],eye:[.18,.72,-1.16],fov:36,time:155,open:true},
 stick:{target:[.012,.558,-1.256],eye:[.21,.72,-1.56],fov:34,time:242,open:true},
 stickhead:{target:[.015,.613,-1.274],eye:[.06,.68,-1.43],fov:30,time:242,open:true},
 stickprofile:{target:[.01,.553,-1.254],eye:[-.24,.61,-1.24],fov:36,time:242,open:true},
 stickrear:{target:[.006,.535,-1.229],eye:[.12,.60,-1.01],fov:38,time:312,open:true},
 pointer:{target:[.260,.546,-1.177],eye:[.025,.59,-1.177],fov:34,time:155,open:true},
 starboard:{target:[-.27,.51,-1.20],eye:[.15,.86,-1.28],fov:42,time:155,open:true},
 sill:{target:[0,.55,-1.22],eye:[.85,.66,-1.10],fov:40,time:155,open:true},
 floorjoin:{target:[.23,.37,-1.16],eye:[.02,.78,-.99],fov:46,time:155,open:true},
 rearpanels:{target:[0,.64,-1.78],eye:[.62,1.05,-1.48],fov:49,time:155,open:true},
 sidewalls:{target:[.266,.51,-1.28],eye:[-.15,.88,-1.20],fov:42,time:155,open:true},
 frame:{target:[0,.69,-.73],eye:[.91,1.20,-.08],fov:46,time:103,open:true},
 exterior:{target:[0,.6,-2.7],eye:[15,7,15],fov:40,time:80}
};
let settleFrames=3;
let radioReview=null,disposeRadioReview=()=>{},panelReview=null,disposePanelReview=()=>{},disposeLXReview=()=>{},reviewAvionics=null;
const demoDrive=new ElectricDrive();
const panelDemo=$('#panel-control-demo');
const panelButtons=[...document.querySelectorAll('[data-panel-control]')];
const demoFlight={iasKph:112,altitudeM:1240,varioMps:1.7,nettoMps:2.1,headingDeg:45,x:300,z:-400,...inspectionNavigation};
function demoViews(){
 radioDemo.hidden=current!=='avionicsright'||!radioReview||!refined;
 panelDemo.hidden=!['instrumentlayout','avionicsright','motorcontrols','gauges','lx'].includes(current)||!panelReview||!refined;
}
function updatePanelDemo(){
 if(!panelReview)return;
 const state=panelReview.state;
 const batteries={flightBattery:'Flight battery',comBattery:'COM battery'};
 for(const button of panelButtons){
  const id=button.dataset.panelControl;
  if(id in batteries)button.textContent=batteries[id]+' '+(state[id]||'OFF');
  if(typeof state[id]==='boolean')button.setAttribute('aria-pressed',String(state[id]));
  if(id==='isolation')button.setAttribute('aria-pressed',String(demoDrive.isolated));
 }
 const mast=demoDrive.travel===12?'extended':demoDrive.travel===0&&!demoDrive.extended?'stowed':demoDrive.extended?'extending':'retracting';
 const control=panelReview.lastControl;
 const summary=control?control+' · ':'';
 $('#panel-control-state').textContent=summary+(demoDrive.isolated?'HV isolated':'Mast '+mast)+' · '+Math.round(demoDrive.command*100)+'% power';
}
for(const button of panelButtons)button.onclick=()=>{
 const step=button.dataset.detent;
 panelReview?.actuate(button.dataset.panelControl,step?'rotate':'click',Number(step??1));
};
const radioDemo=$('#radio-compass-demo');
function updateRadioDemo(){
 if(!radioReview)return;
 const {state,headingLabel}=radioReview;
 const standby=$('#radio-standby');
 standby.setCustomValidity('');
 standby.value=formatAS33Channel(state.standby);
 standby.disabled=!radioReview.powered;
 for(const button of radioDemo.querySelectorAll('[data-radio-tune]'))button.disabled=!radioReview.powered;
 $('#radio-active').textContent=radioReview.powered?formatAS33Channel(state.active):'OFF';
 $('#compass-live').textContent=headingLabel()+'°';
 settleFrames=3;
}
$('#radio-standby').onchange=event=>{
 if(!radioReview)return;
 if(radioReview.setStandby(event.target.value)){updateRadioDemo();return;}
 event.target.setCustomValidity('Enter a valid VHF channel from 118.000 to 136.990 MHz.');
 event.target.reportValidity();
};
$('#radio-standby').oninput=event=>event.target.setCustomValidity('');
for(const button of document.querySelectorAll('[data-radio-tune]'))button.onclick=()=>{
 if(radioReview?.action(button.dataset.radioTune,Number(button.dataset.direction??1)))updateRadioDemo();
};
$('#compass-heading').oninput=event=>{
 radioReview?.update({headingDeg:Number(event.target.value)});
 updateRadioDemo();
};
let current=location.hash==='#right-avionics'?'avionicsright':location.hash==='#instrument-layout'?'instrumentlayout':location.hash==='#gauges'?'gauges':location.hash==='#frame'?'frame':location.hash==='#proportions'?'seatwidth':location.hash==='#fittingsopen'?'fittingsopen':location.hash==='#fittings'?'fittings':location.hash==='#walljoin'?'walljoin':location.hash==='#dashboard'?'dashboardwidth':location.hash==='#rim'?'dashboard':location.hash==='#join'?'rimjoin':location.hash==='#nurbs'?'forwardcover':location.hash==='#profile'?'coverprofile':location.hash==='#return'?'rimreturn':'closedcover',comparison=location.hash==='#frame'?'surroundPhoto':location.hash==='#fittingsopen'?'coverPhoto':location.hash==='#side'?'exteriorReference':['#fittings','#walljoin'].includes(location.hash)?'canopyPhoto':location.hash==='#profile'?'baseline':['#dashboard','#rim','#return','#gauges','#right-avionics','#instrument-layout'].includes(location.hash)?'dashboardPhoto':'coverPhoto',refined=true,models=[],ready=false,baselineRight,canopyClip,airbrakeClip,trimClip,flapClip,stickPitchClip,stickRollClip,rudderClip,interiorCount=0;
// Blender world coordinates reoriented to the glTF axes. All seat spans share Y = 1.520 m in Blender.
const cockpitDimensions={
 seatwidth:[
  ['sill-span',[-.31050,.60522,-1.52],[.31043,.60524,-1.52]],
  ['console-span',[-.2554,.40,-1.52],[.2545,.40,-1.52]],
  ['cushion-span',[-.21467,.39238,-1.52],[.21467,.39233,-1.52]],
 ],
};
function drawCockpitDimensions(){
 const svg=$('#dimensions');
 const dimensions=cockpitDimensions[current];
 const hidden=!dimensions||!refined||!$('#show-dimensions').checked;
 svg.toggleAttribute('hidden',hidden);
 if(hidden)return;
 const width=svg.clientWidth,height=svg.clientHeight;
 for(const [id,from,to] of dimensions){
  const line=document.getElementById(id);
  for(const [index,point] of [from,to].entries()){
   const projected=new THREE.Vector3(...point).project(camera);
   line.setAttribute(`x${index+1}`,(projected.x+1)*width/2);
   line.setAttribute(`y${index+1}`,(1-projected.y)*height/2);
  }
 }
}
const flapLabels=['1','2','3','4','N','5','6','L'];
const canopyPoses=[];
const inspectionMaterials=new WeakMap();
function poseCanopy(){
 const pair=$('#stick-pitch').value+','+$('#stick-roll').value;$('#stick-pose').value=[...$('#stick-pose').options].some(option=>option.value===pair)?pair:'';
 const flapTime=Number($('#flap-travel').value),index=Math.round(flapTime*2),locked=Math.abs(flapTime-index/2)<.0001;
 $('#flap-position').value=locked?String(index):'';
 $('#flap-state').textContent=locked?`Locked · ${flapLabels[index]}`:`Unlocked transition · ${flapLabels[Math.floor(flapTime*2)]} → ${flapLabels[Math.ceil(flapTime*2)]}`;
 for(const {mixer,action,air,trim,flap,pitch,roll,rudder}of canopyPoses){air.time=Number($('#airbrake-travel').value)*airbrakeClip.duration;trim.time=(Number($('#trim-travel').value)+1)*.5*trimClip.duration;action.time=Number($('#canopy-travel').value)*canopyClip.duration;flap.time=flapTime;pitch.time=(Number($('#stick-pitch').value)+1)*.5*stickPitchClip.duration;roll.time=(Number($('#stick-roll').value)+1)*.5*stickRollClip.duration;rudder.time=(Number($('#rudder-travel').value)+1)*.5*rudderClip.duration;mixer.update(0);}
 settleFrames=3;
}
function setView(name){
 controls.enableDamping=false;controls.update();
 $('#seat-width-note').hidden=name!=='seatwidth';
 $('#show-dimensions-label').hidden=name!=='seatwidth';
 current=name;demoViews();const instrumentComparison=['avionicsright','instrumentlayout'].includes(name);$('main').classList.toggle('instrument-comparison',instrumentComparison);$('#instrument-layout-note').hidden=!instrumentComparison;$('#cover-note').hidden=!['forwardcover','coverprofile','walljoin','rimjoin'].includes(name);$('#width-note').hidden=!['dashboardwidth','walljoin'].includes(name);$('#fittings-note').hidden=!['frame','fittings','fittingsopen'].includes(name);const p=presets[name];camera.fov=2*THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(p.fov/2))/Math.min(1,camera.aspect/(p.photoAspect??1.25))));camera.position.fromArray(p.eye);controls.target.fromArray(p.target);camera.updateProjectionMatrix();controls.update();controls.enableDamping=true;
 for(const scene of scenes)configureAS33InspectionKey(scene.getObjectByName('inspection-key'),{detail:name!=='exterior',raking:$('#light').value==='rake',interior:Boolean(p.open)});
 for(const scene of scenes){scene.background.set(name==='frame'?'#59636b':'#bfc5c4');scene.getObjectByName('inspection-key').target.position.fromArray(p.target);const fill=scene.getObjectByName('stick-inspection-fill');fill.visible=name.startsWith('stick')||name.startsWith('pedal')||['footwell','dashboardwidth','instrumentlayout','avionicsright'].includes(name);fill.intensity=instrumentComparison?.55:name==='dashboardwidth'?.8:name.startsWith('pedal')||name==='footwell'?.35:.25;if(fill.visible){fill.position.fromArray(p.eye);fill.target.position.fromArray(p.target);}}
 if(comparison==='stickPhoto')showComparison();
 settleFrames=3;
 for(const button of document.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===name));
 showComparison();
 $('#canopy').checked=Boolean(p.open);$('#canopy-travel').value=p.open?String(p.canopyTravel??1):'0';poseCanopy();
 applyPedalIsolation();
 if(name==='frame'&&models[0]){
  models[1].updateMatrixWorld(true);
  const frame=models[1].getObjectByName('Canopy_inner_perimeter_frame');
  if(frame){
   const sphere=new THREE.Box3().setFromObject(frame).getBoundingSphere(new THREE.Sphere());
   controls.target.copy(sphere.center).add(new THREE.Vector3(0,-.18,.13));
   const halfFov=THREE.MathUtils.degToRad(camera.fov/2),horizontal=Math.atan(Math.tan(halfFov)*camera.aspect);
   const distance=sphere.radius/Math.sin(Math.min(halfFov,horizontal))*1.15;
   camera.position.copy(sphere.center).addScaledVector(new THREE.Vector3(-.85,.38,1.35).normalize(),distance);controls.update();
  }
 }
}
function createPedalTubSection(model){
 model.updateMatrixWorld(true);
 const positions=[],bounds=[[-.17,.17],[.15,.30],[-1.02,-.635]];
 const sources=[];model.traverse(o=>{if(!o.isMesh||o.userData.as33InteriorSuperseded||o.userData.as33InteriorDetail)return;for(let p=o;p;p=p.parent)if(/^Cockpit[ _]liner$/i.test(p.name)){sources.push(o);break;}});
 const clip=(polygon,axis,bound,keepAbove)=>{
  const out=[];
  for(let i=0;i<polygon.length;i++){
   const a=polygon[i],b=polygon[(i+1)%polygon.length],da=(a.getComponent(axis)-bound)*(keepAbove?1:-1),db=(b.getComponent(axis)-bound)*(keepAbove?1:-1);
   if(da>=0)out.push(a);
   if((da>=0)!==(db>=0))out.push(a.clone().lerp(b,da/(da-db)));
  }
  return out;
 };
 for(const source of sources){const p=source.geometry.attributes.position,index=source.geometry.index;
  for(let i=0;i<(index?.count??p.count);i+=3){
   let polygon=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k).applyMatrix4(source.matrixWorld));
   for(let axis=0;axis<3&&polygon.length;axis++)for(const [side,bound]of bounds[axis].entries())polygon=clip(polygon,axis,bound,side===0);
   for(let k=1;k+1<polygon.length;k++)for(const v of [polygon[0],polygon[k],polygon[k+1]])positions.push(v.x,v.y,v.z);
  }
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.applyMatrix4(model.matrixWorld.clone().invert());geometry.computeVertexNormals();
 const section=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x687074,roughness:.88,side:THREE.DoubleSide}));section.name='Inspection | cockpit tub section';section.userData.inspectionTubSection=true;section.visible=false;section.receiveShadow=true;model.add(section);
}
function applyPedalIsolation(){
 const isolate=current.startsWith('pedal')&&$('#isolate-pedals').checked;
 for(const model of [...models,baselineRight].filter(Boolean)){model.updateMatrixWorld(true);model.traverse(o=>{
  if(!o.isMesh)return;
  if(o.userData.inspectionTubSection){o.visible=isolate&&(current==='pedalstructure'||current==='footwell');return;}
  o.userData.inspectionBaseVisible??=o.visible;
  let cached=inspectionMaterials.get(o);if(cached)o.material=cached.source;
  let pedal=false;for(let p=o;p;p=p.parent)if(/pedal/i.test(p.name)){pedal=true;break;}
  let pedalChild=false;if(isolate&&!pedal)o.traverse(child=>{if(child!==o&&/pedal/i.test(child.name))pedalChild=true;});
  if(isolate&&!pedal&&pedalChild){
   if(!cached){const source=o.material,hidden=[].concat(source).map(m=>{const clone=m.clone();clone.visible=false;return clone;});cached={source,hidden:Array.isArray(source)?hidden:hidden[0]};inspectionMaterials.set(o,cached);}
   o.material=cached.hidden;o.visible=o.userData.inspectionBaseVisible;return;
  }
  const selected=!isolate||current!=='pedals'||!pedal||new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x>=0;
  const glazing=Boolean(o.userData.as33Glass);
  let stickBlocksPanel=false;
  if(current==='instrumentlayout'){
   for(let parent=o;parent;parent=parent.parent){
    if(/^Stick[ _](roll|pitch)[ _]pivot$/i.test(parent.name)){stickBlocksPanel=true;break;}
   }
  }
  o.visible=!stickBlocksPanel&&o.userData.inspectionBaseVisible&&(!isolate||pedal)&&selected&&!(['forwardcover','coverprofile','walljoin','rimjoin'].includes(current)&&glazing);
 });}
 settleFrames=3;
}
$('#isolate-pedals').onchange=applyPedalIsolation;
for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>{if(['forwardcover','rimjoin','coverprofile','seatwidth'].includes(button.dataset.view)){comparison='coverPhoto';$('#source').value=comparison;}if(['dashboard','dashboardwidth','rimreturn','motorcontrols','gauges','avionicsright','instrumentlayout'].includes(button.dataset.view)){comparison='dashboardPhoto';$('#source').value=comparison;}if(['sidewalls','floorjoin','airbrake','handles','trim'].includes(button.dataset.view)){comparison='photo';$('#source').value=comparison;}if(button.dataset.view.startsWith('pedal')||button.dataset.view==='floorjoin'){comparison='pedalPhoto';$('#source').value=comparison;}if(button.dataset.view==='rearpanels'){comparison='wallPhoto';$('#source').value=comparison;}if(button.dataset.view==='fittingsopen'){comparison='coverPhoto';$('#source').value=comparison;}if(button.dataset.view==='frame'){comparison='surroundPhoto';$('#source').value=comparison;}if(button.dataset.view==='closedcover'){comparison='exteriorReference';$('#source').value=comparison;}if(['fittings','walljoin'].includes(button.dataset.view)){comparison='canopyPhoto';$('#source').value=comparison;}setView(button.dataset.view);};
$('#reset').onclick=()=>setView(current);
function showComparison(){
 settleFrames=3;
 $('#reference').classList.toggle('hidden',comparison!=='video'&&comparison!=='realVideo');$('#before').classList.toggle('hidden',comparison!=='baseline');
 const photo=comparison==='exteriorReference'||comparison==='surroundPhoto'||comparison==='coverPhoto'||comparison==='dashboardPhoto'||comparison==='photo'||comparison==='canopyPhoto'||comparison==='stickPhoto'||comparison==='pedalPhoto'||comparison==='wallPhoto'||comparison==='seatPhoto';$('#reference-photo').classList.toggle('hidden',!photo);
 const photoElement=$('#reference-photo');
 photoElement.onerror=comparison==='exteriorReference'?()=>{comparison='surroundPhoto';$('#source').value=comparison;showComparison();}:null;
 if(photo)photoElement.src=comparison==='exteriorReference'?'/reference-only/dashboard-exterior.png':comparison==='surroundPhoto'?'https://image.airport-data.com/aircraft/001820002.jpg':comparison==='coverPhoto'?'https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0250.jpg':comparison==='dashboardPhoto'?'https://nordicgliding.com/wp-content/uploads/2023/04/AS-33-Me-cockpit-in-flight.jpg':comparison==='wallPhoto'?'https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-IMG_4282-WEB.jpg':comparison==='pedalPhoto'?'https://www.alexander-schleicher.de/wp-content/uploads/2019/12/33-008-Detail-Pedal-scaled.jpg':(comparison==='stickPhoto'||comparison==='seatPhoto')?'https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-006-Cockpit-WEB-scaled.jpg':comparison==='photo'?'https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0252.jpg':'https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-007-Detail-Haubengriffe-WEB.jpg';
 $('#reference-photo').style.transform=comparison==='coverPhoto'?'scale(2.2)':comparison==='seatPhoto'?'scale(1.45)':comparison==='stickPhoto'?(current==='stickhead'?'scale(3.5)':'scale(1.8)'):'';$('#reference-photo').style.transformOrigin=comparison==='coverPhoto'?'67% 14%':current==='stickhead'?'43% 64%':'45% 100%';
 if(['fittingsopen','seatwidth','walljoin'].includes(current)&&comparison==='coverPhoto'){$('#reference-photo').style.transform='';$('#reference-photo').style.transformOrigin='center';}
 if(comparison==='exteriorReference'){photoElement.style.transform='scale(2.35)';photoElement.style.transformOrigin='33% 39%';}
 if(comparison==='dashboardPhoto'&&current==='avionicsright'){photoElement.style.transform='scale(2.75)';photoElement.style.transformOrigin='75% 48%';}
 if(comparison==='dashboardPhoto'&&current==='instrumentlayout'){photoElement.style.transform='scale(1.08)';photoElement.style.transformOrigin='50% 74%';}
 if(comparison==='dashboardPhoto'&&current==='gauges'){photoElement.style.transform='scale(2.15)';photoElement.style.transformOrigin='30% 57%';}
 if(comparison==='dashboardPhoto'&&current==='motorcontrols'){$('#reference-photo').style.transform='scale(1.9)';$('#reference-photo').style.transformOrigin='50% 98%';}
 if(comparison==='dashboardPhoto'&&['rimreturn','walljoin'].includes(current)){$('#reference-photo').style.transform='scale(2)';$('#reference-photo').style.transformOrigin='21% 63%';}
 $('#left-title').textContent=comparison==='exteriorReference'?'SUPPLIED EXTERIOR REFERENCE':comparison==='surroundPhoto'?'REAL AS33 Me / Ingo Warnecke · D-KFSF':comparison==='realVideo'?'REAL AS33 Me / Stefan Langer · AERO 2024':comparison==='video'?'REFERENCE / AvAngel · Got Friends AS33 Me':(comparison==='photo'||comparison==='dashboardPhoto'||comparison==='coverPhoto')?'REAL AS33 Me / Nordic Gliding':(comparison==='canopyPhoto'||comparison==='stickPhoto'||comparison==='pedalPhoto'||comparison==='wallPhoto'||comparison==='seatPhoto')?'REAL AS33 / Alexander Schleicher':'OUR AS33ME / Before this refinement';resize();
 const real=comparison==='realVideo',id=real?'kljXAk5-f2k':'FfcccIkrP2Q',time=real?214:presets[current].time;
 const src=`https://www.youtube.com/embed/${id}?start=${time}&rel=0`;if($('#reference').getAttribute('src')!==src)$('#reference').src=src;
 $('#watch').href=photo?$('#reference-photo').src:`https://www.youtube.com/watch?v=${id}&t=${time}s`;
 $('#watch').textContent=photo?'Open original reference photo ↗':real?'Open real AS33 Me video ↗':'AvAngel’s Got Friends review ↗';
}
$('#source').onchange=event=>{comparison=event.target.value;showComparison();};
$('#airbrake-travel').oninput=poseCanopy;$('#trim-travel').oninput=poseCanopy;
$('#stick-pose').onchange=()=>{const [pitch,roll]=$('#stick-pose').value.split(',');$('#stick-pitch').value=pitch;$('#stick-roll').value=roll;poseCanopy();};
$('#flap-travel').oninput=poseCanopy;$('#stick-pitch').oninput=poseCanopy;$('#stick-roll').oninput=poseCanopy;
$('#flap-position').onchange=()=>{$('#flap-travel').value=String(Number($('#flap-position').value)/2);poseCanopy();};
$('#revision').onclick=()=>{if(!ready)return;refined=!refined;demoViews();models[1].visible=refined;baselineRight.visible=!refined;settleFrames=3;$('#revision').textContent=refined?'Showing refined model':'Showing previous model';$('#revision').setAttribute('aria-pressed',String(refined));$('#right-title').textContent='OUR AS33ME / '+(refined?'Refined':'Before this refinement');};
$('#rudder-travel').oninput=()=>{$('#rudder-pose').value=['-1','0','1'].includes($('#rudder-travel').value)?$('#rudder-travel').value:'';poseCanopy();};
$('#rudder-pose').onchange=()=>{$('#rudder-travel').value=$('#rudder-pose').value;poseCanopy();};
$('#light').onchange=()=>{for(const scene of scenes)configureAS33InspectionKey(scene.getObjectByName('inspection-key'),{detail:current!=='exterior',raking:$('#light').value==='rake',interior:Boolean(presets[current].open)});settleFrames=3;};
$('#canopy').onchange=()=>{$('#canopy-travel').value=$('#canopy').checked?'1':'0';poseCanopy();};
$('#canopy-travel').oninput=()=>{$('#canopy').checked=Number($('#canopy-travel').value)>0;poseCanopy();};
function resize(){
 settleFrames=3;
 for(let i=0;i<renderers.length;i++){const pane=$((i===0?'#left':'#right'));renderers[i].setSize(pane.clientWidth,pane.clientHeight,false);}
 camera.aspect=$('#right').clientWidth/$('#right').clientHeight;
 const p=presets[current];camera.fov=2*THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(p.fov/2))/Math.min(1,camera.aspect/(p.photoAspect??1.25))));camera.updateProjectionMatrix();
}
const paneResize=new ResizeObserver(resize);paneResize.observe($('#right'));
addEventListener('resize',resize);$('#source').value=comparison;showComparison();setView(current);resize();
try{
 for(let index=0;index<2;index++){
  const loader=new GLTFLoader(),asset=await loader.loadAsync(new URL('./AS33-Me-electric.glb',import.meta.url).href),model=asset.scene;
  canopyClip??=asset.animations.find(clip=>clip.name==='Canopy');airbrakeClip??=asset.animations.find(clip=>clip.name==='Airbrakes');trimClip??=asset.animations.find(clip=>clip.name==='PitchTrim');
  flapClip??=asset.animations.find(clip=>clip.name==='FlapDetents');stickPitchClip??=asset.animations.find(clip=>clip.name==='Elevator');stickRollClip??=asset.animations.find(clip=>clip.name==='Ailerons');rudderClip??=asset.animations.find(clip=>clip.name==='Rudder');
  await loadAS33MePanelRefinement(model,loader);await loadAS33MeRadioRefinement(model,loader);
  if(index===0){await loadAS33MePanelRefinement(model,loader,new URL('./AS33-Me-reference-quality.glb',import.meta.url).href);await loadAS33MeInteriorRefinement(model,loader);model.userData.as33ReferenceQuality=true;model.userData.as33QualityRevision=2;}
  else{const patch=await loadAS33MeQualityRefinement(model,loader);interiorCount=patch.interior.replaced.length+patch.cockpitFit.replaced.length;$('#after').dataset.refinedParts=String(interiorCount);$('#after').dataset.interiorAdded=String(patch.interior.added.length+patch.cockpitFit.added.length);}
  prepareAS33ExteriorTrim(model);bindAS33ExteriorLighting(model,scenes[index].environment,8);
  const avionics=createAS33Avionics(model,{me:true,refinedVario:true});
  applyAS33MeDiscusFinish(model,{reflection:scenes[index].environment,anisotropy:8});
  configureAS33Shadows(model);
  avionics.setFlightData({...demoFlight,electricDrive:demoDrive});
  if(index===1){
   radioReview=avionics.radioCompass;reviewAvionics=avionics;
   const applyDemoFlight=()=>avionics.setFlightData({...demoFlight,headingDeg:radioReview.state.heading,electricDrive:demoDrive});
   panelReview=createAS33PanelControls(model,{drive:demoDrive,navigation:avionics.navigation,radioCompass:radioReview,
    onElectrical:avionics.setFlightBus,invalidate:()=>{applyDemoFlight();settleFrames=3;}});
   panelReview?.onChange(()=>{updatePanelDemo();updateRadioDemo();});
   disposePanelReview=bindAS33PanelInteraction($('#after'),{model,panelControls:panelReview},{camera,active:()=>refined});
   disposeLXReview=bindAS33LXInteraction($('#after'),{model,navigation:avionics.navigation},{camera,active:()=>refined,onFeedback:()=>{applyDemoFlight();settleFrames=3;}});
   updatePanelDemo();
   disposeRadioReview=bindAS33RadioInteraction($('#after'),{model,radioCompass:radioReview},
    {camera,active:()=>refined&&current==='avionicsright',onChange:updateRadioDemo});
   updateRadioDemo();
  }
  createPedalTubSection(model);scenes[index].add(model);models.push(model);
 }
 // Clone the baseline into the right scene for a reliable A/B toggle.
 baselineRight=models[0].clone(true);const materials=new Map();
 baselineRight.traverse(o=>{if(o.isMesh){const clone=source=>{if(materials.has(source))return materials.get(source);const m=source.clone();m.onBeforeCompile=source.onBeforeCompile;m.customProgramCacheKey=source.customProgramCacheKey;if(m.isMeshStandardMaterial)m.envMap=scenes[1].environment;materials.set(source,m);return m;};o.material=Array.isArray(o.material)?o.material.map(clone):clone(o.material);}});
 baselineRight.visible=false;scenes[1].add(baselineRight);
 if(!canopyClip)throw new Error('The native canopy animation is missing');
 for(const model of [...models,baselineRight]){const mixer=new THREE.AnimationMixer(model),action=mixer.clipAction(canopyClip);action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;const air=mixer.clipAction(airbrakeClip),trim=mixer.clipAction(trimClip),flap=mixer.clipAction(flapClip),pitch=mixer.clipAction(stickPitchClip),roll=mixer.clipAction(stickRollClip),rudder=mixer.clipAction(rudderClip);for(const control of [air,trim,flap,pitch,roll,rudder]){control.setLoop(THREE.LoopOnce,1);control.clampWhenFinished=true;control.play();control.paused=true;}canopyPoses.push({mixer,action,air,trim,flap,pitch,roll,rudder});}
 ready=true;$('#source').value=comparison;setView(current);$('#status').textContent=`Ready · ${interiorCount} interior surfaces · synchronized canopy and cameras`; 
 $('#after').dataset.ready='true';
}catch(error){$('#status').textContent='Model could not load: '+error.message;console.error(error);}
let inspectionDirty=true;controls.addEventListener('change',()=>{inspectionDirty=true;});
let lastDemoTime=0;
renderers[1].setAnimationLoop(now=>{
 const dt=lastDemoTime?Math.min((now-lastDemoTime)/1000,.05):0;
 lastDemoTime=now;
 if(document.hidden)return;controls.update();if(!ready)return;
 if(refined&&(demoDrive.rpm>0||(!demoDrive.isolated&&(demoDrive.travel!==(demoDrive.extended?12:0)||demoDrive.command>0)))){
  demoDrive.step(dt,31,1.2);
  panelReview?.syncDrive();
  reviewAvionics?.setFlightData({...demoFlight,headingDeg:radioReview.state.heading,electricDrive:demoDrive});
  updatePanelDemo();settleFrames=3;
 }
 if(inspectionDirty)settleFrames=3;
 if(settleFrames<=0)return;settleFrames--;inspectionDirty=false;
 // Render the previous aircraft in either viewport without reloading or moving
 // the camera, so the before/after switch cannot hide a geometry difference.
 if(comparison==='baseline')drawInspection(0);
 drawInspection(1);
 drawCockpitDimensions();
});
$('#show-dimensions').onchange=drawCockpitDimensions;
addEventListener('pagehide',()=>{disposeRadioReview();disposePanelReview();disposeLXReview();panelReview?.dispose();controls.dispose();paneResize.disconnect();for(const {mixer}of canopyPoses)mixer.stopAllAction();},{once:true});
