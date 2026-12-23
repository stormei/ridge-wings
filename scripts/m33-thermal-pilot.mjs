// Headless diagnostic pilot with perfect knowledge of simulated cores.
// Only commands bank and elevator through the normal JSBSim controls.
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(v,b)=>Math.max(-b,Math.min(b,v));
export const successfulClimb=t=>t.turns>=2&&t.energyGain>0&&t.gain>20&&t.meanThermal>1;
export function thermalPilot(weather,air){
 const turns=[];
 let core,orbit,decision=0,previous,until=0,attempts=0;
 function pilot({x,y,z,speed,heading,time,bearing}){
  const dt=previous?time-previous.time:0;
  const delta=previous?wrap(heading-previous.heading):0;
  previous={heading,time};
  if(time>=decision&&time>=until&&(core||attempts<5)){
   decision=time+2;
   const sources=weather.sources({x,y,z},false);
   if(core){
    const found=sources.find(c=>c.id===core.id);
    if(found)core=found;
    else if(!orbit)core=null;
   }
   if(!core&&Math.hypot(x,z)<60000&&!turns.some(successfulClimb)){
    let best=0;
    for(const c of sources){
     const d=Math.hypot(c.x-x,c.z-z);
     if(d>2200||c.ground>y-350||c.top<y+160||Math.abs(wrap(Math.atan2(c.x-x,z-c.z)-bearing))>1.2)continue;
     const centre={x:c.x,y,z:c.z};
     const score=weather.thermal(centre,false)-d/1500;
     if(score>Math.max(best,1.8)){best=score;core=c;}
    }
   }
  }
  let demand=clamp(wrap(bearing-heading),.34);
  if(core){
   const dx=x-core.x,dz=z-core.z,r=Math.hypot(dx,dz);
   const toCore=Math.atan2(-dx,dz);
   if(!orbit&&r<240){
    orbit={time,alt:y,angle:0,thermal:0,sign:wrap(toCore-heading)>=0?1:-1,energy:y+speed**2/19.62};
    attempts++;
   }
   if(orbit){
    const sign=orbit.sign;
    orbit.angle+=sign*delta;
    orbit.thermal+=air().thermal*dt;
    const elapsed=time-orbit.time;
    const tangent=toCore-sign*Math.PI/2+sign*Math.atan((r-135)/100);
    demand=clamp(sign*Math.atan(speed**2/(135*9.81))+.85*wrap(tangent-heading),.76);
    if(orbit.angle>=6*Math.PI||elapsed>150||(elapsed>45&&y<orbit.alt-15)){
     const result={start:orbit.time,seconds:elapsed,turns:orbit.angle/(2*Math.PI),
      gain:y-orbit.alt,energyGain:y+speed**2/19.62-orbit.energy,meanThermal:orbit.thermal/elapsed};
     turns.push(result);console.log('orbit',result);
     orbit=null;core=null;until=time+70;
    }
   }else{
    demand=clamp(wrap(toCore-heading),.55);
    if(r>3200)core=null;
   }
  }
  return {bank:demand,elevatorOffset:orbit?-.13*(1/Math.cos(demand)-1)-.012*(speed-28):0};
 }
 return {pilot,turns};
}
