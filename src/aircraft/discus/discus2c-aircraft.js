import {bindCockpitInteraction} from '../../flight/instruments/cockpit-interaction.js';
import {createLXNavigationAdapter} from '../../flight/instruments/lx/navigation.js';
import {syncNavigationFlight} from '../../flight/instruments/lx/navigation.js';
import {discusPanelEmission} from '../../../aircraft/discus2c-rebuild/cockpit-optics.js';
import * as T from 'three';
import {CockpitState} from '../../../aircraft/discus2c-rebuild/cockpit-state.js';
import {CockpitDisplays} from '../../../aircraft/discus2c-rebuild/cockpit-displays.js';
import {CONTROLS,performControl,controlForObject} from '../../../aircraft/discus2c-rebuild/cockpit-controls.js';
import {prepareImportedDiscusMaterials} from '../../../aircraft/discus2c-rebuild/cockpit-materials.js';
export const DISCUS2C=Object.freeze({id:'discus2c',name:'Discus 2c',type:'sailplane',wingspanM:17.8108,cockpitFov:76,cockpitPitchDeg:-17,initialGear:1,retractableGear:true,preserveAuthoredMaterials:true,preserveAuthoredNormals:true,intro:'DISCUS 2C · LOCAL IMPORT · LS8 PREVIEW PHYSICS',limits:'LOCAL IMPORT · LIVE COCKPIT · LS8 PREVIEW PHYSICS'});
export const DISCUS2C_ASSET_ROOT='/reference-only/discus-msfs/full-import/';
// Package reference datum is 0; its empty CG is 2.13 ft aft of that datum.
export const DISCUS2C_CG_OFFSET=.649224;
export function syncDiscus2cFlight(state,frame){
 const s=state.state,finite=(key,fallback=0)=>Number.isFinite(frame[key])?frame[key]:fallback;
 syncNavigationFlight(s,frame);s.roll=finite('aileron');s.elevator=-finite('elevator');s.rudder=finite('rudder');
 s.spoilers=finite('airbrake');s.gear=finite('gear',1);s.brake=finite('wheelBrake');s.trim=finite('trim');s.canopy=finite('canopy');s.mc=finite('macCready',s.mc);
 s.gearCommand=finite('gearCommand',s.gear);s.airbrakeCommand=finite('airbrakeCommand',s.spoilers);s.trafficTargets=(frame.traffic??[]).map(p=>({east:p.x-finite('x'),north:finite('z')-p.z,relativeAltitude:p.y-finite('y')}));if(Number.isFinite(frame.temperatureC))s.temperature=frame.temperatureC;s.running=false;s.scenario='manual';
 if(Number.isFinite(frame.ballastFraction))s.ballast=frame.ballastFraction;
 if(typeof frame.ballastOpen==='boolean')s.ballastValve=frame.ballastOpen;
}
export function commandDiscus2c(state,id,gesture='click',direction=1,onControl=()=>{}){
 if(id==='gear')state.state.gear=state.state.gearCommand??state.state.gear;
 if(id==='spoilers')state.state.spoilers=state.state.airbrakeCommand??state.state.spoilers;
 const before={...state.state};if(!performControl(state,id,gesture,direction))return false;
 if(id==='gear')state.state.gearCommand=state.state.gear;
 if(id==='spoilers')state.state.airbrakeCommand=state.state.spoilers;
 onControl({id,gesture,direction,before,state:state.state});return true;
}
const neutral=name=>/wingflex|aileron|rudder_percent|elevator_percent|stickforeaft|sticklr|pedal|trim_anim|yawstring/i.test(name)?.5:0;
export async function loadDiscus2c(loader,{anisotropy=4,onControl=()=>{},assetRoot=DISCUS2C_ASSET_ROOT,onNavigationScreen=()=>{}}={}){
 const model=new T.Group();model.name='DISCUS_2C_IMPORTED';const body=new T.Group();body.position.z=DISCUS2C_CG_OFFSET;model.add(body);
 const state=new CockpitState(),displays=new CockpitDisplays(state),levels=[],entries=[],panelLamps=[],glass=[],lit=new Map(),tips=[],ownedMaterials=new Set(),originalTextures=new Set();
 for(const label of ['exterior','interior']){
  const gltf=await loader.loadAsync(assetRoot+label+'-web.gltf');
  gltf.scene.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material]){ownedMaterials.add(m);for(const value of Object.values(m))if(value?.isTexture)originalTextures.add(value);}});
  const materials=await prepareImportedDiscusMaterials(gltf,{displays,anisotropy});if(materials.panelLamp)panelLamps.push(materials.panelLamp);glass.push(...materials.glassObjects);tips.push(...materials.tipLights);for(const [m,v] of materials.litMaterials)lit.set(m,v);
  body.add(gltf.scene);const mixer=new T.AnimationMixer(gltf.scene);levels.push({gltf,mixer});
  for(const clip of gltf.animations){const action=mixer.clipAction(clip);action.play();action.paused=true;action.time=neutral(clip.name)*clip.duration;entries.push({clip,action});}mixer.update(0);
 }
 model.traverse(o=>{if(o.isMesh){o.layers.set(1);o.userData.discus2cImported=true;o.castShadow=false;o.userData.foregroundCastsShadow=o.visible&&!o.material.transparent&&!o.material.transmission&&!o.userData.screenName;ownedMaterials.add(o.material);}});
 let disposed=false;
 const api={model,state,displays,glass,entries,controls:CONTROLS,
  getPilotEye(target=new T.Vector3()){return target.set(0,.30,.10+DISCUS2C_CG_OFFSET);},
  reset(){state.reset();api.update(0,{});},
  control(id,gesture='click',direction=1){if(id==='navScreen'){onNavigationScreen();return true;}return commandDiscus2c(state,id,gesture,direction,onControl);},
  update(dt,frame){if(disposed)return;syncDiscus2cFlight(state,frame);state.tick(Math.max(0,Math.min(.1,dt)));const fractions=state.animations();fractions.INT_LANDING_GEAR_HANDLE=state.state.gearCommand;fractions.Spoiler_Handle=state.state.airbrakeCommand;for(const entry of entries)if(fractions[entry.clip.name]!==undefined)entry.action.time=fractions[entry.clip.name]*entry.clip.duration;for(const {mixer} of levels)mixer.update(0);
   for(const [material,settings] of lit)material.emissiveIntensity=discusPanelEmission(settings,state.state,state.busPowered());
   for(const lamp of panelLamps)lamp.update(dt,state.state,state.busPowered());
   for(const tip of tips)tip.visible=state.busPowered()&&state.state.navLights;
   displays.draw(performance.now());model.updateMatrixWorld(true);
  },
  dispose(){if(disposed)return;disposed=true;for(const lamp of panelLamps)lamp.dispose();for(const {mixer,gltf} of levels){mixer.stopAllAction();mixer.uncacheRoot(gltf.scene);}const geometry=new Set();model.traverse(o=>{if(o.geometry)geometry.add(o.geometry);});for(const g of geometry)g.dispose();for(const m of ownedMaterials){for(const v of Object.values(m))if(v?.isTexture)originalTextures.add(v);m.dispose();}for(const texture of originalTextures)texture.dispose();displays.dispose();model.removeFromParent();}
 };
 api.navigation=createLXNavigationAdapter({getState:()=>state.state,isPowered:()=>state.powered('nav'),dispatch(action,direction){const before={...state.state};if(!state.powered('nav')||state.action(action,direction)!==true)return false;onControl({id:'navCommand',before,state:state.state});return true;}});
 api.update(0,{});return api;
}
// Capture only a real cockpit control. All other pointer gestures remain camera gestures.
export function bindDiscus2cInteraction(canvas,visual,{camera,active=()=>true,onFeedback=()=>{},onNavigationScreen}={}){
 return bindCockpitInteraction(canvas,{model:visual.model,camera,active,resolve:object=>{const c=controlForObject(object);return c?.id==='navScreen'?{...c,screen:true}:c;},
  ignore:object=>object.name!=='LX_NAV_GLASS'&&[].concat(object.material??[]).some(m=>/WINDSHIELD|GLASS_INT/i.test(m.name)),
  execute(control,gesture,direction){if(control.id==='navScreen'&&onNavigationScreen){onNavigationScreen();return;}visual.control(control.id,gesture,direction);onFeedback(visual.state.state.message);}
 });
}
export function createDiscus2cGamePanel(visual,{onCenter=()=>{}}={}){
 const panel=document.createElement('section');panel.className='discus2c-game-controls';panel.hidden=true;panel.innerHTML=`<details><summary>Discus 2c cockpit controls</summary><label>Control <select aria-label="Discus 2c control">${CONTROLS.map(c=>`<option value="${c.id}">${c.label}</option>`).join('')}</select></label><div><button data-gesture="click">Push / click</button><button data-gesture="minus">Turn −</button><button data-gesture="plus">Turn +</button><button data-center>Center flight controls</button></div><label>Screen detail <select aria-label="Discus 2c screen"><option value="">Closed</option><option value="nav">Navigation</option><option value="vario">Vario</option><option value="radio">Radio</option><option value="xpdr">Transponder</option><option value="traffic">Traffic</option></select></label><canvas hidden></canvas><p role="status"></p><small>Click switches; scroll knobs. Shift reverses direction.</small></details>`;
 const select=panel.querySelector('select'),screen=panel.querySelector('[aria-label="Discus 2c screen"]'),status=panel.querySelector('p'),canvas=panel.querySelector('canvas');
 select.onchange=()=>{const c=CONTROLS.find(c=>c.id===select.value);panel.querySelector('[data-gesture="click"]').disabled=!c.click;for(const b of panel.querySelectorAll('[data-gesture="minus"],[data-gesture="plus"]'))b.disabled=!c.rotate;};select.onchange();
 panel.onclick=e=>{const gesture=e.target.dataset.gesture;if(gesture){visual.control(select.value,gesture==='click'?'click':'rotate',gesture==='minus'?-1:1);status.textContent=visual.state.state.message;e.target.blur();}if(e.target.hasAttribute('data-center'))onCenter();};
 for(const type of ['pointerdown','pointerup','pointermove','wheel','keydown','keyup'])panel.addEventListener(type,e=>e.stopPropagation());document.body.append(panel);
 return {feedback(message){status.textContent=message;},update(visible){panel.hidden=!visible;if(!panel.hidden&&screen.value){canvas.hidden=false;visual.displays.popout(canvas,screen.value);}else canvas.hidden=true;},dispose(){panel.remove();}};
}
