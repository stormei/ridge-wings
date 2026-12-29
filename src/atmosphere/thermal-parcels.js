import {weatherKernel,equilibrate} from './weather-wasm.js';
const releaseProfiles={
 isolated:{charge:125,envelope:125,limit:12},
 pulsed:{charge:55,envelope:200,limit:18},
 sustained:{charge:38,envelope:265,limit:24}
};

// Bounded, fixed-step heat reservoir and buoyant packets. New regions are
// equilibrated under current weather; this is not reconstructed weather history.
export function advanceThermalSite(state,time,{target,capacity=240,ground,top,base=Infinity,wind,preset,variation=1,velocityScale=1,regime='pulsed'}){
 const profile=releaseProfiles[regime];
 if(!state&&preset){
  if(typeof window!=='undefined'&&!weatherKernel.current)void weatherKernel.load();
  const initial=equilibrate(time,target,capacity,ground,top,base,preset,variation,velocityScale,profile);
  if(initial)return initial;
 }
 if(!state)state={time:time-900,heat:0,charge:0,serial:0,parcels:[],cloud:{amount:0,x:0,z:0,top:ground}};
 // A long-inactive region is explicitly re-equilibrated, never caught up forever.
 if(time-state.time>1200)return advanceThermalSite(null,time,{target,capacity,ground,top,base,wind,preset,variation,velocityScale,regime});
 while(state.time+10<=time){
  state.time+=10;
  state.heat+=(target-state.heat)*(1-Math.exp(-10/capacity));
  state.charge+=Math.max(0,state.heat-.12)*10;
  const threshold=profile.charge/variation;
  if(state.charge>=threshold&&top>ground+280){
   state.charge-=threshold;
   const id=state.serial++;
   // Deterministic release-to-release variability, not frame-random gusts.
   const pulse=.9+.1*Math.sin(id*2.399+variation*4.1);
   state.parcels.push({id,x:0,z:0,y:ground+40,ground,age:0,strength:3.8*state.heat*pulse*velocityScale,top,envelope:profile.envelope});
  }
  state.charge=Math.min(state.charge,threshold);
  for(const p of state.parcels){
   const velocity=wind(Math.max(0,p.y-ground),p.x,p.z);
   p.x+=velocity.x*10;p.z+=velocity.z*10;
   const depth=Math.max(280,p.top-(p.ground??ground));
   const fraction=Math.max(0,Math.min(1,(p.y-(p.ground??ground))/depth));
   // Entrainment weakens the packet as it rises; buoyant rise slows near
   // its neutral ceiling. A small overshoot is retained, then the packet dies.
   p.dilution=1/(1+.35*fraction);
   const ceiling=1-.65*Math.max(0,Math.min(1,(fraction-.65)/.35));
   p.vx=velocity.x;p.vz=velocity.z;p.vy=Math.max(.55,p.strength*.8*p.dilution*ceiling);
   p.y+=p.vy*10;p.age+=10;
  }
  state.parcels=state.parcels.filter(p=>p.age<900&&p.y<p.top+220).slice(-profile.limit);
  const cap=base===null?null:parcelSlice(state,base),cloud=state.cloud;
  const supply=cap&&cap.top>=base?Math.min(.85,cap.strength/4.5):0;
  // Retain one interval for smooth presentation between parcel ticks.
  // Vertical build-up needs sustained condensation. The remnant loses
  // depth before the last visible condensate evaporates.
  cloud.previous={amount:cloud.amount,x:cloud.x,z:cloud.z,top:cloud.top,
   depth:cloud.depth??0,supply:cloud.supply??0};
  const targetDepth=Math.min(1,supply/.45);
  const depth=cloud.depth??0;
  cloud.depth=depth+(targetDepth-depth)*-Math.expm1(-10/(targetDepth>depth?65:95));
  const response=1-Math.exp(-10/(supply>cloud.amount?45:150));
  const newCloud=cloud.amount<.015;
  cloud.amount+=(supply-cloud.amount)*response;
  cloud.supply=supply;
  if(supply>.01){
   const follow=newCloud?1:.2;
   cloud.x+=(cap.x-cloud.x)*follow;cloud.z+=(cap.z-cloud.z)*follow;cloud.top=cap.top;
  }
  else if(cloud.amount>.001){const w=wind(Math.max(0,(base??cloud.base??ground)-ground),cloud.x,cloud.z);cloud.x+=w.x*10;cloud.z+=w.z*10;}
 }
 return state;
}

export function parcelSlice(state,y,time=state.time){
 const dt=Math.max(0,Math.min(10,time-state.time));
 let strength=0,envelopeSum=0,x=0,z=0,top=0;
 for(const p of state.parcels){
  const envelope=Math.exp(-.5*((y-p.y-(p.vy??0)*dt)/(p.envelope??220))**2);
  const fade=Math.min(1,p.age/40)*Math.min(1,(900-p.age)/180);
  const weight=p.strength*(p.dilution??1)*envelope*fade;
  envelopeSum+=envelope;
  strength+=weight;x+=(p.x+(p.vx??0)*dt)*weight;z+=(p.z+(p.vz??0)*dt)*weight;top+=p.top*weight;
 }
 // Packets are samples of one plume, not independent superposed air masses.
 // Normalize overlap without boosting sparse/decaying packets. Otherwise the
 // release cadence alone drives mature cores into the global strength cap.
 return strength>.001?{strength:Math.min(6,strength/Math.max(1,envelopeSum)),x:x/strength,z:z/strength,top:top/strength}:null;
}

// One parcel interval of visual latency. Never feed the interpolated
// cloud back into surface heating or into the wing samples.
export function cloudSlice(state,time,base){
 const b=state.cloud,a=b.previous??b;
 const t=Math.max(0,Math.min(1,(time-state.time)/10));
 const mix=(x,y)=>x+(y-x)*t;
 const amount=mix(a.amount,b.amount);
 if(amount<=.015)return null;
 // A new cloud must form at condensation, not travel from the surface.
 const origin=a.amount<=.001?b:a;
 const depth=mix(a.depth??0,b.depth??0);
 const top=Math.max(base,mix(origin.top,b.top));
 return {x:mix(origin.x,b.x),z:mix(origin.z,b.z),amount,supply:mix(a.supply??0,b.supply??0),
  strength:amount*4.5,top,cloudTop:base+(top-base)*(.32+.68*depth)};
}
