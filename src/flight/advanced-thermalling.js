import {thermalCore} from '../atmosphere/thermal-core.js';

export function createAdvancedThermal(start){
 const heading=start.headingDeg*Math.PI/180,forwardX=Math.sin(heading),forwardZ=-Math.cos(heading);
 const rightX=-forwardZ,rightZ=forwardX;
 const windEast=2.8*forwardX+1.7*rightX,windNorth=-(2.8*forwardZ+1.7*rightZ);
 const radius=115;
 function coreAt(t,y){
  const drift=t+(y-start.y)*.12;
  return {x:start.x+45*forwardX+105*rightX+windEast*drift,
   z:start.z+45*forwardZ+105*rightZ-windNorth*drift};
 }
 return {windEast,windNorth,coreAt, lift(p,t){
  const core=coreAt(t,p.y),dx=p.x-core.x,dz=p.z-core.z;
  return 4.5*thermalCore((dx*forwardX+dz*forwardZ)/(radius*1.15),(dx*rightX+dz*rightZ)/radius);
 }};
}

const circle=2*Math.PI;
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const turnFields=['t','x','y','z','vs','coreX','coreZ','speed','bank'];
function between(a,b,f){
 return Object.fromEntries(turnFields.map(key=>[key,a[key]+(b[key]-a[key])*f]));
}

// Count heading change, so wind drift and crossing north cannot split a turn.
// A reversal or a prolonged straight segment starts a new sequence.
export function compareThermalTurns(samples){
 const turns=[];
 let start=null,direction=0,angle=0,peak=0,lastTurning=0;
 let sinkTime=0,distanceTime=0,speedTime=0,bankTime=0;
 function accumulate(a,b,dt){
  sinkTime+=((a.vs+b.vs)*.5<0?1:0)*dt;
  distanceTime+=(Math.hypot(a.x-a.coreX,a.z-a.coreZ)+Math.hypot(b.x-b.coreX,b.z-b.coreZ))*.5*dt;
  speedTime+=(a.speed+b.speed)*.5*dt;
  bankTime+=(Math.abs(a.bank)+Math.abs(b.bank))*.5*dt;
 }
 function reset(){sinkTime=distanceTime=speedTime=bankTime=angle=peak=0;}
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i],dt=b.t-a.t,delta=wrap(b.psi-a.psi);
  if(!(dt>0&&dt<=1.5&&Number.isFinite(delta))){start=null;continue;}
  const turning=Math.abs(delta)>dt*.035;
  if(start&&(b.t-lastTurning>8||peak-angle>Math.PI/5))start=null;
  if(!start){
   if(!turning)continue;
   start=a;direction=Math.sign(delta);reset();
  }
  if(turning&&direction*delta>0)lastTurning=b.t;
  const next=angle+direction*delta;
  if(next>=circle){
   const fraction=(circle-angle)/(next-angle),end=between(a,b,fraction);
   accumulate(a,end,dt*fraction);
   const duration=end.t-start.t,gain=end.y-start.y;
   turns.push({start:start.t,end:end.t,duration,gain,climb:gain/duration,
    sinkTime,coreOffset:distanceTime/duration,speed:speedTime/duration,bank:bankTime/duration});
   start=end;reset();angle=peak=next-circle;
   accumulate(end,b,dt*(1-fraction));
  }else{
   angle=next;peak=Math.max(peak,angle);accumulate(a,b,dt);
  }
 }
 return turns.slice(-2);
}
