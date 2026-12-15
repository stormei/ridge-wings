// Original reduced-order cross-section; not copied from another simulator.
// Each displaced Gaussian core has its own area-normalized return flow.
// Thus asymmetry/pulsing cannot add a spurious net vertical volume flux.
export function thermalCore(along,cross,phase=0,gradient){
 const shoulder=.16+.06*Math.sin(phase);
 const offsetX=.48*Math.cos(phase*.37),offsetZ=.38*Math.sin(phase*.53);
 const sideX=along-offsetX,sideZ=cross-offsetZ;
 const main=along*along+cross*cross,side=sideX*sideX+sideZ*sideZ;
 const mainLift=Math.exp(-main/2),mainSink=Math.exp(-main/13)/6.5;
 const sideLift=Math.exp(-side/2),sideSink=Math.exp(-side/13)/6.5;
 if(gradient){
  const a=(1-shoulder)*(-mainLift+2/13*mainSink),b=shoulder*(-sideLift+2/13*sideSink);
  gradient.along=a*along+b*sideX;gradient.cross=a*cross+b*sideZ;
 }
 return (1-shoulder)*(mainLift-mainSink)+shoulder*(sideLift-sideSink);
}
