import {ShaderChunk} from 'three';

// The canopy is drawn after the composited sky/clouds and cockpit. Three's
// isolated layer cannot capture that background itself. Only redirect its
// transmission sampler; retain the authored physical material and all maps.
export function bindAuthoredTransmission(material,texture,size,opaqueDepth=null,viewport=null){
 const previous=material.onBeforeCompile,cacheKey=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.authoredTransmissionMap={value:texture};
  shader.uniforms.authoredTransmissionSize={value:size};
  const chunk=ShaderChunk.transmission_pars_fragment
   .replaceAll('transmissionSamplerMap','authoredTransmissionMap')
   .replaceAll('transmissionSamplerSize','authoredTransmissionSize')
   // The composite has no mip chain. Keep refraction at its full resolution.
   .replace('textureBicubic( authoredTransmissionMap, fragCoord.xy, lod )','bicubic( authoredTransmissionMap, fragCoord.xy, vec4( 1.0 / authoredTransmissionSize, authoredTransmissionSize ), 0.0 )');
  if(opaqueDepth){
   shader.uniforms.authoredOpaqueDepth={value:opaqueDepth};
   // Depth is addressed in pane pixels. The transmitted colour still uses
   // the full source size for its refraction kernel.
   shader.uniforms.authoredViewport={value:viewport??size};
   const reject='if(gl_FragCoord.z > texture2D(authoredOpaqueDepth,gl_FragCoord.xy/authoredViewport).r + 0.000002) discard;';
   if(viewport){
    // The separate layer contains the complete refracted colour at each hit.
    shader.fragmentShader=shader.fragmentShader
     .replace('void main() {','void main() {\n'+reject)
     .replace('#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor.a=1.;');
   }
   shader.fragmentShader='uniform vec2 authoredViewport;\nuniform sampler2D authoredOpaqueDepth;\n'+shader.fragmentShader.replace(
    '#include <transmission_fragment>',
    // Aircraft acrylic is a thin sheet. Project the ray from eye space so
    // kilometre-scale flight coordinates never enter the sub-metre calculation.
    `${viewport?'':reject}
     ${ShaderChunk.transmission_fragment
       .replace('vec3 pos = vWorldPosition;', 'vec3 pos = -vViewPosition;')
       .replace('normalize( cameraPosition - pos )', 'normalize( vViewPosition )')
       .replace('transformNormalByInverseViewMatrix( normal, viewMatrix )', 'normal')
       .replace('pos, modelMatrix, viewMatrix, projectionMatrix', 'pos, modelMatrix, mat4(1.0), projectionMatrix')}`
   );
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <transmission_pars_fragment>',chunk);
 };
 material.customProgramCacheKey=()=>`${cacheKey.call(material)}:authored-composite-depth-${Boolean(opaqueDepth)}-viewport-${Boolean(viewport)}`;
 material.needsUpdate=true;
 return ()=>{material.onBeforeCompile=previous;material.customProgramCacheKey=cacheKey;material.needsUpdate=true;};
}

// Aircraft with thin imported panes need opaque cockpit occlusion and eye-space
// refraction when the world is kilometres from the origin.
export function bindForegroundAuthoredTransmission(object,texture,size,opaqueDepth,viewport=null){
 const needsCockpitDepth=object.userData.as33Glass||object.userData.discus2cImported;
 return bindAuthoredTransmission(object.material,texture,size,needsCockpitDepth?opaqueDepth:null,viewport);
}
