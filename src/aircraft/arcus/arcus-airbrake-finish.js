import {refreshAircraftNormals} from '../aircraft-mesh-details.js';
// Runtime repair confined to the narrow airbrake lids. The exported cap normals
// give millimetre bevels the same influence as the broad top face, producing
// false dents. Accumulate area-weighted face normals.
// Preserve positions, indices, UVs, triangle count and every other part's normals.
// Run before the wing-flex helper captures its neutral geometry.
export function repairArcusAirbrakeNormals(mesh){
 if(!/^AIRBRAKE_[LR]_CAP$/.test(mesh.name)||!mesh.geometry.index)return false;
 refreshAircraftNormals(mesh.geometry);
 mesh.userData.arcusCapNormals='area-weighted';
 return true;
}
