// A colour batch has one representative mesh in the Babylon reflection
// pass. Never combine visible interior parts with excluded exterior parts.
export function reflectsInMeCockpit(mesh){
 return !!mesh.userData.as33MeReflectionSurface||
  /^(Inner frame|Canopy catch|Canopy surround|Vent \| polished)/.test(mesh.userData.name??'');
}
