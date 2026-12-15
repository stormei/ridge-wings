export const SHOWCASE_CLOUD_RANGE=100000;
// Patch after the radiance/exposure conversion. Keep premultiplied coverage
// intact: aerial perspective softens distant clouds, not their altitude.
export function blendShowcaseCloudHorizon(source){
 const hook='outputColor = color;';
 if(!source.includes(hook))throw new Error('Cloud output changed; review horizon blend');
 const precision='precision highp float;';
 if(!source.includes(precision))throw new Error('Cloud precision declaration changed; review horizon blend');
 // Takram uses a raw GLSL material: float precision must be declared before
 // the vec3 uniform (Three does not insert the usual ShaderMaterial prefix).
 const direct='vec3 frontPositionWorld = ecefToWorld(frontPosition);';
 if(!source.includes(direct))throw Error('Cloud sunlight shader changed');
 return source.replace(precision,precision+`
 uniform vec3 showcaseCloudHorizon;
 uniform float cloudCasterActive,cloudCrownHeight;
 uniform mat4 worldToCloudCaster;
 `).replace(direct,direct+`
 if(cloudCasterActive>.5){
  // Trace sunlight from the first visible cloud surface to the banked wing plane.
  // Optical depth is a weighted mean inside the volume. Stabilise the
  // receiver on the illuminated crown rather than projecting deep into fog.
  vec3 worldRay=mat3(ecefToWorldMatrix)*rayDirection;
  vec3 eye=ecefToWorld(cameraPosition);
  float top=clamp(frontPositionWorld.y,cloudCrownHeight-19.,cloudCrownHeight-7.);
  float receiverDepth=(eye.y-top)/max(.01,-worldRay.y);
  vec3 localPoint=(worldToCloudCaster*vec4(eye+worldRay*receiverDepth,1.)).xyz;
  vec3 light=mat3(worldToCloudCaster)*mat3(ecefToWorldMatrix)*sunDirection;
  float travel=-localPoint.y/max(light.y,.001);
  if(light.y>.05&&travel>0.&&travel<500.){
   vec2 hit=localPoint.xz+light.xz*travel;
   float span=abs(hit.x);
   float chord=mix(.78,.16,clamp(span/10.,0.,1.));
   float wing=max(span-10.,abs(hit.y-(.4-.085*span))-chord);
   float body=(length(hit/vec2(.54,4.35))-1.)*.54;
   float tail=max(span-1.6,abs(hit.y+3.8)-.34);
   float edge=min(wing,min(body,tail));
   float penumbra=max(.14,travel*.004675);
   float shade=(1.-smoothstep(-penumbra,penumbra,edge))/(1.+penumbra*.65);
   color.rgb*=1.-.72*shade*smoothstep(.08,.68,color.a);
  }
 }
 `).replace(hook,`
 if(frontDepth>0.0){
  // Ray and camera position are in planet coordinates here. Use elevation
  // above the local horizon, not screen Y, so banking/reflections stay valid.
  float horizonElevation=abs(dot(normalize(cameraPosition),rayDirection));
  float horizonVeil=(1.0-smoothstep(0.015,0.12,horizonElevation))*smoothstep(14000.0,45000.0,frontDepth);
  float aerialBlend=max(0.72*smoothstep(10000.0,80000.0,frontDepth),0.88*horizonVeil);
  color.rgb=mix(color.rgb,showcaseCloudHorizon*color.a,aerialBlend);
  // Ease the distant cumulus shelf into haze without changing its height
  // or inserting screen-space gaps. Nearby cloud silhouettes stay intact.
  color*=1.0-0.52*horizonVeil;
  color*=1.0-smoothstep(65000.0,100000.0,frontDepth);
 }
 outputColor = color;`);
}
