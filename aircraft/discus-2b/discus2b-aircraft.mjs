// Original Discus-2b visual asset. Uses the host's Three.js objects/GLTFLoader.
import {bindDiscusControls} from './aircraft-controls.mjs';
export const DISCUS_2B = Object.freeze({
 id:'discus2b',name:'Discus-2b',intro:'DISCUS-2B 15 M SAILPLANE',type:'sailplane',
 modelUrl:'/models/discus-2b/discus-2b-lod0.glb?v=41',wingspanM:15,
 modelRotationY:Math.PI,marker:'DISCUS_2B_AUTHORED',cockpitFov:55,
 preserveAuthoredMaterials:true,preserveAuthoredNormals:true,controlBinding:'discus2b',
 initialGear:1,assetRevision:41,
 // No fdmModel: select/validate a flight dynamics model separately.
});
const prepared=new WeakMap();
const unit=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
const signed=v=>Math.max(-1,Math.min(1,Number.isFinite(v)?v:0));
function required(model,name){const node=model.getObjectByName(name);if(!node)throw Error(`Discus-2b missing ${name}`);return node;}
function countTriangles(model){let count=0;model.traverse(o=>{if(o.isMesh)count+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});return count;}
export function prepareDiscus2b(model,{anisotropy=1}={}){
 if(prepared.has(model))return prepared.get(model);
 if(model.parent)throw Error('Prepare Discus before attaching it to a scaled/rotated parent');
 const V=model.position.constructor,Q=model.quaternion.constructor;
 const cg=required(model,'PHYSICS_CG'),eye=required(model,'COCKPIT_CAMERA');
 const canopy=required(model,'CANOPY_HINGE'),glass=required(model,'GLASS');
 const stick=required(model,'STICK'),wheelBrake=required(model,'WHEEL_BRAKE_LEVER');
 const originalRotation=model.quaternion.clone(),originalPosition=model.position.clone(),originalScale=model.scale.clone();
 // The asset's nose is +Z; Ridge Wing flies towards -Z. Match the existing
 // loader's rotation, then locate the aircraft physics origin at the CG.
 model.rotation.y=Math.PI;model.updateMatrixWorld(true);
 const reference=cg.getWorldPosition(new V());model.position.sub(reference);model.updateMatrixWorld(true);
 const controls=bindDiscusControls(model);
 const rest={canopy:canopy.quaternion.clone(),stick:stick.quaternion.clone(),brake:wheelBrake.quaternion.clone()};
 const x=new V(1,0,0),y=new V(0,1,0),z=new V(0,0,1);
 const canopyQ=new Q(),rollQ=new Q(),pitchQ=new Q(),brakeQ=new Q();
 const brakeAxis=wheelBrake.userData.hinge_axis_blender;
 if(!Array.isArray(brakeAxis)||brakeAxis.length!==3)throw Error('Missing brake lever hinge axis');
 const brakeVector=new V(brakeAxis[0],brakeAxis[2],-brakeAxis[1]).normalize();
 const meshes=[],materials=new Set(),textures=new Set();
 model.traverse(o=>{
  if(!o.isMesh)return;meshes.push(o);
  o.userData.discus2bAuthored=true;
  const list=Array.isArray(o.material)?o.material:[o.material];
  const canopyMesh=o===glass||list.some(m=>m?.transmission>.9);
  o.userData.foregroundCastsShadow=!canopyMesh;o.castShadow=false;o.receiveShadow=!canopyMesh;
  if(canopyMesh){o.userData.glass=true;o.renderOrder=3;}
  const decal=list.some(m=>m?.name.startsWith('Decal |'));
  if(decal){o.castShadow=false;o.userData.foregroundCastsShadow=false;o.renderOrder=2;}
  for(const material of list){
   if(!material)continue;materials.add(material);
   for(const value of Object.values(material))if(value?.isTexture){
    textures.add(value);value.anisotropy=Math.max(1,Math.min(8,anisotropy));
   }
  }
 });
 let disposed=false;
 const api={model,controls,glass:[glass],meshes,
  getPilotEye(target=new V()){
   model.updateWorldMatrix(true,true);
   const position=eye.getWorldPosition(target);
   return model.parent?model.parent.worldToLocal(position):position;
  },
  setCanopy(value){canopyQ.setFromAxisAngle(y,unit(value)*Math.PI*.36);canopy.quaternion.copy(rest.canopy).multiply(canopyQ);},
  setStick(aileron,elevator){
   rollQ.setFromAxisAngle(z,-signed(aileron)*Math.PI/6);pitchQ.setFromAxisAngle(x,-signed(elevator)*Math.PI/6);
   stick.quaternion.copy(rest.stick).multiply(rollQ).multiply(pitchQ);
  },
  setWheelBrake(value){brakeQ.setFromAxisAngle(brakeVector,unit(value)*(wheelBrake.userData.visual_travel_degrees??12)*Math.PI/180);wheelBrake.quaternion.copy(rest.brake).multiply(brakeQ);},
  // Signed inputs are the model helper's conventions: right roll, elevator
  // trailing-edge up, rudder trailing-edge right. Map FDM signs explicitly.
  update({aileron=0,elevator=0,rudder=0,airbrake=0,canopyOpen=0,wheelBrake=0}={}){
   controls.setAilerons(signed(aileron));controls.setElevator(signed(elevator));controls.setRudder(signed(rudder));controls.setAirbrakes(unit(airbrake));
   api.setStick(aileron,elevator);api.setCanopy(canopyOpen);api.setWheelBrake(wheelBrake);
   model.updateMatrixWorld(true);
  },
  reset(){api.update();},
  triangles:countTriangles(model),
  dispose(){
   if(disposed)return;disposed=true;api.reset();
   const geometries=new Set(meshes.map(o=>o.geometry));for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
   model.removeFromParent();prepared.delete(model);
   model.quaternion.copy(originalRotation);model.position.copy(originalPosition);model.scale.copy(originalScale);
  }
 };
 if(api.triangles>=50000)throw Error(`Discus close model exceeds budget: ${api.triangles}`);
 prepared.set(model,api);return api;
}
export async function loadDiscus2b(loader,options={}){
 if(!loader?.loadAsync)throw TypeError('Provide Ridge Wing’s existing GLTFLoader');
 const gltf=await loader.loadAsync(options.modelUrl??DISCUS_2B.modelUrl);
 return prepareDiscus2b(gltf.scene,options);
}
