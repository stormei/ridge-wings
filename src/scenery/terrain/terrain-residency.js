// Publication rewrites positions, normals, biomes and atlas pixels. Colour
// (including shore alpha), UVs, indices and material bindings remain resident.
export function canRetainTerrain(lod, incoming, next, constantShoreAlpha) {
  const old = lod.mesh;
  if (!old || incoming.segments !== lod.segments || !constantShoreAlpha) return false;
  const count = lod.segments ** 2 * 6;
  if (old.geometry.index.count !== count || next.geometry.index.count !== count ||
      old.geometry.userData.regularTerrainGrid !== next.geometry.userData.regularTerrainGrid) return false;
  const a = old.material.userData, b = next.material.userData;
  if (a.coast !== b.coast || a.runway !== b.runway || a.siteFrame !== b.siteFrame || a.lake !== b.lake || a.groundTextures !== b.groundTextures ||
      a.groundDetail !== b.groundDetail || a.groundScans !== b.groundScans || a.forestRelief !== b.forestRelief || a.reliefEnabled !== b.reliefEnabled) return false;
  const before = a.elevationNormals?.texture.image, after = b.elevationNormals?.texture.image;
  return before?.width === after?.width && before?.height === after?.height;
}
