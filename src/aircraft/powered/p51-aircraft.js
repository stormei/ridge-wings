import {FlightGeometry,FlightStream} from '../flight-geometry.js';
import {FlightPart} from '../flight-part.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {loadAircraftMap} from '../gltf-materials.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {applyInstrumentTransform,interpolate,createInstrumentPivot} from './instrument-transform.js';
import {createExteriorCanopyMaterial} from '../aircraft-exterior.js';
import {createCanopyCues} from '../../rendering/cockpit/canopy-cues.js';
import {addCanopyEdgeDistance} from '../../rendering/cockpit/canopy-edge-distance.js';
import {createPropellerVisual} from './propeller-visual.js';

export const P51={name:'P-51D',intro:'P-51D MUSTANG · ASSISTED CIVILIAN RACING',modelUrl:'/models/p51d/p51d.glb',wingspanM:11.28,modelRotationY:Math.PI,marker:'P51D_FLIGHTGEAR',type:'powered',fdmModel:'p51d',
 fdmFiles:['p51d.xml','Packard-V-1650-7.xml','P51prop.xml','vacuum-system.xml','parking-brake.xml','indicated-airspeed.xml','alpha-buffet.xml','compressability.xml','tail-wheel.xml','hydraulic.xml','electrical.xml'],enginePath:'aircraft/p51d',systemsPath:'aircraft/p51d',
 fdmInitProperties:[['controls/fuel/on',1],['controls/fuel/tank-selector',0],['controls/engines/engine/master-bat',1],['controls/engines/engine/supercharger-switch',0],['propulsion/fuel_pump',1],['fcs/advance-cmd-norm',.8],['controls/gear/tailwheel-lock',1],['systems/engine-running',1],['systems/fuel-pressure',1],['systems/engine/fuel-pump-psi/unclipped',1],['ap/throttle-cmd-norm',.65],['aero/game-pitch-damping-factor',1.7],['aero/game-roll-damping-factor',1.4]],
 retractableGear:true,initialGear:0,cockpitFov:78,cockpitPitchDeg:-16,initialSpeedKts:220,initialGammaDeg:0,initialAlphaDeg:2,elevatorNeutral:0,elevatorSign:1,stallKts:88,stallDirtyKts:73,approachKts:105,bestGlideKts:150,vneKts:440,initialPower:.65,maxFlaps:50,
 limits:'P-51D · STALL ~88 KT CLEAN · APPROACH ~105 KT · VNE 440 KT'};

export async function prepareP51(model,{reflection,transmission,worldToAircraft,imageDecoder,anisotropy=8,fabricNormal,rubberNormal,instrumentGlass}){
 const inner=[],outer=[],materials=[],pilots=[],capture=[],owned=[],lenses=[];
 const blank=new PixelField(new Uint8Array([0,0,0,255]),1,1,Constants.TEXTUREFORMAT_RGBA);owned.push(blank);
 const normals={};
 for(const [key,file] of Object.entries({fus:'fusNormals.png',wing1:'wing1Normals.png',wing2:'wing2Normals.png'})){
  const t=await loadAircraftMap('/models/p51d/'+file,{imageDecoder,anisotropy});normals[key]=t;owned.push(t);
 }
 model.traverse(o=>{
  if(!o.isMesh)return;
  const n=(o.userData.sourceName||o.name).toLowerCase();
  o.castShadow=false;o.receiveShadow=!o.userData.glass;o.userData.foregroundCastsShadow=!o.userData.glass;
  if(o.userData.pilot)pilots.push(o);
  if(o.userData.glass){
   const canopy=/canopy|windshield|windscreen/.test(n)&&!o.userData.instrument;
   if(!canopy){o.material=instrumentGlass;return;}
   if(/interior|inside/.test(n)){
    addCanopyEdgeDistance(o.geometry);
    o.material=createCanopyCues({roughness:blank,perimeter:blank,skyReflection:reflection,worldToAircraft,closedShell:false,staticCockpit:true,nativeCanopyUv:true,transmission});
    o.renderOrder=2;inner.push(o);materials.push(o.material);
   }else{o.material=createExteriorCanopyMaterial(reflection,transmission);o.material.side=Mesh.DOUBLESIDE;o.renderOrder=3;outer.push(o);}
   return;
  }
  const cockpit=(o.userData.cockpit||/^(panel|instrumentShroud|fugelageInside|windshieldFrame|amorGlassLowerFrame|frontCanopySeal)$/i.test(n))&&!o.userData.pilot;
  if(cockpit){capture.push(o);o.userData.cockpitCapture=true;}
  const convert=source=>{
   const m=source.clone();m.surface='coated';
   m.side=m.shadowSide=Mesh.DOUBLESIDE;m.envMap=reflection;m.envMapIntensity=cockpit?.45:.85;
   m.roughness=cockpit?.65:.32;m.clearcoat=cockpit?.04:.3;m.clearcoatRoughness=.28;
   // Original bare-metal skin retains its own rivet/panel normal maps. Painted
   // surfaces and canopy framing are not assigned a glider gelcoat texture.
   if(!cockpit&&!o.userData.pilot){
    m.metalness=.62;
    const texture=(source.map?.name||'').toLowerCase();
    const key=/wing1/.test(texture)?'wing1':/wing2/.test(texture)?'wing2':'fus';
    if(/fuselage|cowl|wing|stabilizer|fillet|fairing|door|rudder|elevator|aileron|flap/.test(n)){m.normalMap=normals[key];m.normalScale.set(.35,.35);}
   }
   if(/tire|tyre|rubber|boot/.test(n)){m.metalness=0;m.roughness=.88;m.clearcoat=0;m.normalMap=rubberNormal;m.normalScale.set(.2,.2);}
   if(/pilot|seat|cushion|cloth|harness/.test(n)){m.metalness=0;m.roughness=.85;m.clearcoat=0;m.normalMap=fabricNormal;m.normalScale.set(.16,.16);}
   if(cockpit&&/panel|console|frame|cover/.test(n)){m.metalness=.08;m.normalMap=rubberNormal;m.normalScale.set(.09,.09);}
   if(o.userData.instrument){
    m.metalness=/bezel|screw/.test(n)?.45:0;m.roughness=/bezel|screw/.test(n)?.38:.66;
    if(m.map&&/face|scale|needle|card|dial/.test(n)){m.emissive.set(1,1,1);m.emissiveMap=m.map;m.emissiveIntensity=.12;}
   }
   if(m.map)m.map.anisotropy=anisotropy;
   return m;
  };
  o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);
  // These legacy gauges have authored faces/bezels but no separate lens.
  // Fit glass to their original circular face rather than inventing a panel.
  if(o.userData.instrument&&/^face$/i.test(n)&&!/Attitude|Compass/i.test(o.userData.sourceFile||'')){
   o.geometry.computeBoundingBox();const box=o.geometry.boundingBox,size=box.max.subtract(box.min);
   if(size.z<.003&&size.x>.025&&Math.abs(size.x-size.y)<size.x*.12){
    const geometry=lensGeometry(Math.min(size.x,size.y)*.48);owned.push(geometry);
    const lens=new FlightPart(model.node.getScene(),o.name+'_LENS',geometry,instrumentGlass);lens.position.copyFrom(Vector3.Center(box.min,box.max));lens.position.z=box.max.z+.0012;
    lens.userData.glass=true;lens.userData.instrument=true;lens.renderOrder=4;lenses.push([o.parent,lens]);
   }
  }
 });
 for(const [parent,lens] of lenses)parent.attach(lens);
 // A windshield without an authored inward duplicate still needs an interior
 // material; only duplicate that pane, not a second complete canopy shell.
 for(const pane of outer){
  if(inner.some(o=>/canopy/.test((o.userData.sourceName||'').toLowerCase()))&&/canopy/.test((pane.userData.sourceName||'').toLowerCase()))continue;
  const copy=new FlightPart(model.node.getScene(),pane.name+'_INSIDE',pane.geometry,createCanopyCues({roughness:blank,perimeter:blank,skyReflection:reflection,worldToAircraft,staticCockpit:true,transmission}));
  copy.position.copyFrom(pane.position);copy.quaternion.copyFrom(pane.quaternion);copy.scale.copyFrom(pane.scale);copy.userData.glass=true;copy.renderOrder=2;pane.parent.attach(copy);inner.push(copy);materials.push(copy.material);
 }
 return {inner,outer,materials,pilots,capture,dispose(){owned.forEach(t=>t.dispose());}};
}


export function p51Property(property,get){
 const p=property.replace(/^\//,'');
 const aliases={
  'instrumentation/airspeed-indicator/indicated-speed-kt':'velocities/vc-kts',
  'instrumentation/altimeter/indicated-altitude-ft':'position/h-sl-ft',
  'instrumentation/attitude-indicator/indicated-pitch-deg':'attitude/theta-deg',
  'instrumentation/attitude-indicator/indicated-roll-deg':'attitude/phi-deg',
  'instrumentation/heading-indicator/indicated-heading-deg':'attitude/psi-deg',
  'instrumentation/magnetic-compass/indicated-heading-deg':'attitude/psi-deg',
  'instrumentation/vertical-speed-indicator/indicated-speed-fpm':'velocities/h-dot-fps',
  'instrumentation/slip-skid-ball/indicated-slip-skid':'aero/beta-deg',
  'instrumentation/turn-indicator/indicated-turn-rate':'velocities/r-rad_sec',
  'engines/engine/rpm':'propulsion/engine/engine-rpm',
  'engines/engine[6]/rpm':'propulsion/engine/propeller-rpm',
  'engines/engine[6]/n1':'propulsion/engine/blade-angle',
  'engines/engine/mp-inhg':'propulsion/engine/map-inhg',
  'engines/engine/oil-pressure-psi':'systems/engine/oil-pressure-psi',
  'engines/engine/oil-temperature-degf':'propulsion/engine/oil-temperature-degF',
  'controls/engines/engine/throttle':'fcs/throttle-cmd-norm',
  'controls/engines/engine/propeller-pitch':'fcs/advance-cmd-norm',
  'controls/engines/engine/mixture':'fcs/mixture-cmd-norm',
  'controls/flight/aileron':'fcs/aileron-cmd-norm','controls/flight/elevator':'fcs/elevator-cmd-norm','controls/flight/rudder':'fcs/rudder-cmd-norm',
  'controls/gear/gear-down':'gear/gear-pos-norm',
  'gear/gear[0]/position-norm':'gear/gear-pos-norm','gear/gear[1]/position-norm':'gear/gear-pos-norm',
  'surface-positions/flap-pos-norm':'fcs/flap-pos-norm',
  'aircraft/surface-positions/aileron-pos-norm':'fcs/aileron-cmd-norm-actuator','aircraft/surface-positions/elevator-pos-norm':'fcs/elevator-cmd-norm-actuator','aircraft/surface-positions/rudder-pos-norm':'fcs/rudder-cmd-norm-actuator',
  'controls/engines/engine[0]/throttle':'fcs/throttle-cmd-norm','controls/engines/engine[0]/mixture':'fcs/mixture-cmd-norm','controls/engines/engine[0]/propeller-pitch':'fcs/advance-cmd-norm',
  'aircraft/controls/lever-pos-norm':'gear/gear-pos-norm',
  'instrumentation/remote-compass-indicator/indicated-heading-deg':'attitude/psi-deg',
  'accelerations/pilot/z-accel-fps_sec[0]':'accelerations/pilot-z-ft_sec2',
  'controls/flight/aileron-trim':'fcs/roll-trim-cmd-norm','controls/flight/elevator-trim':'fcs/pitch-trim-cmd-norm','controls/flight/rudder-trim':'fcs/yaw-trim-cmd-norm',
 };
 if(p==='instrumentation/airspeed-indicator/ias-mph')return get('velocities/vc-kts')*1.15077945;
 if(p==='engines/engine/mp-osi')return get('propulsion/engine/map-inhg')*.491154*16;
 if(p==='instrumentation/attitude-indicator/serviceable')return 1;
 if(p==='instrumentation/clock/local-sec')return get('simulation/sim-time-sec')+12*3600;
 if(p==='fdm/jsbsim/systems/engine/oil-pressure-psi')return get('propulsion/engine/oil-pressure-psi');
 if(p==='fdm/jsbsim/systems/engine/oil-temp-degC')return (get('propulsion/engine/oil-temperature-degF')-32)*5/9;
 if(p==='fdm/jsbsim/systems/engine/coolant-temp-degC')return (get('propulsion/engine/cht-degF')-32)*5/9;
 if(p==='fdm/jsbsim/systems/engine/fuel-pump-psi')return get('propulsion/engine/engine-rpm')>400?16:0;
 if(p.startsWith('fdm/jsbsim/'))return get(p.slice(11));
 if(p==='sim/multiplay/generic/float[0]'){const g=get('gear/gear-pos-norm');return g>.02&&g<.98?1:0;}
 const trim={'sim/multiplay/generic/float[18]':'fcs/pitch-trim-cmd-norm','sim/multiplay/generic/float[19]':'fcs/roll-trim-cmd-norm','sim/multiplay/generic/float[20]':'fcs/yaw-trim-cmd-norm'};
 if(trim[p])return get(trim[p]);
 if(p==='instrumentation/altimeter/setting-inhg')return 29.92;
 if(p==='canopy/position-norm')return 0;
 if(p==='sim/multiplay/generic/float[15]')return get('fcs/aileron-cmd-norm-actuator');
 if(p==='sim/multiplay/generic/float[16]')return get('fcs/elevator-cmd-norm-actuator');
 if(p==='sim/multiplay/generic/float[17]')return get('fcs/rudder-cmd-norm-actuator');
 if(p.startsWith('sim/multiplay/'))return 0;
 const v=get(aliases[p]||p);
 return p==='instrumentation/vertical-speed-indicator/indicated-speed-fpm'?v*60:p==='instrumentation/turn-indicator/indicated-turn-rate'?v*180/Math.PI:v;
}

export function bindP51Animations(model){
 const owners=[];model.traverse(o=>{if(o.userData.flightlineAnimations)owners.push(o);});
 const animations=[];
 for(const owner of owners)for(const a of JSON.parse(owner.userData.flightlineAnimations)){
  const parts=[];owner.traverse(o=>{if(o.isMesh&&a.names.includes(o.userData.sourceName)&&!o.name.endsWith('_INSIDE'))parts.push(o);});
  if(!parts.length)continue;
  const pivot=createInstrumentPivot(owner,parts,a.center);
  const axis=Vector3.FromArray(a.axis).normalize();
  const blur=a.spin&&a.names.some(n=>/propblade/i.test(n))?createPropellerVisual(parts.filter(o=>/propblade/i.test(o.userData.sourceName)),pivot,axis,{diameterM:3.5052,bladeCount:4}):null;
  animations.push({...a,pivot,neutral:pivot.position.clone(),axis,angle:0,blur});
 }
 return (get,dt)=>{
  for(const a of animations){
   const value=p51Property(a.property,get);if(!Number.isFinite(value))continue;
   let angle=interpolate(a.table,value)*a.factor+a.offset;
   // Original multiplayer RPM is engine RPM and factor=.479 accounts for
   // Merlin reduction gearing. Here we drive it from actual propeller RPM.
   if(a.spin){a.angle=(a.angle+value*6*dt)%360;angle=a.angle;}
   if(a.blur)a.blur.update(value);
   applyInstrumentTransform(a,angle);
  }
 };
}

function lensGeometry(radius){
 const p=[0,0,0],uv=[.5,.5],normal=[0,0,1],indices=[];
 for(let i=0;i<=64;i++){
  const x=Math.cos(i*Math.PI/32),y=Math.sin(i*Math.PI/32);
  p.push(radius*x,radius*y,0);uv.push(.5+.5*x,.5+.5*y);normal.push(0,0,1);
  if(i>0)indices.push(0,i,i+1);
 }
 const stream=(a,n)=>new FlightStream(Float32Array.from(a),n);
 return new FlightGeometry({position:stream(p,3),normal:stream(normal,3),uv:stream(uv,2)},new FlightStream(Uint16Array.from(indices),1));
}
