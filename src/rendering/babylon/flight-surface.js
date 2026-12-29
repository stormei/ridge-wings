// Imported flight surfaces and older model descriptors share the same
// metallic-roughness shader and depth eligibility checks.
export function isFlightPBR(material){
 return material?.surface==='pbr'||material?.surface==='coated'||!!material?.isMeshStandardMaterial;
}
