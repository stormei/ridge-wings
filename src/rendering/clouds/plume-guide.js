// Render-only condensation. The local frame is east/south in metres.
// Accumulate plumes into the existing RGBA8 guide at the weather cadence.
// R and G store transported and basal moisture. B stores the local ceiling
// as a fraction of the forecast depth. A stores incoming moisture.
export function writePlumes(bytes,size,span,minX,minZ,source,amount,fraction,radius,aspect,ca,sa){
 const scale=size/span,x=(source.x-minX)*scale,z=(source.z-minZ)*scale;
 const dx=(source.cloudShear?.x??0)*scale,dz=(source.cloudShear?.z??0)*scale;
 const feed=Math.max(0,Math.min(1,source.cloudSupply??amount));
 // Stable source identity. Never seed from camera coordinates or time.
 let seed=Math.floor((source.cloudLobe??.5)*4294967295);
 function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 }
 // Vary the balance between a broad shelf and a compact, displaced
 // turret. Keep the basal maximum over the source and let an adjacent
 // updraft carry the tallest crown when the core is shallow.
 const count=4+Math.floor(random()*5);
 const profile=random(),side=random()<.5?-1:1;
 const coreHeight=.53+.47*profile;
 const spread=.77-.24*profile+.09*(random()-.5);
 const tilt=.12+.38*random();
 const shoulder=.41+.30*random();
 const r=radius*scale;
 for(let k=0;k<count;k++){
  const along=k===0?0:k===1?side*shoulder:(random()-.5)*1.65;
  const across=k===0?0:(random()-.5)*(k===1 ? .62:1.42);
  const width=r*(k===0?spread:k===1 ? .36+.21*random():.22+.34*random()),length=width*aspect;
  // Keep the roots of small turrets inside the shared condensation
  // shelf. Preserve the seed, wind shear and asymmetry of the crown.
  const reach=.73*spread+.54*width/r;
  const scaleToShelf=Math.min(1,reach/Math.max(.001,Math.hypot(along,across)));
  const px=x+r*scaleToShelf*(ca*along*aspect-sa*across);
  const pz=z+r*scaleToShelf*(sa*along*aspect+ca*across);
  const height=k===0?coreHeight:k===1 ? .96-.41*profile:.25+.64*random();
  const leanX=dx*height+r*((random()-.5)*.32+ca*side*tilt*height);
  const leanZ=dz*height+r*((random()-.5)*.32+sa*side*tilt*height);
  const strength=k===0?1:k===1 ? .86:.47+.44*random();
  const left=Math.max(0,Math.floor(px+Math.min(0,leanX)-length));
  const right=Math.min(size-1,Math.ceil(px+Math.max(0,leanX)+length));
  const top=Math.max(0,Math.floor(pz+Math.min(0,leanZ)-length));
  const bottom=Math.min(size-1,Math.ceil(pz+Math.max(0,leanZ)+length));
  // Transform the wind once per plume, then reuse the basal coordinates.
  const invL=1/length,invW=1/width;
  const alongWind=(leanX*ca+leanZ*sa)*invL,crossWind=(leanZ*ca-leanX*sa)*invW;
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
   const a=i+.5-px,b=j+.5-pz;
   const u=(a*ca+b*sa)*invL,v=(b*ca-a*sa)*invW;
   const s=u-alongWind,t=v-crossWind;
   const root=Math.max(0,1-u*u-v*v);
   const base=root*(1+.30*(1-root))*strength;
   const crown=Math.max(0,1-1.35*(s*s+t*t))*strength;
   if(!(base+crown))continue;
   const index=4*(j*size+i);
   // Optical union avoids seams at plume ownership changes.
   bytes[index]+=Math.round((255-bytes[index])*amount*crown);
   bytes[index+1]+=Math.round((255-bytes[index+1])*amount*base);
   // A vanishing fringe must not abruptly raise a neighbouring roof.
   const support=Math.min(1,5*Math.max(base,crown));
   bytes[index+2]=Math.max(bytes[index+2],Math.round(255*fraction*height*(.58+.42*crown)*support));
   bytes[index+3]+=Math.round((255-bytes[index+3])*feed*base);
  }
 }
}

// Only condition the visible moisture at weather updates. Never feed a
// visual tail back into the lift field or report it as fresh supply.
export function createPlumeTransition(){
 let last=null;
 return function transition(sources,focus,time){
  if(!sources||!Number.isFinite(time)){last=null;return sources;}
  const dt=last?time-last.time:0;
  const continuous=last&&dt>0&&dt<2.5&&Math.hypot(focus.x-last.x,focus.z-last.z)<1000;
  const cells=new Map(),result=[];
  for(const s of sources){
   if(s.id==null||!Number.isFinite(s.cloud)){result.push(s);continue;}
   const previous=continuous&&last.cells.get(s.id);
   // Stagger the attack of simultaneously discovered sites. Follow
   // ordinary slow changes exactly and bound only abrupt increases.
   const limit=continuous?(previous?.cloud??0)+dt*(.38+.38*(s.cloudLobe??.5)):1;
   const cell=s.cloud>limit?{...s,cloud:limit,cloudSupply:Math.min(s.cloudSupply??limit,limit)}:s;
   cells.set(s.id,cell);
   result.push(cell);
  }
  if(continuous)for(const [id,s] of last.cells){
   if(cells.has(id))continue;
   const cloud=s.cloud-dt*.72;
   if(cloud<.015)continue;
   const tail={...s,cloud,cloudSupply:0};
   cells.set(id,tail);
   result.push(tail);
  }
  last={time,x:focus.x,z:focus.z,cells};
  return result;
 };
}
