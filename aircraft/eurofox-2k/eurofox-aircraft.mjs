// Ridge Wing / Flightline visual adapter. Uses the caller's installed GLTFLoader.
import {bindEurofoxControls} from './aircraft-controls.mjs';
export const EUROFOX_2K=Object.freeze({id:'eurofox2k',name:'Eurofox 2K',type:'powered',modelUrl:'/models/eurofox-2k/eurofox-2k.glb?v=237',assetRevision:237,wingspanM:9.125,modelRotationY:Math.PI,cockpitFov:78,cockpitPitchDeg:-5,preserveAuthoredMaterials:true,preserveAuthoredNormals:true,controlBinding:'eurofox2k',marker:'EUROFOX_2K',maxFlaps:20,initialGear:1,retractableGear:false,physicsReference:'Visual datum only; assign a validated FDM separately.'});
const prepared=new WeakMap();
export function prepareEurofox(model,{anisotropy=1,rotationY=Math.PI,canvasFactory,instrumentGlass,reflection=null}={}){
 if(prepared.has(model))return prepared.get(model);
 if(model.parent)throw Error('Prepare Eurofox before attaching to the aircraft parent');
 const initial={position:model.position.clone(),quaternion:model.quaternion.clone(),scale:model.scale.clone()};
 const V=model.position.constructor;const materials=new Set(),textures=new Set(),geometries=new Set(),meshes=[],glass=[];
 model.rotation.y=rotationY;model.updateMatrixWorld(true);
 model.traverse(o=>{if(!o.isMesh)return;meshes.push(o);geometries.add(o.geometry);const list=Array.isArray(o.material)?o.material:[o.material];const optical=list.some(m=>m?.transmission>.5||m?.name.includes('R237 thin optical'));o.userData.eurofoxAuthored=true;o.userData.foregroundCastsShadow=!optical;o.castShadow=false;o.receiveShadow=!optical;if(optical){o.userData.glass=true;o.renderOrder=list.some(m=>m?.userData.eurofoxInstrumentLens)?4:3;if(list.some(m=>m?.userData.eurofoxGlazing))glass.push(o);}for(const m of list){if(!m)continue;materials.add(m);for(const v of Object.values(m))if(v?.isTexture){if(v!==reflection)textures.add(v);v.anisotropy=Math.max(1,Math.min(8,anisotropy));}}
  if(instrumentGlass&&list.some(m=>m?.name.includes('R38 | instrument optical glass')))o.material=instrumentGlass;
 });
 const controls=bindEurofoxControls(model,undefined,{canvasFactory});
 const eye=controls.getNode('COCKPIT_CAMERA');if(!eye)throw Error('Eurofox cockpit camera marker missing');
 let disposed=false;
 const api={model,controls,glass,meshes,triangles:meshes.reduce((sum,m)=>sum+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0),
  getPilotEye(target=new V()){model.updateWorldMatrix(true,true);eye.getWorldPosition(target);return model.parent?model.parent.worldToLocal(target):target;},
  getCopilotEye(target=new V()){model.updateWorldMatrix(true,true);controls.getNode('COPILOT_CAMERA').getWorldPosition(target);return model.parent?model.parent.worldToLocal(target):target;},
  update({aileron=0,elevator=0,rudder=0,flaps=0,trim=0,throttle=0,choke=0,doorL=0,doorR=0,ignition=0,propellerRPM=0,groundSpeedMps=0}={},dt=0){
   controls.setAilerons(aileron);controls.setElevator(elevator);controls.setRudder(rudder);controls.setFlaps(flaps);controls.setTrim(trim);controls.setThrottle(throttle);controls.setChoke(choke);controls.setDoor('L',doorL);controls.setDoor('R',doorR);controls.setIgnition(ignition);controls.setPropellerRPM(propellerRPM);controls.setGroundSpeed(groundSpeedMps);controls.update(dt);
  },
  setFlightData:controls.setFlightData,setElectrical:controls.setElectrical,onInput:controls.onInput,
  reset(){controls.reset();},get state(){return controls.state;},
  dispose(){if(disposed)return;disposed=true;controls.dispose();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();model.removeFromParent();model.position.copy(initial.position);model.quaternion.copy(initial.quaternion);model.scale.copy(initial.scale);prepared.delete(model);}
 };
 prepared.set(model,api);return api;
}
export async function loadEurofox(loader,options={}){if(!loader?.loadAsync)throw TypeError('Provide the game’s existing GLTFLoader');const gltf=await loader.loadAsync(options.modelUrl??EUROFOX_2K.modelUrl);return prepareEurofox(gltf.scene,options);}
// Names and conversions verified against flightsim/game.js (Three.js r185).
// Missing engine-specific channels remain caller supplied; no gearbox ratio is invented.
export function eurofoxFlightlineState(get,{propellerRPM=0,onGround=get('gear/wow')>.5,doorL=0,doorR=0,choke=0,ignition=2}={}){
 const read=(name,factor=1)=>{const value=get(name);return Number.isFinite(value)?value*factor:0;};
 return{controls:{aileron:read('fcs/aileron-cmd-norm'),elevator:-read('fcs/elevator-pos-norm'),rudder:read('fcs/rudder-pos-norm'),flaps:read('fcs/flap-pos-norm'),trim:-read('fcs/pitch-trim-cmd-norm'),throttle:read('fcs/throttle-cmd-norm'),choke,doorL,doorR,ignition,propellerRPM:Number.isFinite(propellerRPM)?propellerRPM:0,groundSpeedMps:onGround?read('velocities/vg-fps',.3048):0},flightData:{iasKph:read('velocities/vc-kts',1.852),altitudeM:read('position/h-sl-ft',.3048),varioMps:read('velocities/h-dot-fps',.3048),pitchDeg:read('attitude/theta-deg'),bankDeg:read('attitude/phi-deg'),headingDeg:read('attitude/psi-deg'),engineRPM:read('propulsion/engine/engine-rpm'),qnhHpa:read('atmosphere/P-sl-psf',47.88025898/100),latitude:read('position/lat-gc-deg'),longitude:read('position/long-gc-deg'),gpsValid:Number.isFinite(get('position/lat-gc-deg'))&&Number.isFinite(get('position/long-gc-deg')),groundSpeedMps:read('velocities/vg-fps',.3048)}};
}
