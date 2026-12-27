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
function overlap(dx,dz,u,v,wind2,transit,width2){
 if(!wind2)return Math.exp(-.5*(dx*dx+dz*dz)/width2);
 const along=dx*u+dz*v,cross=dx*v-dz*u;
 const along2=width2+wind2*(.25*transit)**2;
 return Math.exp(-.5*(along*along/along2+cross*cross/width2)/wind2);
}

export function parcelTransport(trace,air,time,dt,old){
 const layers=trace.slice(0,4).map((core,i)=>layerWind(core,air,time,old?.layers[i]));
 const terrain=air.airSurface?.();
 const segments=old?.segments??[];
 let centre;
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
   centre=null;
   transport.influx=0;
   return state;
  }
  const u=(lower.u+upper.u)*.5,v=(lower.v+upper.v)*.5;
  const width2=from.radius**2+to.radius**2;
  const predicted=depth/Math.max(.55,.4*(from.lift+to.lift));
  // A broadened or pulsing core has a different peak lift from its
  // transport speed. Constrain the transit time by the observed tilt
  // along the wind. In calm air only the measured rise rate matters.
  const variance=(.25*predicted)**2;
  const along=(to.x-from.x)*u+(to.z-from.z)*v;
  const wind2=u*u+v*v;
  const correction=(along-wind2*predicted)*variance/(width2+wind2*variance);
  const transit=predicted+Math.max(-.25*predicted,Math.min(.25*predicted,correction));
  const speed=depth/transit,rise=dt*speed;
  const input=Math.min(transport.influx,from.rise);
  // Carry the previous intersection into the next layer. Resetting
  // to the measured centre here would erase cumulative wind drift.
  const entry=centre??from;
  const seg=segments[i]??=section(state,entry,u,v,speed,old?0:input);
  const x=seg.x(rise,dt,entry.x,u),z=seg.z(rise,dt,entry.z,v);
  const match=overlap(x-to.x,z-to.z,u,v,wind2,transit,width2);
  seg.supply.push(rise,input);
  transport.influx=Math.min(to.rise,seg.supply.at(depth)*match);
  // Product of two radial profiles. Pin to the observed core when
  // the wind prediction has little support there.
  const fraction=match*to.radius**2/width2;
  centre={x:mix(to.x,x,fraction),z:mix(to.z,z,fraction),match};
  if(i===1)transport.arrival=centre;
  const arriving={pressure:state.pressure};
  for(const key of ['temperature','water','liquid']){
   seg[key].push(rise,state[key]);
   arriving[key]=seg[key].at(depth);
  }
  return arriving;
 }
}
