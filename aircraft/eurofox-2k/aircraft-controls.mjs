// Eurofox R236 public API. The R211 mechanisms remain compatible with older GLBs.
import {bindEurofoxMechanisms} from './aircraft-mechanisms.mjs';
import {bindEurofoxAvionics} from './aircraft-avionics.mjs';
export function bindEurofoxControls(model,suppliedManifest,options={}){
 const mechanical=bindEurofoxMechanisms(model,suppliedManifest);
 const avionics=bindEurofoxAvionics(model,mechanical.manifest,mechanical.getNode,options);
 if(!avionics)return mechanical;
 const api={...mechanical,
  setFlightData:avionics.setFlightData,setThrottle:avionics.setThrottle,setChoke:avionics.setChoke,
  setIgnition:avionics.setIgnition,setStarter:avionics.setStarter,setElectrical:avionics.setElectrical,
  setRadioFrequencies:avionics.setRadioFrequencies,swapRadio:avionics.swapRadio,
  setTransponder:avionics.setTransponder,setNavigationTexture:avionics.setNavigationTexture,
  onInput:avionics.onInput,
  requestInput(channel,value){
   if(channel==='starter')value=Boolean(value);
   else {if(!Number.isFinite(value))return false;const signed=['aileron','elevator','rudder','trim'].includes(channel)||channel.startsWith('knob');value=channel==='ignition'?Math.max(0,Math.min(3,Math.round(value))):Math.max(signed?-1:0,Math.min(1,value));}
   const routes={aileron:'setAilerons',elevator:'setElevator',rudder:'setRudder',flap:'setFlaps',trim:'setTrim',throttle:'setThrottle',choke:'setChoke',ignition:'setIgnition',starter:'setStarter'};
   if(channel in routes)api[routes[channel]](value);
   else if(/^door[LR]$/.test(channel))api.setDoor(channel.slice(-1),value);
   else if(/^handle[LR]$/.test(channel))api.setDoorHandle(channel.slice(-1),value);
   else if(/^switch[1-7]$/.test(channel))api.setSwitch(Number(channel.slice(6)),value);
   else if(/^knob[1-6]$/.test(channel))api.setPanelKnob(Number(channel.slice(4)),value);
   else if(/^nav[1-5]$/.test(channel))api.setNavigationKey(Number(channel.slice(3)),value);
   else if(/^breaker[1-8]$/.test(channel))api.setBreaker(Number(channel.slice(7)),value);
   else throw RangeError('Unknown input channel: '+channel);
   if(channel==='ignition')api.setElectrical({masterOn:value>0,avionicsOn:value>1});
   if(channel==='switch4')api.setElectrical({radioOn:Boolean(value)});
   if(channel==='switch5')api.setElectrical({transponderOn:Boolean(value)});
   if(channel==='switch6')api.setElectrical({gpsOn:Boolean(value)});
   avionics.emitInput(channel,value);
  },
  getInteractiveTarget(object){
   for(let n=object;n;n=n.parent){const name=n.userData?.simulator_node_name??n.name;
    if(/^PANEL_KNOB_[1-6]$/.test(name))return{name,channel:name.endsWith('_1')?'throttle':name.endsWith('_6')?'choke':'knob'+name.at(-1),kind:'drag'};
    if(/^DOOR_HANDLE_[LR]$/.test(name))return{name,channel:'door'+name.at(-1),kind:'toggle'};
    if(/^SWITCH_[1-7]$/.test(name))return{name,channel:'switch'+name.at(-1),kind:'toggle'};
    if(/^NAV_KEY_[1-5]$/.test(name))return{name,channel:'nav'+name.at(-1),kind:'momentary'};
    if(/^BREAKER_[1-8]$/.test(name))return{name,channel:'breaker'+name.at(-1),kind:'toggle'};
    if(name==='IGNITION_KEY')return{name,channel:'ignition',kind:'cycle'};
   }
   return null;
  },
  setPropellerRPM(value){mechanical.setPropellerRPM(value);avionics.setPropellerRPM(mechanical.state.propellerRPM);},
  update(dt){mechanical.update(dt);avionics.update(dt);},
  reset(){mechanical.reset();avionics.reset();},dispose(){avionics.dispose();},
  get state(){return{...mechanical.state,...avionics.state};},
  get avionics(){return avionics;}
 };
 return api;
}
