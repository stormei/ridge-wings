// Rationalize A - sqrt(B)/2 in Takram's cube-sphere mapping. Near a face
// centre both terms approach 1.5: float32 subtraction quantizes the weather
// coordinates into strips (or produces a negative square root).
// A² - B/4 = 6*m.x², so this preserves the mapping without cancellation.
export function stabilizeCloudCoordinates(shader){
 const original='sqrt(1.5 + m2.x - m2.y - 0.5 * sqrt(-24.0 * m2.x + q2)) * (m.x > 0.0 ? 1.0 : -1.0)';
 if(!shader.includes(original))throw new Error('Cloud coordinate shader changed: review precision patch');
 return shader.replace(original,'m.x * sqrt(6.0 / (1.5 + m2.x - m2.y + 0.5 * sqrt(max(0.0, -24.0 * m2.x + q2))))');
}

// The default local scene uses the atmosphere sphere, not WGS84 ECEF.
// Takram's CPU cameraHeight is nevertheless ellipsoidal. Use the SAME corrected
// ray origin/radius as the fragment intersections, including reflection views.
export function alignCloudCameraHeight(shader){
 const anchor='uniform float cameraHeight;';
 if(shader.split(anchor).length!==2)throw new Error('Cloud camera height anchor changed');
 return shader.replace(anchor,`// Height in the ray marcher's spherical coordinate system.
#define cameraHeight (length(vCameraPosition + altitudeCorrection) - bottomRadius)`);
}
