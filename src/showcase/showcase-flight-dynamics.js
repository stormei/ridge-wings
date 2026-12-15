import {solveArcusTrim} from '../aircraft/arcus/arcus-s-trim.js';
import {ElectricDrive} from '../../aircraft/as33-me/drive.js';
import {electricShowcaseCue} from './showcase-as33.js';
import {applyLs8LaunchTrim,solveLs8LaunchTrim} from '../aircraft/ls8/ls8-launch-trim.js';

export const SHOWCASE_LS8_FILES=['ls8.xml','Systems/ls8-ground_reactions.xml','Systems/ls8-fcs.xml','Systems/ls8-aerodynamics.xml','Systems/ls8-external_reactions.xml'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
function noise(t,seed){
 const hash=n=>{const x=Math.sin(n*127.1+seed*311.7)*43758.5453;return (x-Math.floor(x))*2-1;};
 const i=Math.floor(t),f=t-i,u=f*f*f*(f*(f*6-15)+10);
 return hash(i)*(1-u)+hash(i+1)*u;
}
// Gusts are air velocities in m/s, never prescribed aircraft attitudes/loads.
export function showcaseWind(t){
 const ramp=clamp(t/3,0,1),gain=ramp*ramp*(3-2*ramp);
 return {north:gain*(noise(t*.39,3)*1.4+noise(t*.93,9)*.35),
  east:gain*(noise(t*.47,13)*1.8+noise(t*1.2,17)*.3),
  down:gain*(noise(t*.58,7)*2.2+noise(t*1.17,23)*.5)};
}
export class ShowcaseFlightDynamics{
 constructor(fdm,{model='ls8'}={}){this.model=model;this.fdm=fdm;this.dt=1/120;fdm.setDt(this.dt);this.initialized=false;this.electricDrive=model==='as33'?new ElectricDrive():null;}
 get(key){return this.fdm.getPropertyValue(key);}
 set(key,value){this.fdm.setPropertyValue(key,value);}
 reset({heading=0,altitude=3000,cloudTurn=false,turnDirection=-1,turnEnd=Infinity,maxTime=40}={}){
  this.electricDrive?.reset();this.poweredSequence=false;
  this.cloudTurn=cloudTurn;this.targetPitch=null;this.cruiseTrim=0;this.aileronOverride=null;
  this.turnDirection=turnDirection;
  this.turnEnd=turnEnd;this.maxTime=maxTime;
  const set=(k,v)=>this.set(k,v);
  if(this.electricDrive){set('external_reactions/me_drive/magnitude',0);set('external_reactions/me_mast/magnitude',0);}
  set('external_reactions/winch_hitch/magnitude',0);
  for(const key of ['/sim/hitches/hook-open','/glider/canopy-cmd','/glider/canopy-jettison-cmd','/sim/systems/wingflexer/z-m','/controls/electric/battery-selector-switch'])set(key,0);
  for(const [k,v] of Object.entries({'ic/h-sl-ft':altitude/.3048,'ic/terrain-elevation-ft':0,'ic/lat-gc-deg':62.3,'ic/long-gc-deg':8,'ic/psi-true-deg':heading*180/Math.PI,'ic/phi-deg':0,'ic/p-rad_sec':0,'ic/q-rad_sec':0,'ic/r-rad_sec':0,'gear/gear-cmd-norm':0,'gear/gear-pos-norm':0,'fcs/flap-cmd-norm':0,'/ls8/options/wingtips':0,'fcs/aileron-cmd-norm':0,'fcs/rudder-cmd-norm':0,'atmosphere/wind-north-fps':0,'atmosphere/wind-east-fps':0,'atmosphere/wind-down-fps':0}))set(k,v);
  if(this.model!=='ls8'){set('ic/vc-kts',58);set('ic/gamma-deg',-1.6);set('ic/alpha-deg',4.5);set('fcs/elevator-cmd-norm',0);}else applyLs8LaunchTrim(set);this.fdm.runIc();
  const trim=this.model==='as33'?{casKts:58,...solveArcusTrim({set,get:k=>this.get(k),runIc:()=>this.fdm.runIc(),speedKts:58})}:this.model==='arcus'?{casKts:58}:solveLs8LaunchTrim({set,get:k=>this.get(k),runIc:()=>this.fdm.runIc()});
  this.speed=trim.casKts;this.heading=heading;this.time=0;this.x=0;this.z=0;this.initialAltitude=this.get('position/h-sl-ft')*.3048;
  this.neutral=this.model==='as33'?trim.elevator:this.model==='arcus'?0:-.42;this.cruiseTrim=this.neutral;this.elevator=this.neutral;this.aileron=0;this.rudder=0;this.initialized=true;
  this.previous=this.sample();return this.previous;
 }
 step(){
  const get=k=>this.get(k),wind=showcaseWind(this.time);
  const air=this.airmass?.({x:this.x,y:this.initialAltitude+this.sample().y,z:this.z},this.time);
  if(air){const ramp=clamp(this.time/3,0,1),gain=ramp*ramp*(3-2*ramp);wind.north=air.north*gain;wind.east=air.east*gain;wind.down=-air.up*gain;}
  // The cloud beauty shot starts in calm trimmed flight. Keep only a trace
  // of gust motion after settling; the earlier turbulence demo is unchanged.
  if(this.cloudTurn&&!air){const gain=.08*clamp((this.time-8)/5,0,1);wind.north*=gain;wind.east*=gain;wind.down*=gain;}
  this.set('atmosphere/wind-north-fps',wind.north/.3048);this.set('atmosphere/wind-east-fps',wind.east/.3048);this.set('atmosphere/wind-down-fps',wind.down/.3048);
  // A restrained heading/airspeed pilot: rate feedback damps excursions but
  // does not overwrite attitude, position or JSBSim aerodynamic state.
  const ramp=clamp((this.time-6)/7,0,1),out=clamp((this.time-this.turnEnd)/8,0,1),turnBank=this.turnDirection*.25*ramp*ramp*(3-2*ramp)*(1-out*out*(3-2*out));
  const bank=this.targetBank?clamp(this.targetBank(this.sample()),-.7,.7):this.cloudTurn?turnBank:clamp(wrap(this.heading-get('attitude/psi-rad'))*.6,-.16,.16);
  const aileron=this.aileronOverride??clamp((bank-get('attitude/phi-rad'))*.8-get('velocities/p-rad_sec')*(this.cloudTurn?.8:.35),-.35,.35);
  const pitch=get('attitude/theta-rad'),pitchRate=get('velocities/q-rad_sec');
  let elevator;
  if(this.targetPitch!=null){
   elevator=clamp(this.neutral+(pitch-this.targetPitch)*1.6+pitchRate*.95,-.68,.55);
  }else if(this.model!=='ls8'){
   // Fly the selected indicated speed around a shallow glide attitude. Pitch
   // feedback damps the long-period exchange of airspeed and height after a dive.
   const speedError=get('velocities/vc-kts')-this.speed;
   const glidePitch=.055+clamp(speedError*.009,-.16,.16);
   const pitchError=pitch-glidePitch;
   this.cruiseTrim=clamp(this.cruiseTrim+pitchError*.12*this.dt,-.20,.20);
   elevator=clamp(this.cruiseTrim+pitchError*2.4+pitchRate*1.35,-.55,.55);
  }else{
   elevator=clamp(this.neutral-(this.targetBank?Math.abs(bank)*.02:0)-(get('velocities/vc-kts')-this.speed)*(this.targetBank?.004:this.cloudTurn?.002:.012)+get('velocities/q-rad_sec')*(this.cloudTurn?.8:.3),this.neutral-.2,this.neutral+.22);
  }
  const rudder=clamp(-get('aero/beta-rad')*.5-get('velocities/r-rad_sec')*.12,-.2,.2);
  const response=1-Math.exp(-this.dt/.35);
  this.elevator+=(elevator-this.elevator)*response;this.aileron+=(aileron-this.aileron)*response;this.rudder+=(rudder-this.rudder)*response;
  this.set('fcs/elevator-cmd-norm',this.elevator);this.set('fcs/aileron-cmd-norm',this.aileron);this.set('fcs/rudder-cmd-norm',this.rudder);
  if(this.electricDrive){
   const cue=this.poweredSequence?electricShowcaseCue(this.time):{extended:false,throttle:0},drive=this.electricDrive;
   if(drive.extended!==cue.extended)drive.toggle();
   drive.adjust(cue.throttle-drive.command);
   drive.step(this.dt,get('velocities/vt-fps')*.3048,get('atmosphere/rho-slugs_ft3')*515.379);
   this.set('external_reactions/me_drive/magnitude',drive.thrust/4.44822);
   this.set('external_reactions/me_mast/magnitude',drive.drag/4.44822);
  }
  if(!this.fdm.run())throw Error('Showcase JSBSim stopped');
  this.x+=get('velocities/v-east-fps')*.3048*this.dt;this.z-=get('velocities/v-north-fps')*.3048*this.dt;this.time+=this.dt;
 }
 advance(time){
  const target=clamp(time,0,this.maxTime);
  while(this.time+this.dt<=target+1e-8){this.previous=this.sample();this.step();}
  // Interpolate completed physics states instead of displaying fixed-step
  // stair steps. One 120 Hz tick of visual latency is only 8.3 ms.
  const current=this.sample(),alpha=clamp((target-this.time)/this.dt,0,1),result={};
  for(const key of Object.keys(current))result[key]=this.previous[key]+(key==='heading'?wrap(current[key]-this.previous[key]):current[key]-this.previous[key])*alpha;
  return result;
 }
 sample(){return {x:this.x,z:this.z,y:this.get('position/h-sl-ft')*.3048-this.initialAltitude,
  vx:this.get('velocities/v-east-fps')*.3048,vy:this.get('velocities/h-dot-fps')*.3048,vz:-this.get('velocities/v-north-fps')*.3048,
  pitch:this.get('attitude/theta-rad'),bank:this.get('attitude/phi-rad'),heading:this.get('attitude/psi-rad'),
  load:this.get('accelerations/Nz'),speed:this.get('velocities/vt-fps')*.3048,roll:this.get('velocities/p-rad_sec'),
  elevator:this.get('fcs/elevator-pos-rad'),aileron:this.get('fcs/left-aileron-pos-rad'),rudder:this.get('fcs/rudder-pos-rad')};}
}
