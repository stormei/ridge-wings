// Reduced-order yarn constrained to slide over the canopy. Segments have
// fixed length. Aerodynamic torque aligns each with the local flow, while
// inertia, damping and coupling to the upstream segment transmit bends.
const segments=8,length=.18,step=1/240;
const finite=v=>Number.isFinite(v)?v:0;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));

export function yawStringAirflow(get,dt){
 return {dt,canopyFlutter:true,betaDeg:get('aero/beta-deg'),airspeedKts:get('velocities/vt-fps')*.3048/.514444,
  alphaDeg:get('aero/alpha-deg'),pitchRate:get('velocities/q-rad_sec'),
  yawRate:get('velocities/r-rad_sec'),rollRate:get('velocities/p-rad_sec'),
  dynamicPressurePa:get('aero/qbar-psf')*47.88026};
}

export function createYawStringResponse(forwardM=0,aboveCgM=0,aftRise=0){
 const angle=new Float64Array(segments),rate=new Float64Array(segments);
 const left=new Float64Array(segments+1),aft=Float64Array.from({length:segments+1},(_,i)=>length*i/segments);
 let time=0,remainder=0,filteredFlow;
 function interpolate(values,t){
  const p=clamp(t,0,1)*segments,i=Math.min(segments-1,Math.floor(p));
  return values[i]+(values[i+1]-values[i])*(p-i);
 }
 return {get lateral(){return left[segments];},get time(){return time;},
  leftAt:t=>interpolate(left,t),aftAt:t=>interpolate(aft,t),
  update({dt,betaDeg,alphaDeg,airspeedKts,yawRate,rollRate,pitchRate,dynamicPressurePa,canopyFlutter=false}={}){
   remainder+=clamp(finite(dt),0,.1);
   const ticks=Math.floor((remainder+1e-10)/step);
   if(!ticks)return;
   remainder=Math.max(0,remainder-ticks*step);
   const speed=Math.max(0,finite(airspeedKts))*.514444,beta=finite(betaDeg)*Math.PI/180;
   // Body axes forward/right/down. At the mount, v_local = v_CG + omega × r.
   const cross=speed*Math.sin(beta)+finite(yawRate)*forwardM+finite(rollRate)*aboveCgM;
   const alpha=finite(alphaDeg)*Math.PI/180,pitch=finite(pitchRate);
   const longitudinal=speed*Math.cos(beta);
   const forward=longitudinal*Math.cos(alpha)-pitch*aboveCgM;
   const down=longitudinal*Math.sin(alpha)-pitch*forwardM;
   // The forward canopy tangent slopes down toward the nose. Project
   // the air-relative mount velocity onto it before computing the slip.
   const along=(forward+aftRise*down)/Math.hypot(1,aftRise);
   const flow=clamp(Math.atan2(cross,Math.max(.1,along)),-1.45,1.45);
   filteredFlow??=flow;
   const pressure=Number.isFinite(dynamicPressurePa)?Math.max(0,dynamicPressurePa):.6125*speed*speed;
   const drag=Math.min(1100,pressure*1.25);
   // Small unsteady crossflow in the canopy boundary layer, superimposed on
   // the mean slip angle. A travelling disturbance leaves the taped root fixed.
   const flutterScale=canopyFlutter?clamp(speed/28,0,1):0;
   for(let n=0;n<ticks;n++){
    time+=step;
    // Quiet wool in settled air. Direction changes excite a short-lived
    // ripple which grows toward the free end as the mean flow settles.
    filteredFlow+=(flow-filteredFlow)*(1-Math.exp(-step/.16));
    const flutter=flutterScale*(.038+Math.min(.10,.6*Math.abs(flow-filteredFlow)));
    for(let i=segments-1;i>=0;i--){
     const tension=i?(angle[i-1]-angle[i])*220:0;
     const disturbance=flutter*((i+1)/segments)*(Math.sin(time*12.3-i*.19)+.45*Math.sin(time*20.7-i*.31));
     const torque=drag*Math.sin(flow+disturbance-angle[i])+tension-24*angle[i]/(1+drag);
     rate[i]+=(torque-1.65*Math.sqrt(24+drag+(i?220:0))*rate[i])*step;
     angle[i]+=rate[i]*step;
    }
   }
   for(let i=0;i<segments;i++){
    left[i+1]=left[i]+length/segments*Math.sin(angle[i]);
    aft[i+1]=aft[i]+length/segments*Math.cos(angle[i]);
   }
  }
 };
}
