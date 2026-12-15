import {createLXHardwareBindings} from '../../src/flight/instruments/lx/hardware.js';
// Explicit physical control bindings. Click presses an encoder; wheel rotates it.
// Screen actions are an independent local implementation, not MSFS instrument software.
const bindings=[];
function add(id,label,nodes,click,rotate,device){bindings.push({id,label,nodes,click,rotate,device});}
const press=(action,pulse,direction=1)=>({action,pulse,direction});
const turn=(action,animation,direction=1)=>({action,animation,direction});
add('guard','Battery switch guard',['SWITCH_MASTER_GUARD','SWITCH_MASTER_GUARD_DECAL'],press('guard'));
add('master','Battery master',['SWITCH_MASTER'],press('master'));
export const BREAKER_LABELS=['Vario','Transponder','Radio','Spare — animation only','Main battery'];
for(let i=1;i<=5;i++)add('cb'+i,'CB '+i+' · '+BREAKER_LABELS[i-1],['CB_'+i,'CB_'+i+'_DECAL','DECAL_CB_'+i],press('breaker:'+(i-1)));
for(const [id,label,node] of [['pitot','Pitot heat','SWITCH_PITOT_HEAT'],['navLights','Navigation lights','SWITCH_LIGHT_NAV_LIGHT'],['panelLight','Glare shield light','SWITCH_LIGHT_GLARESHIELD'],['demist','Canopy demist','SWITCH_AC_KNOB']])add(id,label,[node,node+'_DECAL'],press(id));
add('vent','Hand air vent',['INT_AIR_VENT'],press('vent'),turn('vent'));
add('oxygen','Oxygen valve',['INT_GFOxygen_Knob'],press('oxygen'));
add('canopy','Canopy latch',['CANOPY_HANDLE','CANOPY_HANDLE.001'],press('canopy'));
add('window','Large sliding window',['CANOPY_WINDOW_KNOB','CANOPY_WINDOW_KNOB_CLEAR'],press('window'));
add('hatch','Small canopy hatch',['CANOPY_DOOR_HANDLE','CANOPY_DOOR_HANDLE_CLEAR'],press('hatch'));
add('gear','Landing gear lever',['INT_LANDING_GEAR_HANDLE'],press('gear'));
add('spoilers','Airbrake lever',['INT_SPOILER_HANDLE'],press('spoilers'),turn('spoilerStep'));
add('trim','Elevator trim',['INT_TRIM_HANDLE'],press('trimStep'),turn('trimStep'));
add('ballast','Ballast dump valve',['INT_BALIS_RELEASE_HANDLE'],press('ballastValve'));
add('rope','Tow release',['ROPE_RELEASE_HANDLE','ROPE_RELEASE_ANIM'],press('rope','Rope_Release_Anim'));
add('brake','Wheel brake lever',['INT_CONTROL_STICK_BRAKE_HANDLE'],press('brakeToggle'),turn('brakeStep'));
add('roll','Stick lateral axis',['YOKE_LEFT_RIGHT','STICK_GRAB'],press('rollStep'),turn('rollStep'));
add('pitch','Stick longitudinal axis',['YOKE_FWD_BACK','HANDLING_Yoke_1_Hand'],press('elevatorStep'),turn('elevatorStep'));
add('pedals','Rudder pedals',['INT_RUDDER_LEFT','INT_RUDDER_RIGHT'],press('rudderStep'),turn('rudderStep'));
add('microphone','Microphone position',['MICROPHONE','Armature_MIC'],press('microphoneStep'),turn('microphoneStep'));
add('qnh','Altimeter pressure setting',['GAUGE_ALT_KNOB'],press('qnh'),turn('qnh','alt_cal'));
add('vsiRing','Analog vario MacCready ring',['GAUGE_VSI_BEZEL'],press('vsiRing'),turn('vsiRing'));
for(const [id,label,node,action] of [['radioMHz','COM whole MHz','COM_AS92_Knob_MHZ_1','radioMHz'],['radioKHz','COM channel','COM_AS92_Knob_KHZ_1','radioKHz'],['radioVolume','COM volume','COM_AS92_Knob_Volume_1','radioVolume']])add(id,label,[node],press(action),turn(action,node),'radio');
for(const [id,label,node,action] of [['radioSwap','COM active / standby','COM_AS92_Push_Swap_1','radioSwap'],['radioMemory','COM memory','COM_AS92_Push_Memory_1','radioMemory'],['radioMonitor','COM monitor','COM_AS92_Push_Monitor_1','radioMonitor']])add(id,label,[node,node+'_DECAL'],press(action,node),null,'radio');
add('xpdrMode','Transponder mode',['TRANSPONDER_Knob_Mode_1','TRANSPONDER_Knob_Mode_1_DECAL'],press('xpdrMode'),turn('xpdrMode'), 'xpdr');
add('xpdrCode','Transponder code / digit select',['TRANSPONDER_Knob_Code_1'],press('xpdrDigit'),turn('xpdrCode','TRANSPONDER_Knob_Code_1'),'xpdr');
for(const [id,label,node,action,clip] of [['xpdrEnter','Transponder enter','TRANSPONDER_Push_ENTER_1','xpdrEnter','TRANSPONDER_Push_ENTER_1'],['xpdrFunction','Transponder function','TRANSPONDER_PUSH_FUNC_1','xpdrFunction','TRANSPONDER_Push_FUNC_1'],['ident','Transponder IDENT','TRANSPONDER_Push_IDT_1','ident','TRANSPONDER_Push_IDT_1'],['vfr','Transponder VFR','TRANSPONDER_Push_VFR_1','vfr','TRANSPONDER_Push_VFR_1']])add(id,label,[node,node+'_DECAL'],press(action,clip),null,'xpdr');
export const DISCUS_LX_BINDINGS=createLXHardwareBindings({
 knobs:Array.from({length:4},(_,i)=>['LX_NAV_KNOB_'+(i+1)]),
 buttons:Array.from({length:8},(_,i)=>['LX_NAV_BUTTON_'+(i+1),'LX_NAV_BUTTON_'+(i+1)+'_DECAL']),
 screens:['LX_NAV_SCREEN','LX_NAV_GLASS'],knobDirections:[-1,1,-1,-1]
});
for(const c of DISCUS_LX_BINDINGS){
 if(c.screen)add(c.id,c.label,c.nodes,press('navPopout'),null,'nav');
 else if(c.rotate)add(c.id,c.label,c.nodes,press('encoderPush',c.nodes[0]+'_PUSH'),turn(c.rotate,c.nodes[0],c.direction),'nav');
 else add(c.id,c.label,c.nodes,press(c.click,c.nodes[0]),null,'nav');
}
add('navCard','Navigation SD card',['LX_NAV_SD_CARD'],press('navCard'),null,'nav');
add('varioVolume','Vario volume / negative tone',['LX_VARIO_KNOB_1'],press('negativeTone','LX_VARIO_KNOB_1_PUSH'),turn('varioVolume','LX_VARIO_KNOB_1'),'vario');
add('varioMC','Vario MacCready / scale',['LX_VARIO_KNOB_2'],press('varioScale','LX_VARIO_KNOB_2_PUSH'),turn('mc','LX_VARIO_KNOB_2'),'vario');
for(const [id,node,action] of [['varioUp','LX_VARIO_UP_BUTTON','varioPrev'],['varioCenter','LX_VARIO_CENTER_BUTTON','varioSelect'],['varioDown','LX_VARIO_DOWN_BUTTON','varioNext']])add(id,'Vario '+id.slice(5).toLowerCase(),[node],press(action,node),null,'vario');
add('varioScreen','Vario screen',['LX_VARIO_SCREEN'],press('varioMode'),null,'vario');
add('traffic','Traffic audio mute',['GAUGE_FLARM_FRONT','GAUGE_FLARM_HTML','GAUGE_FLARM_BASE'],press('trafficMuted'),null,'traffic');
export const CONTROLS=Object.freeze(bindings);
const byId=new Map(CONTROLS.map(c=>[c.id,c]));
const byNode=new Map(CONTROLS.flatMap(c=>c.nodes.map(name=>[name.toUpperCase(),c])));
export function controlById(id){return byId.get(id);}
export function controlForObject(object){for(let o=object;o;o=o.parent){const control=byNode.get(o.name.toUpperCase());if(control)return control;if(DECORATIVE_CONTROLS.some(name=>name.toUpperCase()===o.name.toUpperCase().replace(/_DECAL$/,'')))return null;}return null;}
export function pickControl(hits){if(!hits.length)return null;const front=hits[0].distance;for(const hit of hits){if(hit.distance>front+.002)break;const control=controlForObject(hit.object);if(control)return control;}return null;}
export function performControl(model,id,gesture='click',direction=1){const c=byId.get(id),binding=c?.[gesture==='rotate'?'rotate':'click'];if(!binding)return false;if(c.device&&!model.powered(c.device)){model.state.message=c.label+' · no electrical power';return false;}const signed=(direction<0?-1:1)*(binding.direction??1),previous=model.rotations.get(binding.animation);if(model.action(binding.action,signed)===false)return false;if(binding.pulse)model.pulse(binding.pulse);if(binding.animation&&model.rotations.get(binding.animation)===previous)model.rotate(binding.animation,signed);model.state.message=c.label+' · '+(gesture==='rotate'?'turned':'actuated');return true;}
// These meshes have no functional switch binding in the supplied behavior file.
export const DECORATIVE_CONTROLS=['INT_CONTROL_STICK_BUTTON_1','INT_CONTROL_STICK_BUTTON_2','INT_CONTROL_STICK_BUTTON_3','INT_CONTROL_STICK_BUTTON_4','INT_CONTROL_STICK_BUTTON_5','INT_CONTROL_STICK_BUTTON_6','GAUGE_COMPASS_BUTTON','LX_VARIO_SD_CARD','GOPRO'];
