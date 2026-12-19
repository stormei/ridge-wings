// WGS84 angles in degrees. Preserve the regional raster projection used to
// bake Bjorli assets. Heights are simulation MSL metres, never ellipsoidal.
const metresPerDegree=111320;
export function createLocalFrame({lat,lon,elevationM}){
 if(![lat,lon,elevationM].every(Number.isFinite)||Math.abs(lat)>=90||Math.abs(lon)>180)
  throw new RangeError('Expected a nonpolar regional origin with MSL elevation');
 const eastScale=metresPerDegree*Math.cos(lat*Math.PI/180);
 return {
  toLocal(latitude,longitude){
   return {x:(longitude-lon)*eastScale,z:(lat-latitude)*metresPerDegree};
  },
  toGeographic(x,z){
   return {lat:lat-z/metresPerDegree,lon:lon+x/eastScale};
  },
  toSceneY(mslM){return Number.isFinite(mslM)?mslM-elevationM:null;},
  toMsl(y){return Number.isFinite(y)?y+elevationM:null;}
 };
}

// Subtract the view origin in double precision before optional float32
// conversion. Never rebase the simulation state or a physics query.
export function relativePosition(position,origin){
 return {x:position.x-origin.x,y:position.y-origin.y,z:position.z-origin.z};
}
