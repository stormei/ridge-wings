import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {FlightPart} from '../flight-part.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp,Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {addAsk21InstrumentGlass,ensureAsk21CanopyUv} from './ask21-instrument-glass.js';

export function nativeGaugeAngle(def,value){
 const entries=def.entries||[];
 if(entries.length){
  if(value<=entries[0][0])return entries[0][1]+def.offset;
  for(let i=1;i<entries.length;i++)if(value<=entries[i][0]){const a=entries[i-1],b=entries[i];return Lerp(a[1],b[1],(value-a[0])/(b[0]-a[0]))+def.offset}
  return entries.at(-1)[1]+def.offset;
 }
 return value*def.factor+def.offset;
}

export function prepareAsk21Cockpit(model,panel,{reflection=null,instrumentGlass=null}={}){
 const stick=model.getObjectByName('stick-front');if(stick){model.updateMatrixWorld(true);const pivot=new FlightPart(model.node.getScene(),'STICK');pivot.position.set(0,.304,-3.122);model.attach(pivot);pivot.updateMatrixWorld(true);stick.node.getWorldMatrix().multiply(pivot.node.getWorldMatrix().clone().invert()).decompose(stick.scale,stick.quaternion,stick.position);pivot.attach(stick)}
 model.attach(panel);
 const animations=[],materials=new Set(),geometries=new Set();
 panel.traverse(o=>{
  if(o.userData.nativeAnimation){const def=JSON.parse(o.userData.nativeAnimation);animations.push({object:o,def,axis:Vector3.FromArray(def.axis),base:o.quaternion.clone()})}
  if(!o.isMesh)return;
  const source=o.userData.sourceObject||'';
  // FlightGear's baked shadow cards are rectangular alpha quads. They must
  // neither render over the physical panel nor cast solid quad silhouettes.
  const shadowCard=/shadow|^Face2(?:\.001)?$/i.test(source);
  o.userData.ask21Native=true;o.receiveShadow=true;geometries.add(o.geometry);
  if(shadowCard)o.visible=false;
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   materials.add(m);m.envMap=reflection;m.envMapIntensity=.25;m.metalness=0;m.side=Mesh.DOUBLESIDE;
   if(m.opacity<1||/glass|front\.001|shadow|Face2/i.test(o.userData.sourceObject||'')){m.transparent=true;m.depthWrite=false}
  }
  const surfaceMaterials=Array.isArray(o.material)?o.material:[o.material];
  o.userData.foregroundCastsShadow=!shadowCard&&surfaceMaterials.every(m=>!m.transparent&&m.opacity>=1);
  o.castShadow=false;
 });
 const glass=[];model.traverse(o=>{if(o.isMesh&&(/^GLASS_.*SURFACE$/.test(o.name)||/^sliding_window/.test(o.name)))glass.push(o)});
 for(const mesh of glass){ensureAsk21CanopyUv(mesh.geometry);if(/^sliding_window/.test(mesh.name))mesh.name=`GLASS_${mesh.name}`;const inner=new FlightPart(model.node.getScene(),mesh.name,mesh.geometry,mesh.material);inner.position.copyFrom(mesh.position);inner.scale.copyFrom(mesh.scale);inner.quaternion.copyFrom(mesh.quaternion);inner.name=`GLASS_INT_${mesh.name}`;inner.userData={...mesh.userData};mesh.parent.attach(inner)}
 const disposeLenses=addAsk21InstrumentGlass(panel,instrumentGlass);
 let lastHeading=null,turn=0,disposed=false;const delta=Quaternion.Identity(),rotation=Quaternion.Identity();
 return {update({speed=0,altitudeFt=0,vario=0,heading=0,beta=0,dt=0,macCready=0}){
  if(lastHeading!==null&&dt>0)turn=Lerp(turn,((heading-lastHeading+540)%360-180)/dt,1-Math.exp(-dt*4));lastHeading=heading;
  for(const {object,def,axis,base}of animations){
   const p=def.property;let v;
   if(p.includes('airspeed-indicator'))v=speed;
   else if(p.includes('indicated-altitude-ft'))v=altitudeFt;
   else if(p.includes('te-reading-mps'))v=vario;
   else if(p.includes('indicated-heading-deg'))v=heading;
   else if(p.includes('indicated-turn-rate'))v=turn;
   else if(p.includes('indicated-slip-skid'))v=beta;
   else if(p.includes('mc-cready/rot'))v=macCready*60;
   else if(p.includes('setting-inhg'))v=29.92;
   else if(p.includes('pilot-g'))v=1;
   else continue;
   const angle=Clamp(nativeGaugeAngle(def,v),def.min??-Infinity,def.max??Infinity);
   Quaternion.RotationAxisToRef(axis,angle*Math.PI/180,delta);
   base.multiplyToRef(delta,rotation);object.quaternion.copyFrom(rotation);
  }
 },dispose(){if(disposed)return;disposed=true;disposeLenses();geometries.forEach(g=>g.dispose());materials.forEach(m=>{m.map?.dispose();m.dispose()})}};
}
