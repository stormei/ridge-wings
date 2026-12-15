// Runtime repair confined to the narrow airbrake lids. The exported cap normals
// give millimetre bevels the same influence as the broad top face, producing
// false dents. Three's indexed normal calculation weights faces by their area.
// Preserve positions, indices, UVs, triangle count and every other part's normals.
// Run before the wing-flex helper captures its neutral geometry.
export function repairArcusAirbrakeNormals(mesh){
 if(!/^AIRBRAKE_[LR]_CAP$/.test(mesh.name)||!mesh.geometry.index)return false;
 mesh.geometry.setAttribute('normal',mesh.geometry.attributes.normal.clone());
 mesh.geometry.computeVertexNormals();
 mesh.userData.arcusCapNormals='area-weighted';
 return true;
}
