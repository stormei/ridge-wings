// WebGL clip depth is [-1,1]; reflection UV has no WebGPU Y inversion.
// Single-depth reprojection, not SSR/ray tracing. Preserve the existing capture
// budget, but launch the reflection ray from the actual displaced surface.
export function applyCrestReflections(shader,uniforms){
 Object.assign(shader.uniforms,uniforms);
 shader.fragmentShader=`uniform float crestFollow,crestEnabled,crestSeaLevel;
 uniform vec3 crestCaptureForward;
 `+shader.fragmentShader;
 const start=shader.fragmentShader.indexOf(' vec2 rwUv=fjordProjected.xy/');
 const end=shader.fragmentShader.indexOf(' vec2 rwSize=',start);
 if(start<0||end<0)throw Error('Crest reflection reprojection anchors missing');
 const old=shader.fragmentShader.slice(start,end);
 // Define rwUv outside the branch so the existing mip/coverage/Fresnel logic
 // continues to filter terrain and clouds at exactly the same coordinates.
 shader.fragmentShader=shader.fragmentShader.slice(0,start)+`
 vec2 rwUv=fjordProjected.xy/max(fjordProjected.w,.00001);
 float rwCaptureConfidence=1.;
 vec3 rwWaveRay=vec3(0.,1.,0.);
 if(crestFollow>.5&&crestEnabled>.5){
  vec3 rwView=normalize(cameraPosition-fjordWorld);
  vec3 crestMacroNormal=normalize(vec3(-crestSlope.x,1.,-crestSlope.y));
  // A planar radiance capture represents a finite angular footprint. Let the
  // resolved crests carry coherent motion, retaining finer FFT response and
  // its existing unresolved-variance BRDF rather than amplifying micro jitter.
  vec3 crestReflectionNormal=normalize(mix(crestMacroNormal,rwN,.65));
  rwWaveRay=reflect(-rwView,crestReflectionNormal);
  // The capture camera is mirrored about mean sea level. Mirroring the surface
  // origin gives the correct unperturbed lookup when its height is nonzero.
  vec3 crestMirrorOrigin=vec3(fjordWorld.x,2.*crestSeaLevel-fjordWorld.y,fjordWorld.z);
  vec4 crestBase=fjordReflectionVP*vec4(crestMirrorOrigin,1.);
  vec2 crestBaseUv=crestBase.xy/max(crestBase.w,.00001)*.5+.5;
  rwUv=crestBaseUv;
  rwCaptureConfidence=step(.00001,crestBase.w);
  float crestDepth=texture2D(fjordDepth,clamp(crestBaseUv,vec2(.001),vec2(.999))).r;
  // Sky is a direction at infinity: no finite-distance height parallax.
  vec4 crestProjection=fjordReflectionVP*vec4(rwWaveRay,0.);
  if(crestDepth<.999999){
   vec4 crestHit=fjordReflectionInverseVP*vec4(crestBaseUv*2.-1.,crestDepth*2.-1.,1.);
   float crestDenominator=dot(rwWaveRay,crestCaptureForward);
   if(abs(crestHit.w)>.000001&&crestDenominator>.001){
    // Intersect the perturbed ray with the captured hit's view-depth plane.
    // This corrects travel distance when a crest tilts the ray, using one tap.
    float crestDistance=dot(crestHit.xyz/crestHit.w-fjordWorld,crestCaptureForward)/crestDenominator;
    if(crestDistance>0.)crestProjection=fjordReflectionVP*vec4(fjordWorld+rwWaveRay*min(crestDistance,100000.),1.);
   }
  }
  if(crestProjection.w>.00001&&rwWaveRay.y>0.){
   vec2 crestUv=crestProjection.xy/crestProjection.w*.5+.5;
   vec2 crestShift=crestUv-crestBaseUv;
   float crestLength=length(crestShift);
   rwCaptureConfidence*=1.-smoothstep(.025,.10,crestLength);
   vec2 crestBoundedShift=crestShift/sqrt(1.+pow(crestLength/.035,2.));
   rwUv+=crestBoundedShift*smoothstep(0.,.03,rwWaveRay.y);
  }
 }else{
 ${old.replace(' vec2 rwUv=fjordProjected.xy/max(fjordProjected.w,.00001);','').replace('vec3 rwWaveRay=','rwWaveRay=')}
 }
 `+shader.fragmentShader.slice(end);
}
