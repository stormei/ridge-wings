// Test pilot only. All outputs are control demands. JSBSim integrates the
// entire leg, including wind drift, speed changes and airbrake deployment.
export function createRoutePilot(target){
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 let course,brake=0;
 return (p,get,trim,dt)=>{
  const x=target.x-p.x,z=target.z-p.z,remaining=Math.hypot(x,z);
  const track=Math.atan2(get('velocities/v-east-fps'),get('velocities/v-north-fps'));
  if(remaining>450||course===undefined)course=Math.atan2(x,-z);
  const error=Math.atan2(Math.sin(course-track),Math.cos(course-track));
  const bank=clamp(1.8*error,-.34,.34);
  const msl=.3048*get('position/h-sl-ft');
  const speed=get('velocities/vc-kts');
  // Reserve height for the Romsdal ridges. Use spoilers to descend into
  // the valley after the high ground. Aim for a 350 m AGL overflight.
  const path=Math.min(4200,940+remaining*.080);
  const demand=clamp((msl-path+90)/260,0,.65);
  brake+=clamp(demand-brake,-dt*.1,dt*.1);
  return {
   aileron:clamp(.88*(bank-get('attitude/phi-rad'))-.66*get('velocities/p-rad_sec'),-.38,.38),
   rudder:clamp(-.5*get('aero/beta-rad')-.12*get('velocities/r-rad_sec'),-.22,.22),
   elevator:clamp(trim+1.4*(get('attitude/theta-rad')-.059+.13*brake)-.016*(speed-61)+.85*get('velocities/q-rad_sec'),-.55,.55),
   airbrake:brake
  };
 };
}
