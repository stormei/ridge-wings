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
  return result==='preempted'?'preempted':'complete';
 }catch{return 'failed';}
}

export async function stopRumble(actuator){
 try{await actuator?.reset?.();}catch{/* The controller can disappear during reset. */}
}

// Heavy grip motor carries load/impact. The lighter, faster motor carries
// separated airflow and finer texture. Optional triggers share these cues.
export function mixRumble({impact,surface,braking,load,roughAir,buffet,airbrake,motor}){
 // Keep a quiet floor, then emphasize the finer motor on rough patches.
 // Preserve headroom for gear compression over the rolling texture.
 const texture=roughAir*unit(roughAir/.03);
 const thump=impact*(1+.6*(1-impact));
 return {
  strong:unit(Math.hypot(thump,.21*surface,.13*braking,.62*load,.26*texture,
   .22*buffet,.05*airbrake,.07*motor)),
  weak:unit(Math.hypot(.28*impact,.16*surface,.23*load,.48*texture,
   .73*buffet,.105*airbrake,.16*motor)),
  leftTrigger:unit(Math.hypot(.36*impact,.09*surface,.28*braking)),
  rightTrigger:unit(Math.hypot(.36*impact,.09*surface,.16*airbrake,.09*motor))
 };
}

export function createFlightFeedback(){
 let session=null;
 function stop(){
  if(session?.playing)stopRumble(session.actuator);
  session=null;
 }
 function update(pad,strength,now,state){
  const actuator=rumbleActuator(pad);
  if(!actuator||!unit(strength)){stop();return;}
  // Browser snapshots may be new objects each frame. Track the selected slot.
  if(!session||session.id!==pad.id||session.index!==pad.index){
   stop();
   session={id:pad.id,index:pad.index,next:0,triggers:hasTriggerRumble(actuator)};
  }
  const current=session;
  if(now<current.next)return;
  const signal=mixRumble(state);
  const duration=135;
  current.next=now+65;
  const triggers=current.triggers;
  const peak=Math.max(signal.strong,signal.weak,triggers?signal.leftTrigger:0,triggers?signal.rightTrigger:0);
  if(peak<.012){
   if(current.playing)stopRumble(current.actuator);
   current.playing=false;
   return;
  }
  current.actuator=actuator;
  current.playing=true;
  // Renew short pulses without waiting on the browser or queuing a long effect.
  // A newer pulse normally preempts its predecessor, which is not a failure.
  playRumble(actuator,strength,signal,duration,triggers).then(result=>{
   if(result!=='failed'||current!==session)return;
   if(triggers)current.triggers=false;
   // A brief browser error should not silence the rest of the flight.
   else current.next=Math.max(current.next,now+1500);
  });
 }
 return {update,stop};
}
