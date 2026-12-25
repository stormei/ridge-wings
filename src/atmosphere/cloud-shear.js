// Relative displacement of the crown in east/south metres. The parcel
// model already transports the base. Never apply the mean wind twice.
export function cloudShear(wind,ground,x,z,base,top,radius){
 const depth=top-base;
 if(!(depth>0))return {x:0,z:0};
 const low=wind(Math.max(0,base-ground),base,x,z);
 const high=wind(Math.max(0,top-ground),top,x,z);
 const dx=high.x-low.x,dz=high.z-low.z;
 // A short overturning time, bounded so the crown stays attached.
 const seconds=Math.min(depth/4,140,.48*radius/Math.max(.001,Math.hypot(dx,dz)));
 return {x:dx*seconds,z:dz*seconds};
}
