import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {PixelField} from '../../src/rendering/babylon/pixel-field.js';
import {isFlightPBR} from '../../src/rendering/babylon/flight-surface.js';
import {bindPoseTracks} from '../as33/pose-tracks.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Clamp as clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {LX9070} from '../../src/flight/instruments/lx/9070/device.js';
import {mePolar} from '../../src/flight/instruments/lx/9070/me-polar.mjs';
import {bindAS33YawString} from '../as33/cockpit-motion.js';
import {configureAS33Shadows} from '../as33/shadows.js';
import {makeMasterLens,makeMasterCanopy,makeVentGuide} from './master-glass.js';
import {finishCabin} from './master-finish.js';
import {applyVisibility} from './master-visibility.js';
import {bindElectricPropeller} from './propeller.js';
import {ElectricDrive} from './drive.js';
import {defaults,flapFraction} from './master-systems.js';
import {bindDisplays} from './master-displays.js';
import {motorMirror} from './master-mirror.js';
import {bindPilot} from './master-pilot.js';
import {masterControls} from './master-controls.js';

// The master opens with the Nordic mirror angle baked into both meshes.
// Rotate about the original ball joint for the optional Euroglide fit.
function fitHood(node,setup){
 const euro=setup==='Euroglide';
 node('Hood detail | Nordic').visible=!euro;
 for(const name of ['Crown housing','Port button','Starboard clip']){
  const part=node('Hood mount | '+name);
  part.scale.set(1,1,1);
  part.visible=euro;
 }
 if(!euro)return;
 const rad=Math.PI/180;
 const angle=(yaw,tilt,roll)=>Quaternion.RotationYawPitchRoll(-yaw*rad,tilt*rad,-roll*rad);
 const q=angle(11,10,2).multiply(angle(26,8,-30).conjugate());
 const joint=new Vector3(-.1985,.65,-1.035);
 const offset=joint.subtract(joint.clone().applyRotationQuaternionInPlace(q));
 for(const part of [node('Mirror bezel'),node('Silvered mirror')]){
  part.position.set(part.position.x+offset.x,part.position.y+offset.y,part.position.z+offset.z);
  part.quaternion.set(q.x,q.y,q.z,q.w);
 }
}

export function prepareMaster({scene:model,animations,asset},{reflection=null,maxAnisotropy=4,onMacCready,drive=new ElectricDrive(),visibility,pilot,commands=()=>{}}={}){
 const objects=new Map(),glass=[],resources=new Set();
 const guides=new Map();
 const {version,revision,registration}=asset.extras;
 const exteriorFinish=new URLSearchParams(globalThis.location?.search).get('finish')==='used'?'used':'pristine';
 const finish={exteriorFinish,version,revision,registration,setup:pilot?.userData.flightSetup??'Rest',canopies:0,covers:0,displays:4};
 function trackMaterial(m){
  resources.add(m);
  for(const v of Object.values(m))if((v instanceof PixelField||v?.isTexture)&&v!==reflection&&!v.isRenderTargetTexture){
   resources.add(v);v.anisotropy=Math.min(12,maxAnisotropy);
  }
 }
 model.traverse(o=>{
  // GLTFLoader places primitives of multi-material nodes in a group.
  // Use the same per-material key as the daylight bake on its mesh children.
  const parent=o.parent?.userData.name;
  if(o.isMesh&&!o.userData.name&&/^(R2 |Canopy surround)/.test(parent)&&o.parent.isGroup){
   o.userData.name=parent+' / '+o.material.name;
   // The frame shares its inner finish with baked latch parts, but has no
   // per-vertex lighting data of its own.
   if(parent.startsWith('Canopy surround')&&o.material.name.startsWith('R2 |'))o.material=o.material.clone();
  }
  const name=o.userData.name??o.name;
  objects.set(name,o);
  if(!o.isMesh)return;
  const mat=o.material;
  resources.add(o.geometry);trackMaterial(mat);
  // Select the authored finish once, before Babylon uploads or batches
  // the geometry. The clean variant has no residue sampler.
  const role=mat.userData.exteriorFinish;
  if(role){
   if(role==='panel'&&exteriorFinish==='pristine'&&mat.name.endsWith(' | leading edge'))mat.map=null;
   const {color,_wear}=o.geometry.attributes;
   if(exteriorFinish==='used'&&_wear){
    const tire=role==='tyre';
    for(let i=0;i<color.count;i++){
     const amount=_wear.getX(i),base=color.getX(i);
     if(tire)color.setXYZ(i,base*(1+.95*amount),base*(1+.63*amount),base*(1+.32*amount));
     else color.setXYZ(i,base*(1-.06*amount),base*(1-.075*amount),base*(1-.09*amount));
    }
   }
  }
  if(mat.name==='Me | optical acrylic | formed'){
   o.userData.as33Glass=true;glass.push(o);finish.canopies++;
   o.material=makeMasterCanopy(mat,reflection);
  }else if(mat.name==='Me | polycarbonate guide'||mat.name==='Me | polished acrylic edge'){
   if(!guides.has(mat))guides.set(mat,makeVentGuide(mat,reflection));
   o.material=guides.get(mat);
  }else if(name.startsWith('R2 Glass |')){
   o.userData.instrumentGlass=true;finish.covers++;
   o.material=makeMasterLens(o,name.slice(11),reflection);
  }else if(name.startsWith('R2 ')){
   o.userData.as33MeReflectionSurface=true;
   if(!mat.transparent&&isFlightPBR(mat)){
    mat.shadowSide=Mesh.DOUBLESIDE;
    if(name==='R2 Carbon instrument board'){
     mat.envMapIntensity=.73;
    }else if(mat.metalness>.48)mat.envMapIntensity=1.12;
   }
  }
  if(reflection&&isFlightPBR(o.material))o.material.envMap=reflection;
 });
 function node(name){
  const target=objects.get('R2 '+name)??objects.get(name);
  if(!target)throw new Error('AS 33 Me master missing '+name);
  return target;
 }
 fitHood(node,finish.setup);
 const mirror=motorMirror(model,node('Silvered mirror'),reflection);
 const s=defaults(),nav=new LX9070({polar:mePolar,mass:495,onMacCready});
 // Use the high-contrast factory terrain palette on this installation.
 nav.config.palette='mountains';
 const display=bindDisplays(node,s,nav,drive);
 const panelControls=masterControls({model,node,s,drive,nav,commands,display});
 const tracks=bindPoseTracks(model,animations),sample=tracks.fraction;
 const shaft=node('AS2F1-6 | propeller shaft.002'),indexed=shaft.quaternion.clone(),exposure=bindElectricPropeller(shaft);
 const hinge=node('Forward canopy hinge.002');
 // The live yarn replaces the hidden 492-triangle static thread.
 const yawString=bindAS33YawString(model,{rings:41,sides:6});
 const lamp=name=>{
  const o=node(name);
  return o.material=o.material.clone();
 };
 const beacon=lamp('Skin | ACL • diode');
 const valves=Array.from({length:5},(_,i)=>lamp('Valve indicator '+(i+1)));
 finishCabin(model);
 if(visibility){
  finish.visibility=applyVisibility(model,visibility);
  resources.add(visibility.map);
 }
 configureAS33Shadows(model,true);
 // Attach after the airframe's lightmap, control bindings and finish pass.
 const seated=pilot?bindPilot(model,pilot,node):null;
 const binnacle=node('Instrument binnacle');
 let cockpit=false,pilotEnabled=true,inspection=null;
 function syncPilot(){
  seated?.show(cockpit&&pilotEnabled&&inspection!=='Harness'&&!s.jettisoned);
  // The footwell inspection camera is inside the back of the panel.
  // Cut away just its shell for this angle, leaving the pedals pickable.
  binnacle.visible=!(cockpit&&inspection==='Pedals');
 }
 model.traverse(o=>{
  if(!o.isMesh)return;
  if(o.userData.instrumentGlass)o.receiveShadow=true;
  resources.add(o.geometry);trackMaterial(o.material);
  if(o.skeleton?.dispose)resources.add(o.skeleton);
 });
 model.position.set(0,-.52,2.15);
 const eye=new Vector3(model.position.x,.81+model.position.y,-1.67+model.position.z);
 const phase=new Quaternion(),base=new Quaternion(indexed.x,indexed.y,indexed.z,indexed.w);
 const colours=new Map();
 function setLamp(target,hex){
  if(!colours.has(hex))colours.set(hex,Color3.FromInts(hex>>16,hex>>8&255,hex&255).toLinearSpace(true));
  const {r,g,b}=colours.get(hex);
  if(target instanceof Color3)target.set(r,g,b);else target.setRGB(r,g,b);
 }
 let distance=0,canopy=0,release=0;
 function pose(dt,{roll=0,pitch=0,yaw=0,flapIndex=4,gearUp=1,brake=0,groundSpeed=0,canopy:requested=0,trim=0,electricDrive=drive}={}){
  panelControls.syncDrive();
  const motor=electricDrive??drive;
  s.clock+=dt;if(motor.rpm>1)s.motorSeconds+=dt;
  distance+=groundSpeed*dt;
  hinge.visible=!s.jettisoned;
  canopy=s.jettisoned?1:clamp(requested,canopy-dt/3.2,canopy+dt/3.2);
  release=Math.max(0,release-dt);
  sample('Canopy',canopy);sample('Vent',s.vent);
  sample('Tow',Math.min(1,release*9,(.42-release)*18));
  sample('LandingGear',gearUp);sample('Airbrakes',brake);
  sample('Roll',(1-roll)/2);sample('Pitch',(1-pitch)/2);
  sample('Pedals',(1+yaw)/2);sample('Trim',.45+(trim>0?.55:.45)*trim);
  sample('Ailerons',(1+roll)/2);sample('Elevator',(1+pitch)/2);
  // Positive yaw input presses the left pedal. The native rudder clip
  // starts with the trailing edge left and ends with it right.
  sample('Rudder',(1-yaw)/2);
  sample('Flaps',flapFraction(flapIndex));sample('FlapDetents',flapIndex/7);
  sample('MainWheelSpin',distance/(2*Math.PI*.174)%1);sample('TailWheelSpin',distance/(2*Math.PI*.1)%1);
  sample('NozzleYaw',s.nozzleYaw);sample('NozzlePitch',s.nozzlePitch);sample('NozzleFlow',s.nozzleFlow);
  sample('Backrest',s.backrest);
  for(let i=0;i<3;i++)sample('Water '+(i+1),s.water[i]);
  tracks.actions.get('Powerplant cycle').time=motor.travel??0;
  tracks.update();
  syncPilot();seated?.update();
  const turn=-(motor.phase??0)*.5;
  phase.set(0,0,Math.sin(turn),Math.cos(turn));
  base.multiplyToRef(phase,phase);
  shaft.quaternion.set(phase.x,phase.y,phase.z,phase.w);
  exposure.update(motor.rpm??0);
  eye.y=model.position.y+.81+.06*(s.seatHeight-.5);
  eye.z=model.position.z-1.67+.11*(s.backrest-.5);
  setLamp(beacon.emissive,s.acl&&s.flightPowered&&s.clock%1.05<.095?0xff1000:0);
  for(let j=0;j<5;j++){
   const i=[0,1,1,0,2][j],open=s.water[i]===1||i===2&&s.water[1]===1;
   const lit=s.flightPowered&&open;
   setLamp(valves[j].emissive,lit?(s.tanks[i]>0?0xff8d15:0x24ff8c):0);
   setLamp(valves[j].color,lit?0xeeeeee:0x242b28);
  }
  for(const [i,key] of ['leftWiper','rightWiper'].entries()){
   if(!s.flightPowered)continue;
   s.wipers[i]=clamp(s.wipers[i]+(s[key]?dt:-dt)/8,0,1);
   if(s[key]&&s.wipers[i]===1){
    nav.bugs=Math.max(0,nav.bugs-5);nav.dirt=nav.bugs;
    panelControls.actuate(key);
   }
  }
 }
 return {master:true,model,mirror,glass,eye,yawString,finish,navigation:nav,panelControls,state:s,drive,
  setCockpitView(value){cockpit=!!value;syncPilot();},
  setInspectionView(view){inspection=view;syncPilot();},
  setPilotVisible(value){pilotEnabled=!!value;syncPilot();},
  get hasPilot(){return !!seated;},
  get canopyClosed(){return canopy<.01;},get canopy(){return canopy;},
  reset(){drive.reset();hinge.visible=true;distance=canopy=release=0;display.reset();nav.reset();nav.config.palette='mountains';panelControls.reset();yawString.reset();syncPilot();},
  setNeedleDriver:display.setNeedleDriver,
  pullRelease(){release=.42;},pose,screenLighting:display.lighting,display:display.update,mechanical:display.mechanical,
  dispose(){
   mirror.dispose();panelControls.dispose();display.dispose();nav.dispose();yawString.dispose();tracks.dispose();
   model.parent?.remove(model);
   for(const r of resources)r.dispose();
  }
 };
}
