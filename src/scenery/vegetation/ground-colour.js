import {Vector4} from '@babylonjs/core/Maths/math.vector.js';

// Borrow display textures. Only the owning terrain disposes them. A positive
// south step addresses the viewer's north-first DataTexture, a negative step
// addresses the flipped CanvasTextures used for aerial imagery.
export function createGroundColour(count, {photographic = true, feather = .045} = {}) {
  const maps = Array(count).fill(null);
  const grids = Array.from({length: count}, () => new Vector4(0, 0, 0, 0));
  const mip = new Float32Array(count);
  function set(i, map, west, north, width, depth) {
    maps[i] = map ?? null;
    if (!map) {
      grids[i].set(0, 0, 0, 0);
      mip[i] = 0;
      return;
    }
    const dy = (map.flipY ? -1 : 1) / depth;
    grids[i].set(1 / width, dy, -west / width, (map.flipY ? 1 : 0) - north * dy);
    // Average a stand around each stem. Keep the footprint fixed as the
    // camera moves so thin shadows and individual photographic pixels do
    // not get painted onto the crowns.
    mip[i] = Math.max(0, Math.log2(14 * map.image.width / width));
    return grids[i];
  }
  return {set, count, mapAt: i => maps[i], uniforms: {
    terrainPhoto: {value: photographic}, terrainColourFeather: {value: feather},
    terrainColourMaps: {value: maps}, terrainColourGrids: {value: grids}, terrainColourMip: {value: mip}
  }};
}

// WebGL requires constant sampler indices. Sample the most detailed surface
// first, with an overlap at the border of a moving imagery ring.
export function groundColourShader(count) {
  if (!count) return 'const bool terrainPhoto=false; vec4 standColour(vec2 stem){return vec4(0.);}';
  return `
  uniform bool terrainPhoto;
  uniform float terrainColourFeather;
  uniform sampler2D terrainColourMaps[${count}];
  uniform vec4 terrainColourGrids[${count}];
  uniform float terrainColourMip[${count}];
  vec4 standColour(vec2 stem){
    vec4 result=vec4(0.);
    ${Array.from({length: count}, (_, i) => `{
      vec4 grid=terrainColourGrids[${i}];
      vec2 uv=stem*grid.xy+grid.zw;
      vec2 edge=min(uv,1.-uv);
      if(result.a<1.&&min(edge.x,edge.y)>0.){
        float weight=(1.-result.a)*smoothstep(0.,terrainColourFeather,min(edge.x,edge.y));
        result+=vec4(textureLod(terrainColourMaps[${i}],uv,terrainColourMip[${i}]).rgb,1.)*weight;
      }
    }`).join('\n')}
    return result;
  }`;
}
