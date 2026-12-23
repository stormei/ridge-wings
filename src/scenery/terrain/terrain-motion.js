// Explorer moves the eye independently of JSBSim. Never extrapolate a
// bookmark jump into a speculative flight across the region.
export function terrainMotion(){
 let lastX,lastZ,lastTime;
 const state={vx:0,vz:0,generation:0};
 return {state,update({x,z},now,airborne,vx=0,vz=0){
  const dt=(now-lastTime)/1000,dx=x-lastX,dz=z-lastZ;
  lastX=x;lastZ=z;lastTime=now;
  const jump=dx*dx+dz*dz>1500**2;
  if(jump)state.generation++;
  if(airborne){state.vx=vx;state.vz=vz;}
  else if(!jump&&dt>0&&dt<.5&&(dx||dz)){
   // Limit the two-minute regional forecast to one neighbouring sheet.
   const scale=Math.min(1/dt,150/Math.hypot(dx,dz));
   state.vx=dx*scale;state.vz=dz*scale;
  }else state.vx=state.vz=0;
  return jump;
 }};
}
