// JSBSim's runtime ground property, NOT the initial-condition property.
// Heights passed here are MSL; scene Y is relative to the departure airport.
export function syncPhysicsGround(fdm,terrainMslM){
 if(!Number.isFinite(terrainMslM))return false;
 fdm.setPropertyValue('position/terrain-elevation-asl-ft',terrainMslM/.3048);
 return true;
}
export function physicsSceneAltitude(fdm,originElevationM){
 const altitude=fdm.getPropertyValue('position/h-sl-ft')*.3048;
 return Number.isFinite(altitude)?altitude-originElevationM:null;
}
