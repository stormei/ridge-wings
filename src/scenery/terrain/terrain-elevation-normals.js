import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {TerrainImage} from './terrain-image.js';
import {elevationNormalPixels} from './terrain-slope-pixels.js';
export {elevationNormalPixels};

// Match the area covered by each Bjorli ring, independently of the mesh
// that supplies ground contact. z18 is already close to DTM1 resolution.
// z17 bridges the old gap between the two highest-detail slope fields.
const cinematicSlopes={near:512,'airfield-middle':768,middle:768,midrange:512,outer:1024};
export function bjorliSlopeSize(name,cinematic=false){
 if(cinematic)return cinematicSlopes[name]??0;
 return name==='near'||name==='middle'?512:0;
}

// Bake actual elevation slopes, not brightness gradients from aerial photos.
// Work is sliced between frames; no height sampling occurs in the render loop.
export async function createElevationNormals(options){
 return elevationNormalTexture(await elevationNormalPixels(options));
}

export function elevationNormalTexture({data,bounds,size}){
 const texture=new TerrainImage({data,width:size,height:size},1,true);
 return {texture,bounds,size};
}

export function applyElevationNormals(shader,field,enabled={value:1}){
 const b=field.bounds;
 shader.uniforms.terrainElevationNormals={value:field.texture};
 shader.uniforms.terrainReliefEnabled=enabled;
 shader.uniforms.terrainNormalSize={value:field.size};
 shader.uniforms.terrainNormalBounds={value:new Vector4(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ)};
 shader.fragmentShader='uniform sampler2D terrainElevationNormals;\nuniform vec4 terrainNormalBounds;\nuniform float terrainNormalSize;\nuniform float terrainReliefEnabled;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
  if(terrainReliefEnabled>.5){
  vec2 elevationUv=(vTerrainWorldPosition.xz-terrainNormalBounds.xy)/terrainNormalBounds.zw;
  // Match texture texel centres, preserving the georeferenced endpoint grid.
  vec2 elevationSampleUv=(clamp(elevationUv,0.,1.)*(terrainNormalSize-1.)+.5)/terrainNormalSize;
  vec3 elevationNormal=normalize(texture2D(terrainElevationNormals,elevationSampleUv).xyz*2.-1.);
  float normalEdge=min(min(elevationUv.x,elevationUv.y),min(1.-elevationUv.x,1.-elevationUv.y));
  float normalWeight=smoothstep(0.,.08,normalEdge);
  normal=normalize(mix(normal,mat3(viewMatrix)*elevationNormal,normalWeight));
  }
  #include <normal_fragment_maps>`);
}
