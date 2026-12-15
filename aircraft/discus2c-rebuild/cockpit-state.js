import {NAVIGATION_DEFAULTS} from '../../src/flight/instruments/lx/navigation.js';
import {navigationAction} from '../../src/flight/instruments/lx/navigation-actions.js';
// Independent cockpit bench model. Synthetic data and simplified motion, not a flight trainer.
export const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||0));
export const wrap=(v,n=360)=>((v%n)+n)%n;
export const DEFAULTS={...NAVIGATION_DEFAULTS,master:true,guard:true,running:false,scenario:'manual',speed:105,altitude:1250,verticalSpeed:0,heading:45,bank:0,pitch:0,temperature:15,qnh:1013.25,roll:0,elevator:0,rudder:0,trim:0,spoilers:0,gear:1,brake:0,canopy:0,window:0,ballast:1,pitot:false,navLights:false,panelLight:false,oxygen:false,oxygenFlow:0,vent:0,microphone:.5,radioActive:123.5,radioStandby:122.5,radioVolume:.6,radioMonitor:false,radioMemory:0,xpdrCode:'7000',xpdrMode:'ALT',xpdrDigit:0,identUntil:0,varioMode:'TE',elapsed:0,north:0,east:0,traffic:true,trafficMuted:false,audio:false,registration:'SH001',message:'Bench ready · synthetic data',hatch:0,demist:false,ballastValve:false,oxygenQuantity:1,varioVolume:.6,negativeTone:true,varioLinear:true,varioPage:0,varioSetting:0,varioEditing:false,vsiRing:0,xpdrFunction:0,xpdrConfirmed:true};
const ranges={hatch:[0,1],oxygenQuantity:[0,1],varioVolume:[0,1],brightness:[0,1],vsiRing:[0,1],speed:[0,300],altitude:[0,9000],verticalSpeed:[-5,5],bank:[-60,60],pitch:[-30,30],temperature:[-20,45],qnh:[956,1068],roll:[-1,1],elevator:[-1,1],rudder:[-1,1],trim:[-1,1],spoilers:[0,1],gear:[0,1],brake:[0,1],canopy:[0,1],window:[0,1],ballast:[0,1],oxygenFlow:[0,1],vent:[0,1],microphone:[0,1],radioVolume:[0,1],mc:[0,5],zoom:[.25,16]};
export class CockpitState {
 constructor(){this.reset();}
 reset(){this.state={...DEFAULTS,breakers:[true,true,true,true,true]};this.pulses=new Map();this.rotations=new Map();return this.state;}
 busPowered(){return this.state.master&&this.state.breakers[4];}
 powered(device){const index={vario:0,xpdr:1,radio:2}[device];return this.busPowered()&&(index===undefined||this.state.breakers[index]);}
 readings(){const s=this.state;return {indicatedAltitude:Math.max(0,s.altitude+(s.qnh-1013.25)*8.3),netto:s.verticalSpeed+.7,oxygenBar:s.oxygenQuantity*200,busVoltage:this.busPowered()?12.6:0};}
 rotate(name,direction){this.rotations.set(name,wrap((this.rotations.get(name)??0)+direction/35,1));}
 set(key,value){const s=this.state;if(key==='heading'){if(!Number.isFinite(Number(value)))return false;s.heading=wrap(Number(value));}else if(ranges[key])s[key]=clamp(value,...ranges[key]);else if(key==='scenario'&&['manual','cruise','thermal','approach'].includes(value))s.scenario=value;else if(typeof DEFAULTS[key]==='boolean')s[key]=Boolean(value);else return false;if(key==='window'&&s.window>0)s.hatch=0;if(key==='hatch'&&s.window>0){s.hatch=0;return false;}return true;}
 pulse(name,duration=.2){this.pulses.set(name,this.state.elapsed+duration);}
 action(name,direction=1){const s=this.state;direction=direction<0?-1:1;
  const device=/^radio/.test(name)?'radio':/^xpdr|^ident$|^vfr$/.test(name)?'xpdr':/^vario|^negativeTone$|^mc$/.test(name)?'vario':/^nav|^zoom$|^mapStyle$|^waypoint$/.test(name)?'nav':name==='trafficMuted'?'traffic':null;
  if(device&&!this.powered(device))return false;
  const navResult=navigationAction(s,name,direction);if(navResult!==undefined)return navResult;
  if(name==='guard')s.guard=!s.guard;
  else if(name==='master'){if(!s.guard){s.message='Open the master guard first';return false;}s.master=!s.master;s.message=s.master?'Electrical bus on':'Electrical bus off';}
  else if(name.startsWith('breaker:')){const i=Number(name.split(':')[1]);if(!Number.isInteger(i)||i<0||i>=5)return false;s.breakers[i]=!s.breakers[i];}
  else if(name==='run')s.running=!s.running;
  else if(name==='canopy')s.canopy=s.canopy>.5?0:1;
  else if(name==='window'){s.window=s.window>.5?0:1;if(s.window)s.hatch=0;}
  else if(name==='hatch'){if(s.window>0){s.message='Close the large sliding window first';return false;}s.hatch=s.hatch>.5?0:1;}
  else if(name==='spoilers')s.spoilers=s.spoilers>.5?0:1;
  else if(name==='gear')s.gear=s.gear>.5?0:1;
  else if(name==='ballastValve')s.ballastValve=!s.ballastValve;
  else if(name==='brakeToggle')s.brake=s.brake>.5?0:1;
  else if(name==='vent')this.set('vent',s.vent+direction*.1);
  else if(name==='spoilerStep')this.set('spoilers',s.spoilers+direction*.1);
  else if(/^(trim|brake|roll|elevator|rudder|microphone)Step$/.test(name)){const key=name.slice(0,-4);this.set(key,s[key]+direction*.1);}
  else if(name==='radioVolume')this.set('radioVolume',s.radioVolume+direction*.05);
  else if(name==='radioSwap'){[s.radioActive,s.radioStandby]=[s.radioStandby,s.radioActive];this.pulse('COM_AS92_Push_Swap_1');}
  else if(name==='radioMHz'){const fine=Math.round(s.radioStandby*40)%40;const mhz=118+wrap(Math.floor(s.radioStandby)-118+direction,19);s.radioStandby=mhz+fine/40;this.rotate('COM_AS92_Knob_MHZ_1',direction);}
  else if(name==='radioKHz'){s.radioStandby=118+wrap(Math.round((s.radioStandby-118)*40)+direction,760)/40;this.rotate('COM_AS92_Knob_KHZ_1',direction);}
  else if(name==='radioMemory'){const presets=[122.5,123.5,130.125,123.45];s.radioMemory=wrap(s.radioMemory+direction,presets.length);s.radioStandby=presets[s.radioMemory];this.pulse('COM_AS92_Push_Memory_1');}
  else if(name==='radioMonitor'){s.radioMonitor=!s.radioMonitor;this.pulse('COM_AS92_Push_Monitor_1');}
  else if(name==='xpdrMode'){const modes=['OFF','STBY','ON','ALT'];s.xpdrMode=modes[wrap(modes.indexOf(s.xpdrMode)+direction,4)];}
  else if(name==='xpdrDigit')s.xpdrDigit=wrap(s.xpdrDigit+direction,4);
  else if(name==='xpdrFunction'){s.xpdrFunction=wrap(s.xpdrFunction+direction,3);this.pulse('TRANSPONDER_Push_FUNC_1');}
  else if(name==='xpdrEnter'){s.xpdrConfirmed=true;this.pulse('TRANSPONDER_Push_ENTER_1');}
  else if(name==='xpdrCode'){const digits=s.xpdrCode.split('');digits[s.xpdrDigit]=String(wrap(Number(digits[s.xpdrDigit])+direction,8));s.xpdrCode=digits.join('');s.xpdrConfirmed=false;}
  else if(name==='ident'){if(!['ON','ALT'].includes(s.xpdrMode))return false;s.identUntil=s.elapsed+18;this.pulse('TRANSPONDER_Push_IDT_1');}
  else if(name==='vfr'){s.xpdrCode='7000';s.xpdrConfirmed=true;this.pulse('TRANSPONDER_Push_VFR_1');}
  else if(name==='varioVolume')this.set('varioVolume',s.varioVolume+direction*.05);
  else if(name==='negativeTone')s.negativeTone=!s.negativeTone;
  else if(name==='varioScale')s.varioLinear=!s.varioLinear;
  else if(name==='varioPrev'||name==='varioNext'){const d=name==='varioPrev'?-1:1;if(s.varioPage===3){if(s.varioEditing){if(s.varioSetting===0)this.set('varioVolume',s.varioVolume+d*.05);else if(s.varioSetting===1)s.negativeTone=!s.negativeTone;else s.varioLinear=!s.varioLinear;}else s.varioSetting=wrap(s.varioSetting+d,4);if(s.varioSetting===3){s.varioPage=0;s.varioSetting=0;}}else s.varioPage=wrap(s.varioPage+d,4);}
  else if(name==='varioSelect'){if(s.varioPage===3)s.varioEditing=!s.varioEditing;else if(s.varioPage===0)s.varioMode=s.varioMode==='TE'?'NETTO':'TE';else s.varioPage=0;}
  else if(name==='varioMode')s.varioMode=s.varioMode==='TE'?'NETTO':'TE';
  else if(name==='qnh'){this.set('qnh',s.qnh+direction);this.rotate('alt_cal',direction);}
  else if(name==='vsiRing')this.set('vsiRing',s.vsiRing+direction*.1);
  else if(name==='encoderPush')s.message='Encoder push animation — no screen action in source';
  else if(name==='rope'){this.pulse('Rope_Release_Anim');s.message='Tow release actuated · local test';}
  else if(['pitot','navLights','panelLight','oxygen','demist','trafficMuted','audio'].includes(name))s[name]=!s[name];
  else return false;
  if(!this.busPowered())s.identUntil=0;
  return true;
 }
 tick(dt){const s=this.state;dt=clamp(dt,0,.25);s.elapsed+=dt;
  if(!s.running)return;
  if(s.ballastValve)s.ballast=clamp(s.ballast-dt*.002,0,1);
  if(s.oxygen)s.oxygenQuantity=clamp(s.oxygenQuantity-dt*.0001,0,1);
  if(s.scenario!=='manual'){
   const t=s.elapsed;let targetSpeed=110,targetVsi=-.7,targetBank=s.roll*35,targetPitch=s.elevator*12;
   if(s.scenario==='thermal'){targetSpeed=85;targetVsi=2+.6*Math.sin(t*.6);targetBank=25+s.roll*15;}
   if(s.scenario==='approach'){targetSpeed=95;targetVsi=-1.5-s.spoilers*3;}
   targetSpeed-=s.elevator*12+s.spoilers*15+s.brake*4;targetVsi+=s.elevator*2;
   const k=1-Math.exp(-dt/1.5);s.speed+=(targetSpeed-s.speed)*k;s.verticalSpeed+=(targetVsi-s.verticalSpeed)*k;s.bank+=(targetBank-s.bank)*k;s.pitch+=(targetPitch-s.pitch)*k;
   s.heading=wrap(s.heading+(9.81*Math.tan(s.bank*Math.PI/180)/Math.max(12,s.speed/3.6)*180/Math.PI+s.rudder*2)*dt);
  }
  s.altitude=clamp(s.altitude+s.verticalSpeed*dt,0,9000);const distance=s.speed/3.6*dt;s.north+=Math.cos(s.heading*Math.PI/180)*distance;s.east+=Math.sin(s.heading*Math.PI/180)*distance;
 }
 animations(){const s=this.state,indicated=this.readings().indicatedAltitude,f={right_wingflex:.5+s.bank/600,left_wingflex:.5-s.bank/600,right_aileron_percent_key:(1+s.roll)/2,left_aileron_percent_key:(1+s.roll)/2,Rudder_Percent_Key:(1+s.rudder)/2,Elevator_Percent_Key:(1+s.elevator)/2,Trim_Anim:(1+s.trim)/2,Trim_Handle:(1+s.trim)/2,Canopy_Anim:s.canopy,Sliding_Window:s.window,Sliding_Lock:s.hatch,Left_Spoiler_Key:s.spoilers,Right_Spoiler_Key:s.spoilers,Spoiler_Handle:s.spoilers,Gear_Front:s.gear,Gear_Back:s.gear,INT_LANDING_GEAR_HANDLE:s.gear,Brake_Handle:s.brake,Handling_RudderPedals_Brake_L:s.brake,Handling_RudderPedals_Brake_R:s.brake,Rudder_Pedal_Percent:(1+s.rudder)/2,HANDLING_YOKE_Lever_StickForeAft:(1+s.elevator)/2,HANDLING_YOKE_Lever_StickLR:(1+s.roll)/2,Switch_Master:Number(s.master),Switch_Master_Guard:Number(s.guard),Pitot_Switch:Number(s.pitot),GS_Light_Switch:Number(s.panelLight),Nav_Light_Switch:Number(s.navLights),Ballast_Handle:Number(s.ballastValve),AC_Knob:Number(s.demist),Air_Vent_Steps:s.vent,MICROPHONE_ANIM:s.microphone,INT_GFOxygen_Knob:Number(s.oxygen),Oxygen_Anim:s.oxygenQuantity,needle_asi:s.speed/300,needle_vsi:.5+this.readings().netto/10,alt_100_metric:wrap(indicated,1000)/1000,alt_1000_metric:wrap(indicated,10000)/10000,alt_100_imperial:wrap(indicated*3.28084,1000)/1000,alt_1000_imperial:wrap(indicated*3.28084,10000)/10000,gauge_alt_kohls_metric:(s.qnh-956)/112,gauge_alt_kohls:(s.qnh*.029529983-28.2)*100/332,cylinder_wiskey_compass:1-s.heading/360,gauge_bank_marker:(s.bank+180)/360,gauge_ball_pitch:(s.pitch+180)/360,Thermal_Gauge_Metric:(s.temperature*1.8+73)/160,Thermal_Gauge:(s.temperature*1.8+73)/160,YAWSTRING_ANGLE:.5+s.rudder*.15,YAWSTRING_CURVE:.5+s.rudder*.08,YAWSTRING_TIP:.5+s.rudder*.08,COM_AS92_Knob_Volume_1:s.radioVolume,TRANSPONDER_Knob_Mode_1:['OFF','STBY','ON','ALT'].indexOf(s.xpdrMode)/3};
  f.VSI_Bezel_Anim=s.vsiRing;f.LX_NAV_SD_CARD=Number(!s.navCard);
  for(const [name,value] of this.rotations)f[name]=value;
  // Absolute knobs use state rather than a transient push pulse.
  f.COM_AS92_Knob_Volume_1=s.radioVolume;f.TRANSPONDER_Knob_Mode_1=['OFF','STBY','ON','ALT'].indexOf(s.xpdrMode)/3;
  for(let i=0;i<5;i++)f['CB_'+(i+1)]=Number(!s.breakers[i]);
  for(const [name,end] of this.pulses){f[name]=s.elapsed<end?.5:0;if(s.elapsed>=end)this.pulses.delete(name);}
  return Object.fromEntries(Object.entries(f).map(([key,value])=>[key,clamp(value,0,1)]));
 }
}
