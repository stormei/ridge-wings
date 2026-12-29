export const shelterCentre={x:-25,z:25};
export const AIRFIELD_FRAME={x:230.8,z:233.1,angle:2.602};
export function airfieldPoint(x,z){const a=AIRFIELD_FRAME.angle;return {x:AIRFIELD_FRAME.x+Math.cos(a)*x+Math.sin(a)*z,z:AIRFIELD_FRAME.z-Math.sin(a)*x+Math.cos(a)*z};}
export function bjorliApronTerrainHeight(x,z,height){
 const dx=x-AIRFIELD_FRAME.x,dz=z-AIRFIELD_FRAME.z,c=Math.cos(AIRFIELD_FRAME.angle),s=Math.sin(AIRFIELD_FRAME.angle),lx=c*dx-s*dz,lz=s*dx+c*dz;
 const outside=Math.max(-46-lx,lx-41,-10-lz,lz-81,0),t=Math.min(1,outside/12),blend=t*t*(3-2*t);
 return height*blend;
}
export function isBjorliApronArea(x,z){
 const dx=x-AIRFIELD_FRAME.x,dz=z-AIRFIELD_FRAME.z,c=Math.cos(AIRFIELD_FRAME.angle),s=Math.sin(AIRFIELD_FRAME.angle),lx=c*dx-s*dz,lz=s*dx+c*dz;
 return lx>-49&&lx<35&&lz>-12&&lz<89;
}

// Approximate apron outline in the club frame. Keep the trailer bays and
// flare the clubhouse side out towards the threshold.
export function apronSides(z){
 const turn=Math.max(0,Math.min(1,(z-41)/25));
 const bay=Math.max(0,Math.min(1,(z-26)/8));
 return [-31-15*turn**3,26-9*bay*bay*(3-2*bay)];
}
