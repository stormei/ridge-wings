// Preserve the solved commands: Mustang trim tabs have different gains
// from stick/pedal inputs, so commands cannot be copied directly into trim.
export function captureP51Neutral(get){
 return {aileron:get('fcs/aileron-cmd-norm'),rudder:get('fcs/rudder-cmd-norm')};
}
export function p51Command(input,neutral=0){
 return neutral+input*(input>=0?1-neutral:1+neutral);
}
export function p51ControlTargets(keyboard,joystick,speedKts){
 const authority=Math.max(.5,Math.min(2,200/Math.max(100,speedKts)));
 // Input is dead-zone corrected, not already curved. Match stick authority
 // to cruise speed instead of delivering 30-degree elevator at 200 kt.
 const curve=v=>.75*v+.25*v*v*v;
 return {
  elevator:(keyboard.elevator?keyboard.elevator*.14:curve(joystick.elevator)*.3)*authority,
  aileron:Math.max(-1,Math.min(1,(keyboard.aileron?keyboard.aileron*.45:curve(joystick.aileron)*.65)*authority)),
  rudder:(keyboard.rudder?keyboard.rudder*.25:curve(joystick.rudder)*.35)*authority,
 };
}

// Game-oriented roll-rate damping and automatic trim. No bank-angle
// target: releasing the stick preserves a deliberate bank, not wings level.
export function createP51RollCompensation(){
 let trim=0;
 return {
  reset(){trim=0;},
  update(input,rollRate,dt){
   if(!Number.isFinite(rollRate))return input;
   if(Math.abs(input)<.03)trim=Math.max(-.5,Math.min(.5,trim-rollRate*dt*8));
   const damping=Math.max(-.2,Math.min(.2,-rollRate*1.5))*(1-Math.min(1,Math.abs(input)/.1));
   return Math.max(-1,Math.min(1,input+trim+damping));
  },
 };
}

// Rate-command assistance for the civilian racing game. JSBSim still supplies
// forces, stalls, attitude and motion; this controls surfaces, never attitude.
export function createP51HandlingController(){
 let pitchBias=0,rollBias=0,pitchTarget=0,rollTarget=0;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 return {
  reset(){pitchBias=rollBias=pitchTarget=rollTarget=0;},
  update(input,{pitchRate,rollRate,speedKts},dt){
   if(![pitchRate,rollRate,speedKts,dt].every(Number.isFinite))return {elevator:0,aileron:0};
   const authority=clamp((200/Math.max(100,speedKts))**2,.3,3);
   // Limit requested angular acceleration, not small-input authority. This
   // avoids an abrupt surface kick when a short-travel gamepad changes input.
   pitchTarget+=clamp(-input.elevator*(16*Math.PI/180)-pitchTarget,-.65*dt,.65*dt);
   rollTarget+=clamp(input.aileron*(55*Math.PI/180)-rollTarget,-2*dt,2*dt);
   const pitchError=pitchTarget-pitchRate;
   const rollError=rollTarget-rollRate;
   pitchBias=clamp(pitchBias+pitchError*dt*1.5,-.4,.4);
   rollBias=clamp(rollBias+rollError*dt*(Math.abs(input.aileron)<.03?8:1.2),-.6,.6);
   return {
    elevator:clamp(-pitchError*1.5*authority-pitchBias,-.55,.55),
    aileron:clamp(rollError*.8*authority+rollBias,-1,1),
   };
  },
 };
}

export function p51PilotDemand(keyboard,joystick){
 const curve=v=>.8*v+.2*v*v*v;
 return {
  elevator:keyboard.elevator?keyboard.elevator*.6:curve(joystick.elevator),
  aileron:keyboard.aileron?keyboard.aileron*.6:curve(joystick.aileron),
  rudder:keyboard.rudder?keyboard.rudder*.25:curve(joystick.rudder)*.35,
 };
}
