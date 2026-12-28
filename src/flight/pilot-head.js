import {createCockpitHeadMotion} from '../rendering/cockpit/cockpit-head-motion.js';

const clamp=(v,max=1)=>Number.isFinite(v)?Math.max(-max,Math.min(max,v)):0;
const unit=v=>Math.max(0,clamp(v));
const gain=(dt,tau)=>-Math.expm1(-dt/tau);

// Fixed-step adapter around the existing six-axis neck springs. All distances
// are metres, angles radians, body rates rad/s and specific forces in g.
// The camera adds this offset to the seat and the pilot's own view commands.
// Gains and time constants are simulator tuning, not measured AS 33 data.
export function createPilotHeadMotion(){
 const neck=createCockpitHeadMotion(),state={...neck.state};
 let bankLean,time,look,textureMean,seat,harness,breath,torso,torsoSpeed,shoulder;
 let pFast,qFast,rFast,pSlow,qSlow,rSlow;
 function reset(){
  neck.reset();
  Object.assign(state,neck.state);
  bankLean=time=look=textureMean=seat=harness=breath=torso=torsoSpeed=shoulder=0;
  pFast=qFast=rFast=pSlow=qSlow=rSlow=0;
 }
 reset();

 function update(dt,cues,settings){
  if(!(dt>0&&Number.isFinite(dt)))return state;
  dt=Math.min(dt,.1);
  const h=neck.update(dt,cues);
  if(!settings)return Object.assign(state,h);
  // Keep fine control at the comfort end and reserve the last fifth of
  // travel for a larger response. Apply the physical limits after gain.
  const head=unit(settings.head),stable=unit(settings.stabilization);
  const intensity=head*(.6+2.6*head**4);
  const ground=unit(settings.ground),vibration=unit(settings.vibration);
  time+=dt;

  // Faster than the neck. Counter sudden rotations but follow a sustained
  // turn, so there is no horizon lock, integrated drift or heading wrap.
  const fast=gain(dt,.032),slow=gain(dt,.25);
  pFast+=(clamp(cues.p,2)-pFast)*fast;
  qFast+=(clamp(cues.q,2)-qFast)*fast;
  rFast+=(clamp(cues.r,2)-rFast)*fast;
  pSlow+=(pFast-pSlow)*slow;
  qSlow+=(qFast-qSlow)*slow;
  rSlow+=(rFast-rSlow)*slow;
  const gaze=.024*stable*intensity;

  // Look along the horizon in a banked turn. Require agreement between
  // yaw rate and bank, suppress skids and yield to the pilot's own scan.
  const bank=clamp(cues.bankRad,Math.PI),direction=Math.sign(bank);
  const turning=unit((Math.abs(bank)-.22)/.45)*unit((1.35-Math.abs(bank))/.4)
    *unit((direction*rSlow-.04)/.11)*unit(1-Math.abs(clamp(cues.ny))/.18);
  // A little horizon reference during sustained bank, separate from
  // looking into a turn. Fade out on the ground or during a manual scan.
  const lean=cues.ground||cues.manualLook?0:Math.sin(bank)*.032*stable*intensity;
  bankLean+=(lean-bankLean)*gain(dt,.45);
  const target=cues.manualLook||cues.ground?0:.12*direction*turning*unit(settings.turnLook);
  look+=(target-look)*gain(dt,cues.manualLook ? .09 : .65);

  // A slower damped torso response follows signed gusts and compression.
  // Use measured lateral force, never bank alone, to load the shoulder.
  const compression=-.003*clamp(cues.headLoad)*intensity-.004*ground*unit(cues.impact)*vibration;
  torsoSpeed+=(100*(compression-torso)-13*torsoSpeed)*dt;
  torso+=torsoSpeed*dt;
  shoulder+=(-.006*clamp(cues.ny)-shoulder)*gain(dt,.32);
  // Remove steady bias from distance and pressure envelopes.
  const texture=ground*unit(cues.surface)+.6*unit(cues.buffet)+.42*unit(cues.airbrake)
    +.55*clamp(cues.headLoad);
  textureMean+=(texture-textureMean)*slow;
  const shiver=.0011*clamp(cues.motorPulse)+.00125*clamp(cues.flowPulse)+.003*ground*clamp(cues.roadPulse);
  seat+=(.002*(textureMean-texture)-.003*ground*unit(cues.impact)+shiver-seat)*fast;
  harness+=(.002*unit(cues.towRelease)-.001*unit(cues.tow)-harness)*gain(dt,.055);

  // A small, slowly varying respiratory excursion in quiet flight only.
  const quiet=unit(1-unit(cues.roughAir)-unit(cues.load)-unit(cues.buffet)-unit(cues.surface));
  breath+=(quiet*unit(settings.breathing)-breath)*gain(dt,.5);
  const chest=.00045*breath*Math.sin(1.32*time+.2*Math.sin(.24*time));

  // AS 33's local +X and positive camera yaw point to pilot left. Reverse
  // the spring's body-right sway and yaw. Roll uses the forward axis.
  state.sway=clamp(-(h.sway+shoulder)*intensity,.022);
  state.fore=clamp(h.fore*intensity+.5*chest+vibration*harness,.015);
  state.heave=clamp(h.heave*intensity+torso+chest+vibration*seat,.020);
  state.roll=clamp(h.roll*intensity-gaze*(pFast-pSlow)-bankLean,.065);
  // Couple the damped seat response to a small nod, visible against the
  // horizon even when translation alone is subpixel on a distant panel.
  const nod=vibration*clamp(5*seat,.006)+1.1*torso;
  state.pitch=clamp(h.pitch*intensity-gaze*(qFast-qSlow)+4*head*chest+nod,.04)+look*Math.sin(bank);
  state.yaw=clamp(-h.yaw*intensity+gaze*(rFast-rSlow),.04)-look*Math.cos(bank);
  return state;
 }
 return {state,reset,update};
}
