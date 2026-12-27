// M66. Work in the same local east/south frame as the air solver. Carry
// parcel properties through 400 m of accumulated rise per section. The
// packet solver still owns lift and the observed centres at each height.
import {riseHistory} from './thermal-trajectory.js';

const depth=400;
const mix=(a,b,f)=>a+(b-a)*f;

function layerWind(core,air,time,previous){
 // Use the local mean motion before instantaneous gusts. Keep the sign
 // of southward drift. Stagger the expensive terrain queries by site.
 if(!core)return;
 if(previous&&core.y===previous.y&&time<previous.until&&Math.hypot(core.x-previous.x,core.z-previous.z)<60)return previous;
 const flow=air.ridgeAt(core);
 if(!Number.isFinite(flow?.w?.x)||!Number.isFinite(flow.w.z)||flow.ground===null)return;
 return {x:core.x,y:core.y,z:core.z,u:flow.w.x,v:flow.w.z,
  until:time+7+Math.abs((core.x*.013+core.z*.017)%3)};
}

function axis(origin,velocity,transit){
 // A mature site starts in equilibrium. Seed the history with the
 // displacement at each age, so it does not jump after one transit.
 const line=riseHistory(depth,origin+velocity*transit);
 line.push(depth,origin);
 let integral=0;
 return (rise,dt,x,v)=>{
  integral+=v*dt;
  line.push(rise,x-integral);
  return line.at(depth)+integral;
 };
}

function section(state,from,u,v,speed,supply){
 return {x:axis(from.x,u,depth/speed),z:axis(from.z,v,depth/speed),
  temperature:riseHistory(depth,state.temperature),water:riseHistory(depth,state.water),
  liquid:riseHistory(depth,state.liquid),supply:riseHistory(depth,supply)};
}

// The mean core can move considerably more than its width downwind.
// Allow uncertainty in transit time along the wind, not across it.
function overlap(dx,dz,u,v,transit,width){
 const speed=Math.hypot(u,v);
 const along=speed?(dx*u+dz*v)/speed:0;
 const cross=speed?(dx*v-dz*u)/speed:Math.hypot(dx,dz);
 return Math.exp(-.5*((along/Math.hypot(width,.25*speed*transit))**2+(cross/width)**2));
}

export function parcelTransport(trace,air,time,dt,old){
 const layers=trace.slice(0,4).map((core,i)=>layerWind(core,air,time,old?.layers[i]));
 const terrain=air.airSurface?.();
 const segments=old?.segments??[];
 const transport={history:{layers,segments},influx:1,arrival:null,cross};
 return transport;

 function cross(i,state){
  const from=trace[i],to=trace[i-1],lower=layers[i],upper=layers[i-1];
  // The two endpoints can both clear terrain while a ridge separates
  // them. Use the atmospheric relief, never the contact mesh.
  let blocked=!from||!to||!lower||!upper;
  if(!blocked&&terrain){
   const h=terrain.atmosphereMsl((from.x+to.x)*.5,(from.z+to.z)*.5);
   blocked=!Number.isFinite(h)||terrain.frame.toSceneY(h)+10>=(from.y+to.y)*.5;
  }
  if(blocked){
   segments[i]=null;
   transport.influx=0;
   return state;
  }
  const u=(lower.u+upper.u)*.5,v=(lower.v+upper.v)*.5;
  const speed=Math.max(.55,.4*(from.lift+to.lift)),rise=dt*speed;
  const input=Math.min(transport.influx,from.rise);
  const seg=segments[i]??=section(state,from,u,v,speed,old?0:input);
  const x=seg.x(rise,dt,from.x,u),z=seg.z(rise,dt,from.z,v);
  const width=Math.hypot(from.radius,to.radius);
  const match=overlap(x-to.x,z-to.z,u,v,depth/speed,width);
  seg.supply.push(rise,input);
  transport.influx=Math.min(to.rise,seg.supply.at(depth)*match);
  // Product of two radial profiles. Pin to the observed core when
  // the wind prediction has little support there.
  const fraction=match*(to.radius/width)**2;
  if(i===1)transport.arrival={x:mix(to.x,x,fraction),z:mix(to.z,z,fraction),match};
  const arriving={pressure:state.pressure};
  for(const key of ['temperature','water','liquid']){
   seg[key].push(rise,state[key]);
   arriving[key]=seg[key].at(depth);
  }
  return arriving;
 }
}
