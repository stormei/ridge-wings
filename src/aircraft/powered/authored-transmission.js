// Material inspection callback for a thin acrylic sheet. WebGPU flight
// submissions sample the resolved background in the cockpit compositor.
const declarations=`
uniform sampler2D authoredTransmissionMap;
uniform vec2 authoredTransmissionSize;
uniform float transmission, thickness;
uniform mat4 projectionMatrix;
vec3 paneBackground(vec2 uv) {
 vec2 p=uv*authoredTransmissionSize-.5;
 vec2 t=fract(p);
 vec2 w0=pow(vec2(1.)-t,vec2(3.))/6.;
 vec2 w3=t*t*t/6.;
 vec2 w1=(4.-6.*t*t+3.*t*t*t)/6.;
 vec2 left=w0+w1;
 vec2 lo=(floor(p)-.5+w1/left)/authoredTransmissionSize;
 vec2 hi=(floor(p)+1.5+w3/(1.-left))/authoredTransmissionSize;
 vec3 lower=mix(texture2D(authoredTransmissionMap,vec2(hi.x,lo.y)).rgb,texture2D(authoredTransmissionMap,lo).rgb,left.x);
 vec3 upper=mix(texture2D(authoredTransmissionMap,hi).rgb,texture2D(authoredTransmissionMap,vec2(lo.x,hi.y)).rgb,left.x);
 return mix(upper,lower,left.y);
}`;
const throughPane=`
vec3 pos = -vViewPosition;
vec3 sheetRay=refract(normalize(pos),normal,1./material.ior);
vec4 paneClip=projectionMatrix*vec4(pos+sheetRay*thickness,1.);
vec2 paneUv=.5+.5*paneClip.xy/paneClip.w;
totalDiffuse=mix(totalDiffuse,paneBackground(paneUv)*diffuseColor.rgb,transmission);`;

export function bindAuthoredTransmission(material,texture,size,opaqueDepth=null,viewport=null){
 const previous=material.onBeforeCompile,cacheKey=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.authoredTransmissionMap={value:texture};
  shader.uniforms.authoredTransmissionSize={value:size};
  shader.uniforms.transmission={value:material.transmission};
  shader.uniforms.thickness={value:material.thickness};
  let reject='';
  if(opaqueDepth){
   shader.uniforms.authoredOpaqueDepth={value:opaqueDepth};
   // Depth is addressed in pane pixels. The transmitted colour still uses
   // the full source size for its refraction kernel.
   shader.uniforms.authoredViewport={value:viewport??size};
   reject='if(gl_FragCoord.z > texture2D(authoredOpaqueDepth,gl_FragCoord.xy/authoredViewport).r + 0.000002) discard;';
   if(viewport){
    // The separate layer contains the complete refracted colour at each hit.
    shader.fragmentShader=shader.fragmentShader
     .replace('void main() {','void main() {\n'+reject)
     .replace('#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor.a=1.;');
   }
   shader.fragmentShader='uniform vec2 authoredViewport;\nuniform sampler2D authoredOpaqueDepth;\n'+shader.fragmentShader;
  }
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <transmission_pars_fragment>',declarations)
   .replace('#include <transmission_fragment>',(viewport?'':reject)+throughPane);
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
