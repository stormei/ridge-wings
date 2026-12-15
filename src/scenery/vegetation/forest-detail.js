// Distances at the reference projected height. The packer and both sides
// of each GPU dissolve must agree on the per-tree interval.
export const NEAR = {start: 104, spread: 36, width: 42};
export const MIDDLE = {start: 544, spread: 112, width: 118};
export const SHIFT = 37.23;
export const MID_LIMIT = MIDDLE.start + MIDDLE.spread + MIDDLE.width;
export function phaseShader(band) {
  return `smoothstep(${band.start}.+shift*${band.spread}.,${band.start+band.width}.+shift*${band.spread}.,effective)`;
}

// Include a reserve in actual metres for motion during a multi-frame pack.
// Use the same float product as GLSL before fract, including at wraparound.
export function detailMask(d, multiplier, seed, reserve) {
  const n = Math.fround(seed * SHIFT);
  const shift = n - Math.floor(n);
  const near = (NEAR.start + NEAR.spread * shift) * multiplier;
  const mid = (MIDDLE.start + MIDDLE.spread * shift) * multiplier;
  const lo = d - reserve, hi = d + reserve;
  return (lo < near + NEAR.width * multiplier ? 1 : 0)
    | (hi > near && lo < mid + MIDDLE.width * multiplier ? 2 : 0)
    | (hi > mid ? 4 : 0);
}
