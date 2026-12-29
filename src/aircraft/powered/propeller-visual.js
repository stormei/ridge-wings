import {FlightPart} from '../flight-part.js';
import {FlightGeometry,FlightStream} from '../flight-geometry.js';
import {FlightMaterial} from '../gltf-materials.js';
import {Matrix,Vector2,Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function propellerState(rpm,fadeStart=180,fadeEnd=1050,discEnd=1900){
 const speed=Math.abs(Number.isFinite(rpm)?rpm:0);
 return {blend:smooth(fadeStart,fadeEnd,speed),sweep:Math.min(Math.PI,speed*2*Math.PI/60/60),disk:smooth(Math.min(1000,discEnd*.55),discEnd,speed)};
}
// Two-blade shutter exposure, then a rotation average at flight RPM.
// The owning pivot integrates real engine RPM; no independent animation clock.
export function createPropellerVisual(parts,pivot,axis,{diameterM=1.91,bladeCount=2,bladeColor=null,angularWidth=null,fadeStart=180,fadeEnd=1050,discEnd=1900}={}){
 // The Cub's propeller_0 mesh is the spinner, not a blade: keep it solid.
 const blades=parts.filter(p=>p.userData.sourceName!=='propeller_0_p18');
 const materials=[];
 for(const part of blades){
  part.material=Array.isArray(part.material)?part.material.map(m=>m.clone()):part.material.clone();
  for(const m of Array.isArray(part.material)?part.material:[part.material])materials.push({m,opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite});
 }
 const uniforms={blend:{value:0},sweep:{value:0},disk:{value:0},bladeCount:{value:bladeCount},baseColor:{value:bladeColor??new Color3(.16,.17,.18)},tipColor:{value:bladeColor??new Color3(.62,.60,.48)},widths:{value:angularWidth??new Vector2(.14,.032)}};
 const material=new FlightMaterial({isShaderMaterial:true,transparent:true,depthWrite:false,side:Mesh.DOUBLESIDE,uniforms});
 const r=diameterM*.5;
 const geometry=new FlightGeometry({
  position:new FlightStream(Float32Array.from([-r,r,0,r,r,0,-r,-r,0,r,-r,0]),3),
  normal:new FlightStream(Float32Array.from([0,0,1,0,0,1,0,0,1,0,0,1]),3),
  uv:new FlightStream(Float32Array.from([0,1,1,1,0,0,1,0]),2)
 },new FlightStream(Uint16Array.from([0,2,1,2,3,1]),1));
 const mesh=pivot.node?new FlightPart(pivot.node.getScene(),'PROPELLER_EXPOSURE',geometry,material):blades[0].clone(false);
 mesh.name='PROPELLER_EXPOSURE';mesh.userData={};mesh.geometry=geometry;mesh.material=material;mesh.scale.set(1,1,1);
 const normal=new Vector3(axis.x,axis.y,axis.z);
 const rotation=Quaternion.Identity();
 Quaternion.FromUnitVectorsToRef(new Vector3(0,0,1),normal.normalize(),rotation);
 // PA-18 blade indexing is thirty degrees from the local horizontal.
 if(blades.some(p=>p.userData.sourceName==='propeller_1_p18'))rotation.multiplyInPlace(Quaternion.RotationYawPitchRoll(0,0,Math.PI/6));
 mesh.quaternion.set(rotation.x,rotation.y,rotation.z,rotation.w);
 const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate(),p=new Vector3();
 pivot.updateWorldMatrix(true,true);
 const inverse=Matrix.FromArray(pivot.matrixWorld.elements).invert();
 for(const blade of blades){
  const world=Matrix.FromArray(blade.matrixWorld.elements).multiply(inverse),pos=blade.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
   Vector3.TransformCoordinatesFromFloatsToRef(pos.getX(i),pos.getY(i),pos.getZ(i),world,p);
   min.minimizeInPlace(p);max.maximizeInPlace(p);
  }
 }
 if(Number.isFinite(min.x)){
  const z=Vector3.Dot(min.add(max),normal)*.5;
  mesh.position.set(normal.x*z,normal.y*z,normal.z*z);
 }
 if(pivot.node)pivot.attach(mesh);else pivot.add(mesh);
 mesh.userData.glass=true;mesh.visible=false;
 return {mesh,update(rpm){
  const state=propellerState(rpm,fadeStart,fadeEnd,discEnd);mesh.visible=state.blend>0;
  for(const key of ['blend','sweep','disk'])material.uniforms[key].value=state[key];
  for(const part of blades)part.visible=state.blend<1;
  for(const {m,opacity,transparent,depthWrite} of materials){
   const fading=state.blend>0;
   if(m.transparent!==(fading||transparent)){m.transparent=fading||transparent;m.needsUpdate=true;}
   m.opacity=opacity*(1-state.blend);m.depthWrite=fading?false:depthWrite;
  }
  mesh.userData.rpm=rpm;
 }};
}
