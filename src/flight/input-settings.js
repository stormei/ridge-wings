export const INPUT_STORAGE='flightline-input-v1';
export function readControllers(nav=globalThis.navigator){
 if(typeof nav?.getGamepads!=='function')return {pads:[],error:'This browser does not expose the Gamepad API. Try Chrome or Edge.'};
 try{return {pads:Array.from(nav.getGamepads()||[]).filter(p=>p&&p.connected!==false),error:''};}
 catch{return {pads:[],error:'Controller access is blocked by the browser. Open the game directly in Chrome or Edge, focus it and press a joystick button.'};}
}
export function selectController(pads,config){
 if(config.mode==='keyboard')return null;
 const preferred=pads.find(p=>p.id===config.device);
 // Recover a stale saved ID in automatic mode only. Explicit device choices
 // must not silently switch to pedals or a different attached controller.
 return preferred||(!config.device||config.mode==='auto'?pads[0]:null)||null;
}
export const INPUT_ACTIONS={start:'Start flight',restart:'Restart flight',assistant:'Cycle assistance',view:'Cycle camera view (includes Arcus wingtip)',pause:'Pause / weather',gear:'Landing gear (retractable aircraft)',recenter:'Centre cockpit view',wheelBrake:'Wheel brakes (hold)',flapsDown:'Extend flaps (PA-18)',flapsUp:'Retract flaps (PA-18)',trimUp:'Nose-up trim (hold)',trimDown:'Nose-down trim (hold)',trimReset:'Reset pitch trim'};
export const defaultButtons={start:0,restart:1,assistant:2,view:3,pause:9,gear:-1,recenter:-1,wheelBrake:-1,flapsDown:-1,flapsUp:-1,trimUp:-1,trimDown:-1,trimReset:-1};
export function heldAircraftControls(pad,bindings=defaultButtons){const value=key=>{const b=pad?.buttons?.[bindings[key]];return b?Math.max(0,Math.min(1,b.value||(b.pressed?1:0))):0;};return {wheelBrake:value('wheelBrake'),trimDirection:value('trimUp')-value('trimDown')};}
export function cleanInputSettings(value={}){
 const profiles={};for(const [id,p] of Object.entries(value.profiles||{})){if(!p||typeof p!=='object')continue;const buttons={},axes={};for(const key of Object.keys(INPUT_ACTIONS))buttons[key]=Number.isInteger(p.buttons?.[key])&&p.buttons[key]>=-1&&p.buttons[key]<128?p.buttons[key]:defaultButtons[key];for(const key of ['aileron','elevator','rudder','power']){const a=p.axes?.[key];if(a&&Number.isInteger(a.index)&&a.index>=-1&&a.index<64)axes[key]={index:a.index,invert:!!a.invert};}profiles[id]={buttons,axes,deadzone:Math.max(0,Math.min(.4,Number.isFinite(p.deadzone)?p.deadzone:.08))};}
 // Keep feedback independent of axis calibration. Adjusting the motors alone
 // must not switch a default Xbox stick to a custom response curve.
 const rumble=Object.fromEntries(Object.entries(value.rumble||{}).filter(([,v])=>Number.isFinite(v))
  .map(([id,v])=>[id,Math.max(0,Math.min(1,v))]));
 const rumbleEnabled=Object.fromEntries(Object.entries(value.rumbleEnabled||{}).filter(([,v])=>typeof v==='boolean'));
 return {rumble,rumbleEnabled,mode:value.mode==='keyboard'?'keyboard':value.mode==='joystick'?'joystick':'auto',device:typeof value.device==='string'?value.device:'',profiles};
}
export function loadInputSettings(){try{return cleanInputSettings(JSON.parse(localStorage.getItem(INPUT_STORAGE)||'{}'));}catch{return cleanInputSettings();}}
export function axisInput(pad,binding,deadzone=.08,exponent=1.35){if(!binding||binding.index<0||binding.index>=pad.axes.length)return 0;let v=pad.axes[binding.index]||0;if(binding.invert)v=-v;const a=Math.abs(v);return a<=deadzone?0:Math.sign(v)*((a-deadzone)/(1-deadzone))**exponent;}
