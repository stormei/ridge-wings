// Slope bias grows with the projected pixel footprint. At soaring height
// it can pull even a flat submerged bed through the water. Clipmap holes
// already separate the rings, so keep only the depth-unit tie breaker.
export function terrainDepth(offset,regionalWater){
 return {polygonOffsetFactor:regionalWater?0:offset,polygonOffsetUnits:Math.round(offset-1)};
}
