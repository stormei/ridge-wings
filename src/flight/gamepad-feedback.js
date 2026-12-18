// Xbox grip and trigger rumble. The browser may expose a controller without motors.
export const defaultRumble=.6;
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

// Pressure is in lb/ft². Around 12 psf is the reference load at 60 kt.
// Compress the high-speed end to leave room for impacts and stall buffet.
function airflow({qbarPsf,speedKts}){
 const ratio=Number.isFinite(qbarPsf)?Math.max(0,qbarPsf)/12:(speedKts/60)**2;
 return 1.7*ratio/(.7+ratio);
}

function warningCue({ground,stalled,buffeting,overspeed,alphaDeg=0},now){
 if(ground)return 0;
 if(overspeed){
  // Distinct double beat each second, separate from the irregular buffet.
  const phase=now%1000;
  return phase<145||(phase>=270&&phase<415) ? .95 : .12;
 }
 const onset=unit((alphaDeg-10.5)/4);
 const severity=stalled?1:Math.max(buffeting ? .56 : 0,onset*.85);
 const pulse=.73+.19*Math.sin(now*.021)+.08*Math.sin(now*.013);
 return severity*pulse;
}

// Sample the aircraft every presented frame. Only the motor commands are
// rate limited, so a short bump between commands still enters the envelope.
export function createRumbleMixer(){
 let previous,meanG,impact=0,gust=0,gearClick=0,travel=0,lastTouchdown=-Infinity;
 return (now,state)=>{
  const {ground,groundMps,verticalMps,nz,airbrake,rpm,gear,wheelBrake=0,betaDeg=0,
   aileron=0,elevator=0,rudder=0}=state;
  if(!previous||now-previous.now>300||now<previous.now){
   previous=null;
   meanG=nz;
   impact=gust=gearClick=travel=0;
   lastTouchdown=-Infinity;
  }
  const elapsed=previous?now-previous.now:0;
  impact*=Math.exp(-elapsed/140);
  gearClick*=Math.exp(-elapsed/105);
  gust*=Math.exp(-elapsed/165);
  if(previous){
   if(ground&&!previous.ground&&now-lastTouchdown>350){
    // Sample the sink just before the gear arrests the descent.
    impact=.23+.77*unit(-previous.verticalMps/3);
    lastTouchdown=now;
   }
   if(Number.isFinite(previous.gear)&&Number.isFinite(gear)){
    if(previous.gear<.999&&gear>=.999)gearClick=.58;
    if(previous.gear>.001&&gear<=.001)gearClick=.42;
   }
   if(ground||previous.ground){
    meanG=nz;
    gust=0;
   }else{
    // Separate a rapid load change from a sustained turn. A time-based
    // filter avoids making the same gust stronger at lower frame rates.
    meanG+=(nz-meanG)*(1-Math.exp(-elapsed/260));
    gust=Math.max(gust,unit((Math.abs(nz-meanG)-.055)/.55));
   }
  }
  previous={now,ground,verticalMps,gear};

  const pressure=airflow(state);
  const load=ground?0:unit((Math.abs(meanG-1)-.20)/1.7);
  // Use the actual rate-limited pilot controls, including return to centre.
  const deflection=Math.hypot(aileron,elevator,rudder*.65);
  const control=unit((Math.sqrt(deflection)-.06)/.94)*pressure;
  const slip=ground?0:unit((Math.abs(betaDeg)-4)/11)*pressure;
  const drag=unit(airbrake)*pressure;
  const motor=unit(rpm/3000);
  const buffet=warningCue(state,now);

  // Runway texture advances in metres rather than at a fixed beat. The
  // wheel brake cue needs both ground contact and forward motion.
  if(ground)travel+=groundMps*elapsed*.001;
  const roll=ground?unit((groundMps-1)/23):0;
  const texture=.74+.17*Math.sin(travel*.83)+.09*Math.sin(travel*1.37);
  const braking=roll*unit(wheelBrake);
  const spoiler=drag*(.86+.14*Math.sin(now*.023));
  // Combine independent sources by energy, preserving headroom for transients.
  return {
   strong:unit(Math.hypot(impact,gearClick,.58*roll*texture,.54*braking,.85*gust,
    .5*load,.32*motor,.55*buffet,.8*control,.56*drag)),
   weak:unit(Math.hypot(.36*impact,.32*gearClick,.42*roll*texture,.46*gust,
    .42*motor,buffet,.46*control,.8*spoiler,.55*slip)),
   leftTrigger:unit(Math.hypot(.8*impact,.36*roll*texture,.84*braking)),
   rightTrigger:unit(Math.hypot(.8*impact,.36*roll*texture,spoiler,.24*motor))
  };
 };
}

export function createFlightFeedback(){
 let session=null,confirmStart=false;
 function resetFlight(start){
  stop();
  confirmStart=start;
 }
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
   session={id:pad.id,index:pad.index,mix:createRumbleMixer(),next:0,triggers:hasTriggerRumble(actuator)};
  }
  const current=session;
  const mixed=current.mix(now,state);
  if(now<current.next)return;
  // A controller may only become visible after the first button press in
  // the new flight tab. Send one complete test pulse then, never on resume.
  const duration=confirmStart?testDuration:180;
  const signal=confirmStart?testSignal:mixed;
  current.next=now+(confirmStart?testDuration:85);
  confirmStart=false;
  const triggers=current.triggers;
  const peak=Math.max(signal.strong,signal.weak,triggers?signal.leftTrigger:0,triggers?signal.rightTrigger:0);
  if(peak<.025){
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
 return {update,stop,resetFlight};
}
