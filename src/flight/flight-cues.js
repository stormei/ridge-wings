// Device-independent sensations, advanced in simulation seconds. No frame
// clock, actuator state or target thermal strength enters this model.
const unit=x=>Number.isFinite(x)?Math.min(1,Math.max(0,x)):0;
const smooth=x=>{const t=unit(x);return t*t*(3-2*t);};
const follow=(a,b,dt,tau)=>a+(b-a)*-Math.expm1(-dt/tau);

export function runwayRoughness(x,z,airport,center={x:0,z:0}){
 const h=airport.headingDeg*Math.PI/180,dx=x-center.x,dz=z-center.z;
 const across=dx*Math.cos(h)+dz*Math.sin(h),along=dx*Math.sin(h)-dz*Math.cos(h);
 if(Math.abs(across)>airport.widthM/2||Math.abs(along)>airport.runwayM/2)return 1;
 return airport.surface==='grass'?.78:.35;
}

export function createFlightCues(){
 const state={};
 let lastGround,lastSink,meanLoad,meanRoll,age,distance,time;
 function reset(){
  lastGround=undefined;meanLoad=meanRoll=undefined;
  lastSink=distance=time=0;age=Infinity;
  Object.assign(state,{impact:0,surface:0,braking:0,airbrake:0,motor:0,load:0,
   separation:0,buffet:0,roughAir:0,headLoad:0,wingRoll:0,nz:1});
 }
 reset();
 function step(dt,{ground=false,verticalMps=0,groundMps=0,roughness=.35,gearLoad=0,
  nz=1,wingRoll=0,airBump=0,alphaDeg=0,stallHysteresis=0,qbarPsf=0,
  wheelBrake=0,airbrake=0,rpm=0}){
  if(!(dt>0&&Number.isFinite(dt)))return state;
  time+=dt;age+=dt;
  const s=state;
  s.nz=Number.isFinite(nz)?nz:1;
  s.wingRoll=Number.isFinite(wingRoll)?wingRoll:0;
  if(ground||lastGround!==false){
   meanLoad=s.nz;meanRoll=s.wingRoll;
  }
  meanLoad=follow(meanLoad,s.nz,dt,.32);
  meanRoll=follow(meanRoll,s.wingRoll,dt,.35);
  const delta=s.nz-meanLoad;
  // Reject trim and solver noise. Keep a short envelope across display frames.
  const shock=unit((Math.abs(delta)-.025)/.65);
  s.load=ground?0:Math.max(shock,s.load*Math.exp(-dt/.13));
  const differential=unit((Math.abs(s.wingRoll-meanRoll)-.00018)/.0025);
  const pressure=unit(Math.max(0,qbarPsf)/(6+Math.max(0,qbarPsf))*1.5);
  s.roughAir=ground?0:unit(Math.hypot(unit(airBump)*pressure,.45*differential));
  // Emphasize the onset of a measured acceleration, keeping signed
  // displacement and letting the response settle in sustained lift.
  s.headLoad=ground?0:Math.tanh(4*delta)*Math.sqrt(s.roughAir);

  // Progressive separation proxy for models without JSBSim stall hysteresis.
  // Reattachment takes longer than onset. Dynamic pressure gates the force.
  const separated=Math.max(smooth((alphaDeg-10)/4.5),unit(stallHysteresis));
  s.separation=ground?0:follow(s.separation,separated,dt,separated>s.separation?.09:.38);
  const texture=.82+.12*Math.sin(time*19.1)+.06*Math.sin(time*31.7);
  s.buffet=s.separation*pressure*texture;
  s.airbrake=ground?0:unit(airbrake)*pressure*(.84+.16*Math.sin(time*14.7));
  s.motor=unit(rpm/3000);

  // Capture contact at physics rate, including peak force during compression.
  // Ignore repeated weight-on-wheels transitions from the same bounce.
  s.impact*=Math.exp(-dt/.085);
  if(ground&&lastGround===false&&age>.35){
   age=0;
   s.impact=.55*unit(lastSink/3);
  }
  if(ground&&age<.085){
   s.impact=Math.max(s.impact,unit(Math.hypot(.55*unit(lastSink/3),.84*unit((gearLoad-1)/3))));
  }
  if(!ground&&age>.35)lastSink=Math.max(0,-verticalMps);
  lastGround=ground;

  const speed=ground?Math.max(0,groundMps):0;
  distance+=speed*dt;
  const rolling=unit((speed-1)/23);
  const tread=.76+.16*Math.sin(distance*.83)+.08*Math.sin(distance*1.37);
  s.surface=rolling*unit(roughness)*tread;
  s.braking=rolling*unit(wheelBrake);
  return s;
 }
 return {step,state,reset};
}
