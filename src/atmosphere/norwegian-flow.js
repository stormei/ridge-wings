// ENLB study area. See docs/m29-validation.md for the observation split.
// East/south response to high terrain wind. Coefficients map a summit
// vector into each valley floor frame before local shelter and gusts.
const stations=[
 [62.2667,8.2,579,.1201,-.0418,.1785,-.0037],
 [62.0833,9.1167,638,.0916,-.0211,.1338,.1893],
 [62.6,9.6667,606,.2205,-.0237,-.0282,.0425]
].map(([lat,lon,msl,xx,xz,zx,zz])=>({
 x:(lon-8.245278)*111320*Math.cos(62.235*Math.PI/180),z:(62.235-lat)*111320,
 msl,xx,xz,zx,zz
}));
function ramp(t){return t<=0?0:t>=1?1:t*t*(3-2*t);}

export function stationChannel(x,z,msl,agl,summit,background){
 if(agl>=800)return null;
 for(const s of stations){
  const d2=(x-s.x)**2+(z-s.z)**2;
  if(d2>=144e6)continue;
  const weight=(1-ramp((Math.sqrt(d2)-1000)/11000))*(1-ramp((Math.abs(msl-s.msl)-80)/320))*
   (1-ramp((agl-10)/790))*ramp((Math.hypot(summit.x,summit.z)-3)/2);
  if(!weight)return null;
  const friction=.48+.52*ramp(agl/10);
  return {weight,x:friction*(summit.x*s.xx+summit.z*s.zx)-background.x,
   z:friction*(summit.x*s.xz+summit.z*s.zz)-background.z};
 }
 return null;
}

// Relax the inverse-width penalty in mature cores. The taper at the
// inversion and the compensating sink still apply to the entire core.
export function upperCoreFactor(y,cap){
 return 1+.85*ramp((y/cap-.49)/.095);
}

// Broader middle section for the wider contest turns. Reduce peak speed
// while spreading the lift, then blend back to the upper-level fit.
export function coreSpread(y,cap,upper){
 return upper>1?(upper-1)*(1-ramp((y/cap-.60)/.10)):0;
}

// Restrict the horizontal burst contribution close to the surface using
// the Bjorli strong-lee gust envelope. Station gusts cannot set vertical
// rotor velocity. The two components together share this horizontal budget.
export function leeGustScale(agl,rotor,east,north){
 if(!(rotor>0)||agl>=300)return 1;
 const magnitude=Math.hypot(east,north);
 if(!magnitude)return 1;
 const weight=ramp(rotor/.5)*(1-ramp((agl-30)/270));
 return 1-weight*(1-2.8*Math.tanh(magnitude/2.8)/magnitude);
}
