// Reduced-order surface-water driver, not CFD. Aircraft axes are right/up/forward.
// Direction uses measured aerodynamic alpha/beta, not camera orientation.
export function canopyRainAirflow(target,tas,alpha,beta){
 tas=Number.isFinite(tas)?Math.max(0,tas):0;
 alpha=Number.isFinite(alpha)?alpha:0;beta=Number.isFinite(beta)?beta:0;
 return target.set(-tas*Math.sin(beta),tas*Math.sin(alpha)*Math.cos(beta),-tas*Math.cos(alpha)*Math.cos(beta));
}
