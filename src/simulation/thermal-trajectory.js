// Transport a signal in metres of accumulated ascent. A parcel keeps its
// place when the wind or climb rate changes. Each line is owned by one
// ground site, never by a viewing direction or a renderer frame.
const unit=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,f)=>a+(b-a)*f;
const spacing=8;

export function riseHistory(depth,initial){
 const samples=new Float32Array(Math.ceil(depth/spacing)+2).fill(initial);
 let index=0,phase=0,current=initial;
 return {
  push(rise,value){
   if(rise>0){
    for(let d=spacing-phase;d<=rise;d+=spacing){
     index=(index+1)%samples.length;
     samples[index]=mix(current,value,d/rise);
    }
    phase=(phase+rise)%spacing;
   }
   current=value;
  },
  at(d){
   if(d<=0)return current;
   if(d<=phase)return mix(current,samples[index],d/phase);
   const age=(Math.min(depth,d)-phase)/spacing;
   const i=(index+samples.length-Math.floor(age))%samples.length;
   return mix(samples[i],samples[(i+samples.length-1)%samples.length],age%1);
  }
 };
}

// Follow successive measurements of the same bent plume. Each segment
// carries its own history, so a new pulse cannot light the whole column.
// Newly observed sites start in equilibrium with the existing packets.
export function arrive(segments,levels,dt,ground){
 let signal=1;
 for(let i=3;i>0;i--){
  const from=levels[i],to=levels[i-1];
  if(!from){
   segments[i]=null;
   if(levels[0]&&levels[0].y-400*i>ground)signal=0;
   continue;
  }
  if(!to){segments[i]=null;signal=0;continue;}
  const input=Math.min(signal,from.rise);
  // A reconnected segment starts empty. Only the first observation
  // can use the equilibrium estimate for an already mature plume.
  const line=segments[i]??=riseHistory(400,segments[i]===null?0:input);
  // The parcel solver uses 80% of packet strength before the cap
  // slowdown. Average endpoint velocities, retaining its minimum.
  const speed=Math.max(.55,.4*(from.lift+to.lift));
  line.push(dt*speed,input);
  signal=line.at(400);
 }
 return Math.min(signal,levels[0]?.rise??0);
}

// Centreline through the current ascending core, including the two
// measured in-cloud sections. Relative shear is the fallback when the
// model has no upper packet. Blend old water back towards the reservoir.
export function cloudGrowth(c,s,dz){
 const path=c.path;
 const h=unit(dz/(c.top-c.base));
 const shearX=s.cloudShear?.x??0,shearZ=s.cloudShear?.z??0;
 const oldX=s.cloudX+h*shearX,oldZ=s.cloudZ+h*shearZ;
 const age=unit((h-.07-.12*c.drying)/.47);
 const old=age*age*(3-2*age);
 const rising=path.water.at(dz);
 const a=dz<400?c:path.middle,b=dz<400?path.middle:path.upper;
 const t=unit((dz-(dz<400?0:400))/400);
 const fresh=(1-h*h)*(1-c.drying);
 return {
  x:mix(oldX,mix(a.x,b.x,t),fresh),
  z:mix(oldZ,mix(a.z,b.z,t),fresh),
  water:mix(rising,c.stored,old*.72),
  rising
 };
}

export function cloudPath(c,s,levels,previous,dt){
 const cap=levels[0];
 const speed=Math.max(.55,.8*(cap?.lift??0));
 const water=previous??riseHistory(1600,c.feed);
 water.push(dt*speed,c.feed);
 const point=(k,dz)=>{
  const h=unit(dz/(c.top-c.base));
  const x=c.x+h*(s.cloudShear?.x??0),z=c.z+h*(s.cloudShear?.z??0);
  const p=levels[k];
  if(!p)return {x,z};
  // Avoid pulling disconnected high remnants into the rising shaft.
  const dx=p.x-x,dzOffset=p.z-z;
  const follow=p.rise*Math.min(1,.72*s.cloudRadius/Math.max(1,Math.hypot(dx,dzOffset)));
  return {x:x+dx*follow,z:z+dzOffset*follow};
 };
 return {water,middle:point(4,400),upper:point(5,800)};
}
