// Use the lake's world-space shoreline for every terrain LOD. The raster
// stores distance inside mapped water (0 on land and islands, 1 at 420 m).
// Keep a conservative bank strip: only cut terrain well inside the vector
// water surface, so raster filtering cannot cut holes outside the lake.
export function applyLakeTerrainMask(shader,shoreline){
 shader.uniforms.lakeShoreDistance={value:shoreline.texture};
 shader.uniforms.lakeShoreBounds={value:shoreline.bounds};
 shader.fragmentShader=`uniform sampler2D lakeShoreDistance;
 uniform vec4 lakeShoreBounds;
 ${shader.fragmentShader}`;
 shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
 vec2 lakeUv=vec2(
  (vTerrainWorldPosition.x-lakeShoreBounds.x)/(lakeShoreBounds.z-lakeShoreBounds.x),
  (lakeShoreBounds.w-vTerrainWorldPosition.z)/(lakeShoreBounds.w-lakeShoreBounds.y));
 if(all(greaterThanEqual(lakeUv,vec2(0.)))&&all(lessThanEqual(lakeUv,vec2(1.)))){
  if(texture2D(lakeShoreDistance,lakeUv).r>8./420.)discard;
 }
 #include <alphatest_fragment>`);
}
