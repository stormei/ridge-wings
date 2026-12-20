// Each ring stays regular for geomorphing, picking and visibility. Probe
// incoming terrain before selecting a bounded, reusable grid topology.
// The finest z18 grid already samples more densely than the regional DEM.
const limits={14:384,15:256,16:288,17:224};
export function alpineSegments(lod,bounds,height){
 const base=lod.baseSegments??lod.segments;
 const limit=limits[lod.zoom];
 if(!limit||base>=limit||lod.name==='focus')return base;
 const {minX,minZ,maxX,maxZ}=bounds;
 const step=Math.min(80,(maxX-minX)/32);
 let steep=0;
 for(let j=1;j<16;j++)for(let i=1;i<16;i++){
  const x=minX+(maxX-minX)*i/16,z=minZ+(maxZ-minZ)*j/16;
  const h=height(x,z);
  const grade=Math.hypot(height(x+step,z)-h,height(x,z+step)-h)/step;
  // A few isolated jumps at a DEM or water edge should not promote a ring.
  if(grade>.65&&++steep>=7)return limit;
 }
 return base;
}
