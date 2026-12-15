import * as THREE from 'three';
import {createExteriorCanopyMaterial} from '../aircraft-exterior.js';
import {createCanopyCues} from '../../rendering/cockpit/canopy-cues.js';
import {createPropellerVisual} from './propeller-visual.js';

export const PA18={name:'PA-18',intro:'PA-18 SUPER CUB · 150 HP · BUSH WHEELS',modelUrl:'/models/pa18/pa18-bush-preview.glb',wingspanM:10.7442,modelRotationY:Math.PI,marker:'PA18',limits:'PA-18 · PROVISIONAL FLIGHT MODEL · STALL 38 KT · VNE 133 KT',type:'powered',fdmModel:'pa18',fdmFiles:['pa18.xml','pa18-aero.xml','pa18-controls.xml','pa18-engine.xml','pa18-prop.xml'],enginePath:'aircraft/pa18',systemsPath:'aircraft/pa18',fdmInitProperties:[['/sim/model/j3cub/pa-18',1],['/sim/model/pa-18/flaps',1]],cockpitFov:66,cockpitPitchDeg:-7,initialSpeedKts:75,initialGammaDeg:0,initialAlphaDeg:3,elevatorNeutral:0,elevatorSign:1,stallKts:38,stallDirtyKts:33,approachKts:50,bestGlideKts:60,vneKts:133,initialPower:.65,maxFlaps:50};

export function preparePa18(model,{reflection,transmission,worldToAircraft,anisotropy=8}){
 const inner=[],outer=[],materials=[],clones=[];
 const blank=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);blank.needsUpdate=true;
 const normal=new THREE.TextureLoader().load('/models/pa18/airframe-normal.png');normal.flipY=false;normal.anisotropy=anisotropy;
 model.traverse(o=>{
  if(!o.isMesh)return;
  const n=(o.userData.sourceName||o.name).toLowerCase();
  const cabin=/^(screen|window_(l_0|r_0|rear_l_0|rear_r_0|top))$/.test(n);
  o.userData.foregroundCastsShadow=!o.userData.glass;o.castShadow=false;o.receiveShadow=!o.userData.glass;
  o.userData.cockpitCapture=!o.userData.glass&&(o.userData.instrument||/interior|seat|stick|panel|frame|floor|cable|throttle|door|trim|handle/.test(n));
  if(o.userData.glass){
   if(!cabin){o.material=new THREE.MeshPhysicalMaterial({color:0xffffff,transparent:true,opacity:.055,roughness:.12,depthWrite:false,side:THREE.DoubleSide});return;}
   o.material=createExteriorCanopyMaterial(reflection,transmission);o.material.side=THREE.DoubleSide;o.material.forceSinglePass=true;outer.push(o);
   const m=createCanopyCues({roughness:blank,perimeter:blank,skyReflection:reflection,closedShell:false,worldToAircraft,staticCockpit:true,transmission});
   const copy=new THREE.Mesh(o.geometry,m);copy.name=`${o.name}_INSIDE`;copy.position.copy(o.position);copy.quaternion.copy(o.quaternion);copy.scale.copy(o.scale);copy.userData.glass=true;copy.renderOrder=2;copy.visible=false;
   clones.push([o.parent,copy]);inner.push(copy);materials.push(m);return;
  }
  const convert=source=>{
   const m=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(m,source);
   m.side=m.shadowSide=THREE.DoubleSide;m.roughness=.43;m.clearcoat=.28;m.clearcoatRoughness=.29;m.envMap=reflection;m.envMapIntensity=.8;
   if(o.userData.cockpitCapture){m.roughness=.68;m.clearcoat=.08;m.envMapIntensity=.6;}
   if(/tyre|tail_wheel_bush/.test(n)){m.color.set(0x252728);m.map=null;m.roughness=.89;m.clearcoat=0;}
   if(/seat/.test(n)){m.roughness=.85;m.clearcoat=0;}
   if(/axle|coil|brake_cable|exhaust|hinge/.test(n)){m.metalness=.55;m.roughness=.42;}
   if(/nose_p18|propeller_[01]/.test(n)){m.roughness=.3;m.clearcoat=.45;}
   if(!o.userData.cockpitCapture&&/^(wing_[lr]_p18|nose_p18|fuselage_p18|tailplane_p18|rudder_p18|elevator_p18|aileron_[lr]|flaps_p18)/.test(n)){m.normalMap=normal;m.normalScale.set(.16,.16);}
   if(m.map)m.map.anisotropy=anisotropy;
   return m;
  };
  o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);
 });
 for(const [parent,copy] of clones)parent.add(copy);
 const eye=new THREE.Object3D();eye.name='COCKPIT_CAMERA';eye.position.set(0,-.2,.42);model.add(eye);
 return {inner,outer,materials};
}

function interpolate(table,x){
 if(!table.length)return x;
 if(x<=table[0][0])return table[0][1];
 for(let i=1;i<table.length;i++)if(x<=table[i][0]){const a=table[i-1],b=table[i];return THREE.MathUtils.lerp(a[1],b[1],(x-a[0])/(b[0]-a[0]));}
 return table.at(-1)[1];
}
export function bindPa18Animations(model){
 const owners=[];model.traverse(o=>{if(o.userData.flightlineAnimations)owners.push(o);});
 const animations=[];
 for(const owner of owners)for(const a of JSON.parse(owner.userData.flightlineAnimations)){
  const parts=[];owner.traverse(o=>{if(o.isMesh&&a.names.includes(o.userData.sourceName)&&!o.name.endsWith('_INSIDE'))parts.push(o);});
  if(!parts.length)continue;
  const parent=parts.every(p=>p.parent===parts[0].parent)?parts[0].parent:owner;
  const pivot=new THREE.Group();owner.updateWorldMatrix(true,true);pivot.position.fromArray(a.center);owner.localToWorld(pivot.position);parent.worldToLocal(pivot.position);parent.add(pivot);parent.updateWorldMatrix(true,true);
  for(const part of parts)pivot.attach(part);
  const axis=new THREE.Vector3(...a.axis).normalize();let blur=null;
  if(a.spin&&a.names.some(n=>n.includes('propeller'))){
   blur=createPropellerVisual(parts,pivot,axis);
  }
  animations.push({...a,pivot,neutral:pivot.position.clone(),axis,angle:0,parts,blur});
 }
 return (get,dt)=>{
  const values={
   'instrumentation/airspeed-indicator/indicated-speed-kt':get('velocities/vc-kts'),
   'instrumentation/altimeter/indicated-altitude-ft':get('position/h-sl-ft'),
   'instrumentation/vertical-speed-indicator/indicated-speed-fpm':get('velocities/h-dot-fps')*60,
   'instrumentation/attitude-indicator/indicated-pitch-deg':get('attitude/theta-deg'),
   'instrumentation/attitude-indicator/indicated-roll-deg':get('attitude/phi-deg'),
   'instrumentation/heading-indicator/indicated-heading-deg':get('attitude/psi-deg'),
   'engines/active-engine/rpm':get('propulsion/engine/engine-rpm'),
   'controls/flight/aileron':get('fcs/aileron-cmd-norm'), 'controls/flight/elevator':get('fcs/elevator-cmd-norm'),
   'controls/flight/rudder':get('fcs/rudder-cmd-norm'),'controls/flight/flaps':get('fcs/flap-pos-norm'),
   'controls/engines/current-engine/throttle':get('fcs/throttle-cmd-norm'),
   'controls/engines/current-engine/mixture':1,
   'surface-positions/left-aileron-pos-norm':get('fcs/left-aileron-pos-norm'),
   'surface-positions/right-aileron-pos-norm':get('fcs/right-aileron-pos-norm'),
   'surface-positions/elevator-pos-norm':get('fcs/elevator-pos-norm'),
   'surface-positions/rudder-pos-norm':get('fcs/rudder-pos-norm'),
   'surface-positions/flap-pos-norm':get('fcs/flap-pos-norm'),
   'instrumentation/altimeter/setting-inhg':29.92,
   'instrumentation/turn-indicator/indicated-turn-rate':get('velocities/r-rad_sec')*180/Math.PI,
   'instrumentation/slip-skid-ball/indicated-slip-skid':get('aero/beta-deg'),
  };
  for(const a of animations){
   const p=a.property.replace(/^\//,'');let value=values[p];
   if(value===undefined&&p.startsWith('fdm/jsbsim/'))value=get(p.slice(11));
   if(value===undefined)continue;
   let angle=interpolate(a.table,value)*a.factor+a.offset;
   if(a.spin){a.angle=(a.angle+value*a.factor*6*dt)%360;angle=a.angle;}
   if(a.blur)a.blur.update(value);
   if(a.translate)a.pivot.position.copy(a.neutral).addScaledVector(a.axis,angle);
   else a.pivot.quaternion.setFromAxisAngle(a.axis,THREE.MathUtils.degToRad(angle));
  }
 };
}
