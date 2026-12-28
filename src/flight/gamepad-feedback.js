// Xbox grip and trigger rumble. The browser may expose a controller without motors.
export const defaultRumble=.6;
export function rumbleStrength(config,id){
 return config.rumbleEnabled?.[id]===false?0:config.rumble[id]??defaultRumble;
}
export const testSignal=Object.freeze({strong:1,weak:.8,leftTrigger:.5,rightTrigger:.5});
export const testDuration=350;
export function rumbleActuator(pad){
 const actuator=pad?.vibrationActuator;
 if(pad?.connected===false||typeof actuator?.playEffect!=='function')return null;
 if(actuator.effects&&!actuator.effects.includes('dual-rumble'))return null;
 if(!actuator.effects&&actuator.type&&actuator.type!=='dual-rumble')return null;
 return actuator;
}

const unit=n=>Number.isFinite(n)?Math.min(1,Math.max(0,n)):0;
export function hasTriggerRumble(actuator){
 return !!actuator?.effects?.includes('trigger-rumble');
}

export async function playRumble(actuator,strength,signal,duration,triggers){
 const gain=unit(strength);
 const params={duration,startDelay:0,strongMagnitude:gain*unit(signal.strong),weakMagnitude:gain*unit(signal.weak)};
 if(triggers){
  params.leftTrigger=gain*unit(signal.leftTrigger);
  params.rightTrigger=gain*unit(signal.rightTrigger);
 }
 try{
  const result=await actuator.playEffect(triggers?'trigger-rumble':'dual-rumble',params);
  return result==='preempted'||result==='complete'?result:'failed';
 }catch{return 'failed';}
}

export async function stopRumble(actuator){
 try{await actuator?.reset?.();}catch{/* The controller can disappear during reset. */}
}

// Lift midrange cues without a fixed motor floor. Bend each input before
// mixing so a sustained tone cannot compress away a brief impact.
const response=(x,bend)=>x*(1+bend)/(1+bend*x);
function mixImmersion({impact,surface,wheelSurface,wheelStrong=0,wheelWeak=0,braking,load,roughAir,buffet,airbrake,motor,towRelease=0,scrape=0,wetRoll=0},ground,out){
 const hit=ground*response(impact,5);
 const roll=ground*response(surface,1.5);
 const heavy=wheelSurface?ground*wheelStrong:.55*roll;
 const fine=wheelSurface?ground*wheelWeak:.30*roll;
 const brake=ground*braking;
 const acceleration=response(load,2);
 // Reject near-zero air noise and retain fine modulation near the stall.
 const gust=response(roughAir*unit(roughAir/.06),1.5);
 const flutter=response(buffet,.65);
 const drive=response(motor,.7);
 // Heavy grip for compression and changing g, fine grip for stall and
 // airflow. Keep braking distinct from drag when triggers are available.
 out.strong=unit(Math.hypot(hit,heavy,.34*brake,.93*acceleration,.45*gust,
  .34*flutter,.13*airbrake,.27*drive,.19*towRelease));
 out.weak=unit(Math.hypot(.78*ground*scrape,.19*ground*wetRoll,.43*hit,fine,.35*acceleration,.86*gust,
  .98*flutter,.39*airbrake,.58*drive,.12*towRelease));
 out.leftTrigger=unit(Math.hypot(.65*ground*Math.min(0,scrape),.53*hit,.15*roll,.6*brake));
 out.rightTrigger=unit(Math.hypot(.65*ground*Math.max(0,scrape),.53*hit,.15*roll,.49*airbrake,.24*drive));
 return out;
}

export function mixRumble(state,ground=1,out={},immersion=false){
 const gain=unit(ground);
 if(immersion)return mixImmersion(state,gain,out);
 const {impact,surface,braking,load,roughAir,buffet,airbrake,motor,towRelease=0}=state;
 // Keep a quiet floor, then emphasize the finer motor on rough patches.
 // Preserve headroom for gear compression over the rolling texture.
 const texture=roughAir*unit(roughAir/.03);
 const thump=gain*impact*(1+.6*(1-impact));
 // A hook release is a short mechanical tap in both grips.
 const strong=Math.hypot(thump,gain*(state.wheelSurface?state.wheelStrong:.21*surface),.13*gain*braking,.62*load,.26*texture,
  .22*buffet,.05*airbrake,.07*motor);
 const weak=Math.hypot(.28*gain*impact,gain*(state.wheelSurface?state.wheelWeak:.16*surface),.23*load,.48*texture,
  .73*buffet,.105*airbrake,.16*motor);
 out.strong=unit(Math.hypot(strong,.19*towRelease));
 out.weak=unit(Math.hypot(weak,.12*towRelease));
 out.leftTrigger=unit(gain*Math.hypot(.36*impact,.09*surface,.28*braking));
 out.rightTrigger=unit(Math.hypot(.36*gain*impact,.09*gain*surface,.16*airbrake,.09*motor));
 return out;
}

const channels=['strong','weak','leftTrigger','rightTrigger'];
const interval=65;
export function createFlightFeedback(){
 let session=null;
 function stop(){
  if(session?.playing)stopRumble(session.actuator);
  session=null;
 }
 function update(pad,strength,now,state,immersion){
  const actuator=rumbleActuator(pad);
  const gain=unit(strength)*unit(immersion?.controller??1);
  const ground=unit(immersion?.ground??1);
  if(!actuator||!gain){stop();return;}
  // Browser snapshots may be new objects each frame. Track the selected slot.
  if(!session||session.id!==pad.id||session.index!==pad.index){
   stop();
   session={id:pad.id,index:pad.index,next:0,retry:0,triggers:hasTriggerRumble(actuator),
    sample:{},sent:{},pending:{},ground};
  }
  const current=session;
  if(now<current.retry)return;
  const signal=mixRumble(state,ground,current.sample,!!immersion);
  // Capture rising edges between motor commands. Don't prolong a falling
  // envelope or replay old peaks after a long frame or a ground setting change.
  const keep=current.ground===ground&&now-current.next<interval;
  current.ground=ground;
  for(const key of channels){
   const pending=keep?current.pending[key]??0:0;
   if(now<current.next){
    current.pending[key]=signal[key]>current.sent[key]?Math.max(pending,signal[key]):pending;
   }else{
    current.sent[key]=signal[key]=Math.max(signal[key],pending);
    current.pending[key]=0;
   }
  }
  if(now<current.next)return;
  const duration=135;
  const triggers=current.triggers;
  const peak=Math.max(signal.strong,signal.weak,triggers?signal.leftTrigger:0,triggers?signal.rightTrigger:0);
  if(peak<.012){
   if(current.playing)stopRumble(current.actuator);
   current.playing=false;
   return;
  }
  current.actuator=actuator;
  current.playing=true;
  current.next=now+interval;
  // Renew short pulses without waiting on the browser or queuing a long effect.
  // A newer pulse normally preempts its predecessor, which is not a failure.
  playRumble(actuator,gain,signal,duration,triggers).then(result=>{
   if(result!=='failed'||current!==session)return;
   if(triggers)current.triggers=false;
   // A brief browser error should not silence the rest of the flight.
   else current.retry=Math.max(current.retry,now+1500);
  });
 }
 return {update,stop};
}
