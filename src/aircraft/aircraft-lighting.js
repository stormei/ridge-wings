// A broad-sky approximation, independent of the observer and aircraft attitude.
// Reuses caller-owned vectors; no allocations or additional render passes.
export function exteriorSkyDirection(target, worldUp, sunDirection) {
  return target.set(worldUp.x*.85+sunDirection.x*.15,worldUp.y*.85+sunDirection.y*.15,worldUp.z*.85+sunDirection.z*.15).normalize();
}
