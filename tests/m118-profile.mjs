// Preset wind sampled through the reference solver and the optimized path.
export function fixtureWind(drift){
 const preset={surface:2.1,speed:7.5,veer:12,upper:1.25,drift};
 const smooth=v=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t);};
 function wind(h){
  const layer=smooth(h/1800),a=2.1+12*layer*Math.PI/180;
  const speed=7.5*(.42+(1-.42)*smooth(h/220))*(1+.25*layer);
  let x=Math.sin(a)*speed,z=-Math.cos(a)*speed;
  if(drift){const f=Math.exp((150-h)/500);x+=drift.x*f;z+=drift.z*f;}
  return {x,z};
 }
 return {preset,wind};
}
