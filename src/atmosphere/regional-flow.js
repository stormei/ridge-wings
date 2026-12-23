// Reduced-order ENLB flow in east/south coordinates. Tunable quantities
// are simulation parameters, not measurements of individual Norwegian valleys.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function ramp(t){t=clamp(t,0,1);return t*t*(3-2*t);}

// A local Hessian identifies the valley normal. Confirm opposing walls
// and follow the longitudinal grade over several km, not the nearest bank.
export function valleyFlow(x,z,ground,height){
 const d=1600;
 const e=height(x+d,z),w=height(x-d,z),s=height(x,z+d),n=height(x,z-d);
 const xx=e+w-2*ground,zz=s+n-2*ground;
 const xy=(height(x+d,z+d)+height(x-d,z-d)-height(x+d,z-d)-height(x-d,z+d))*.25;
 const contrast=Math.hypot(xx-zz,2*xy);
 if(!(contrast>50))return null;
 const angle=.5*Math.atan2(2*xy,xx-zz),nx=Math.cos(angle),nz=Math.sin(angle);
 const wall=Math.min(height(x+d*nx,z+d*nz),height(x-d*nx,z-d*nz))-ground;
 if(!(wall>45))return null;
 const tx=-nz,tz=nx;
 const grade=(height(x+tx*2400,z+tz*2400)-height(x-tx*2400,z-tz*2400))/4800;
 if(!Number.isFinite(grade))return null;
 return {nx,nz,tx,tz,grade:Math.tanh(grade*85),strength:ramp((wall-45)/310)*ramp((contrast-50)/420)};
}

export function channelWind(valley,wind,agl,heating,sunY,gx,gz){
 const night=1-ramp((sunY+.12)/.16);
 const drain=night*1.6*Math.exp(-agl/145)*Math.min(1,Math.hypot(gx,gz)*5);
 const slope=Math.max(.001,Math.hypot(gx,gz));
 let x=-drain*gx/slope,z=-drain*gz/slope;
 if(valley){
  const {nx,nz,tx,tz,grade,strength}=valley;
  const layer=strength*Math.exp(-agl/540)*(1-ramp((agl-850)/500));
  const along=layer*grade*(3.6*ramp(heating)-2.3*night*Math.exp(-agl/260));
  const across=layer*.45*(nx*wind.x+nz*wind.z);
  x+=tx*along-nx*across;z+=tz*along-nz*across;
 }
 return {x,z};
}

// One world-anchored circulation for parcel production, compensating
// downdraughts and cloud orientation. No camera-relative rows of clouds.
export function streetFlow(x,z,lower,upper,depth,heating){
 const speed=Math.hypot(upper.x,upper.z);
 if(speed<3||heating<.2||depth<=0)return null;
 const ux=upper.x/speed,uz=upper.z/speed;
 const shear=speed-lower.x*ux-lower.z*uz;
 const turning=Math.abs(lower.x*uz-lower.z*ux);
 const organization=ramp((speed-4)/7)*ramp((shear-.55)/2)*ramp((heating-.2)/.45)*(1-ramp((turning-2)/4));
 if(!organization)return null;
 const spacing=clamp(depth*2.1,1800,6400);
 const phase=2*Math.PI*(x*uz-z*ux)/spacing+.65*Math.sin((x*ux+z*uz)/3500);
 return {band:organization*Math.cos(phase),organization,spacing,angle:Math.atan2(uz,ux)};
}

// Sample the actual upstream relief at the scale of an alpine massif.
// Broad lift reaches higher than the sharp, near-ground slope response.
export function massifLift(p,height,w,agl,local,ridge){
 const speed=Math.hypot(w.x,w.z);
 if(speed<.5||!ridge)return local;
 const dx=1450*w.x/speed,dz=1450*w.z/speed;
 const slope=(height(p.x+dx,p.z+dz)-height(p.x-dx,p.z-dz))/2900;
 if(!Number.isFinite(slope))return local;
 const broad=clamp(slope*speed*.88*ridge,-4.5,5.5)*Math.exp(-agl/1000);
 return local+(broad-local)*.7*ramp(agl/850);
}
