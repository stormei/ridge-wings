// Renderer response, not a change to the atmospheric/thermal cloud budget.
// Fair (0.38) and strong (0.48) get separate authored response anchors.
// Keep clear, weak convection and full overcast endpoints; interpolate without
// jumps so other coverage values and gradual weather changes remain supported.
const RESPONSE=[[0,0],[.12,Math.pow(.12,1.2)],[.38,.28],[.48,.32],[1,1]];
export function nativeCumulusCoverage(coverage){
 const c=Number.isFinite(coverage)?Math.max(0,Math.min(1,coverage)):0;
 for(let i=1;i<RESPONSE.length;i++){
  const [x0,y0]=RESPONSE[i-1],[x1,y1]=RESPONSE[i];
  if(c<=x1)return y0+(y1-y0)*(c-x0)/(x1-x0);
 }
 return 1;
}
