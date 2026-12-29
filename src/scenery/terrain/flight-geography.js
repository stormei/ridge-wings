// Convert east/south coordinates in the simulator's fixed tangent plane.
// Keep the selected UTC instant while the sun moves with the observer.
export function observerAt(origin,x,z){
 return {lat:origin.lat-z/111320,lon:origin.lon+x/(111320*Math.cos(origin.lat*Math.PI/180))};
}
export function regionWeight({lat,lon},site,radius,fade){
 const x=(lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180);
 const z=(lat-site.lat)*111320;
 const t=Math.min(1,Math.max(0,(radius+fade-Math.hypot(x,z))/fade));
 return t*t*(3-2*t);
}
