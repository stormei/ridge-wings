// A broad-sky approximation, independent of the observer and aircraft attitude.
// Reuses caller-owned vectors; no allocations or additional render passes.
export function exteriorSkyDirection(target, worldUp, sunDirection) {
  return target.copy(worldUp).multiplyScalar(.85).addScaledVector(sunDirection,.15).normalize();
}
