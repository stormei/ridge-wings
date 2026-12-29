// Reuse existing foreground lights: no new shadow maps or render passes.
// Arcus panel faces point aft (-Z). Skylight must arrive from the pilot side
// of those faces, rather than illuminating the backs of the dashboards.
export function arcusCockpitLighting(cockpit,base){
 if(!cockpit)return base;
 // Keep shade readable through directional sky and a nearby canopy bounce,
 // while reducing the uniform ambient pedestal that flattened the surfaces.
 return {...base,fill:.085,bounce:.085,ambient:.20,diffuse:.20,sky:2.15,canopyBounce:.78};
}
export function arcusSkyDirection(target,worldUp,aircraftQuaternion){
 return target.set(0,.65,-1).applyRotationQuaternionInPlace(aircraftQuaternion).addInPlaceFromFloats(worldUp.x*.85,worldUp.y*.85,worldUp.z*.85).normalize();
}
