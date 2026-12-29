import {loadFlightGLTF} from '../flight-gltf.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {createCockpitPicker} from '../../flight/instruments/cockpit-picking.js';
import {finishEurofox} from './eurofox-finish.js';
import {EUROFOX_2K,prepareEurofox,eurofoxFlightlineState} from '../../../aircraft/eurofox-2k/eurofox-aircraft.mjs';
export const EUROFOX={...EUROFOX_2K,
 modelRotationY:0,
 intro:'EUROFOX 2K · OM-FAN · LIVE COCKPIT',
 fdmModel:'eurofox2k',fdmFiles:['eurofox2k.xml','912uls.xml','fixed-pitch.xml'],enginePath:'aircraft/eurofox2k',
 initialSpeedKts:75,initialGammaDeg:0,initialAlphaDeg:3,elevatorNeutral:0,elevatorSign:1,initialPower:.65,
 stallKts:40,stallDirtyKts:36,approachKts:52,bestGlideKts:57,vneKts:124,
 limits:'EUROFOX 2K · EXPERIMENTAL · FLAPS-DOWN STALL 36 KT · VNE 124 KT',
 physicsReference:'Experimental Eurofox 2K dynamics, 450 kg loading and 100 hp geared engine.'};
export async function loadEurofox(scene,options={}){
 const gltf=await loadFlightGLTF(scene,options.modelUrl??EUROFOX_2K.modelUrl,{...options,anisotropy:Math.min(8,options.anisotropy??1)});
 try{return bindEurofox(gltf,options);}catch(error){gltf.dispose();throw error;}
}
export function bindEurofox(gltf,options={}){
 const finish=finishEurofox(gltf.scene,options);let visual;
 try{visual=prepareEurofox(gltf.scene,options);}catch(error){finish.dispose();throw error;}
 const dispose=visual.dispose;let disposed=false;visual.materialFinish=finish.counts;
 visual.dispose=()=>{if(disposed)return;disposed=true;dispose();finish.dispose();gltf.dispose();};
 return visual;
}
export function updateEurofox(visual,get,dt,inputs){
 const rpm=get('propulsion/engine/propeller-rpm');
 const packet=eurofoxFlightlineState(get,{propellerRPM:Number.isFinite(rpm)?rpm:0,...inputs});
 visual.setFlightData(packet.flightData);visual.update(packet.controls,dt);
}
export function bindEurofoxCockpit({visual,canvas,camera,isCockpit,onCommand}){
 const picker=createCockpitPicker(),values=new Map();let drag=null;
 const unsubscribe=visual.onInput(onCommand);
 const pick=e=>{
  if(!picker.aim(e,canvas.getBoundingClientRect(),camera))return null;
  for(const hit of picker.intersections(visual.model,1,null,()=>false)){
   const target=visual.controls.getInteractiveTarget(hit.object);
   if(target)return target;
   const mat=Array.isArray(hit.object.material)?hit.object.material[hit.materialIndex]:hit.object.material;
   if((mat?.opacity??1)>=.7)break;
  }
  return null;
 };
 const down=e=>{if(!isCockpit()||e.button!==0)return;const hit=pick(e);if(!hit)return;e.stopImmediatePropagation();e.preventDefault();canvas.setPointerCapture(e.pointerId);
  if(hit.kind==='drag')drag={...hit,y:e.clientY,value:values.get(hit.channel)??visual.state[hit.channel]??0};
  else if(hit.kind==='cycle')visual.controls.requestInput('ignition',(visual.state.ignition+1)%4);
  else if(hit.kind==='momentary'){drag=hit;visual.controls.requestInput(hit.channel,1);}
  else{const value=values.get(hit.channel)?0:1;values.set(hit.channel,value);visual.controls.requestInput(hit.channel,value);}};
 const move=e=>{if(!drag)return;e.stopImmediatePropagation();if(drag.kind==='drag'){const v=Clamp(drag.value+(drag.y-e.clientY)/180,0,1);values.set(drag.channel,v);visual.controls.requestInput(drag.channel,v);}};
 const up=e=>{if(!drag)return;e.stopImmediatePropagation();if(drag.kind==='momentary')visual.controls.requestInput(drag.channel,0);drag=null;};
 canvas.addEventListener('pointerdown',down,true);canvas.addEventListener('pointermove',move,true);canvas.addEventListener('pointerup',up,true);canvas.addEventListener('pointercancel',up,true);
 return()=>{unsubscribe();canvas.removeEventListener('pointerdown',down,true);canvas.removeEventListener('pointermove',move,true);canvas.removeEventListener('pointerup',up,true);canvas.removeEventListener('pointercancel',up,true);};
}
