export const panelReflectionGLSL=`
 uniform sampler2D uPanelReflection;
 uniform sampler2D uPanelDepth;
 uniform vec3 uPanelDepthRange;
 uniform mat4 uAircraftToPanel;
 uniform vec4 uPanelRect;
 uniform float uPanelPlane,uPanelReady,uPanelMaterialFilter;
 uniform float uPanelDetailOnly;
 vec2 panelUV(vec2 point){
  // Model-space hit coordinates map 1:1 to the measured capture. No artistic
  // resize: resizing colour/depth together invents a different cockpit.
  return (point-uPanelRect.xy)/(uPanelRect.zw-uPanelRect.xy);
 }
 vec4 panelReflection(vec3 origin,vec3 direction,float surfaceRoughness){
  vec3 p=(uAircraftToPanel*vec4(origin,1.)).xyz;
  vec3 d=mat3(uAircraftToPanel)*direction;
  if(abs(d.z)<1e-6)return vec4(0.);
  float t=(uPanelPlane-p.z)/d.z;
  if(t<=.002)return vec4(0.);
  vec2 uv;float surfaceZ=uPanelPlane;
  // Fixed, bounded iterations: no per-frame capture or long ray march.
  // Solve against the measured front surface, not an enlarged flat proxy.
  for(int i=0;i<5;i++){
   uv=panelUV(p.xy+d.xy*t);
   if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
   float depth=texture2D(uPanelDepth,uv).r;
   if(depth>=.99999)return vec4(0.);
   surfaceZ=uPanelDepthRange.x-mix(uPanelDepthRange.y,uPanelDepthRange.z,depth);
   float nextT=(surfaceZ-p.z)/d.z;
   if(nextT<=.002)return vec4(0.);
   t=nextT;
  }
  uv=panelUV(p.xy+d.xy*t);
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
  float depth=texture2D(uPanelDepth,uv).r;
  float hitZ=uPanelDepthRange.x-mix(uPanelDepthRange.y,uPanelDepthRange.z,depth);
  // Reject discontinuity/non-converging rays instead of stretching a gauge
  // across empty glass at the boundary of the curved coaming.
  if(depth>=.99999||abs(hitZ-(p.z+d.z*t))>.008)return vec4(0.);
  float confidence=mix(1.,1.-smoothstep(.002,.008,abs(hitZ-(p.z+d.z*t))),uPanelMaterialFilter);
  // Filter reflected detail by acrylic roughness, not by moving screen
  // derivatives. Clean regions stay readable; touch marks soften the image.
  float reflectionMip=1.+uPanelMaterialFilter*clamp((surfaceRoughness-.025)*22.,0.,2.5);
  vec4 sampleColor=texture2DLodEXT(uPanelReflection,uv,reflectionMip);
  float edge=smoothstep(0.,.008,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  vec3 panelRadiance=sampleColor.rgb/max(sampleColor.a,.001);
  if(uPanelDetailOnly>.5){
   vec4 broad=texture2DLodEXT(uPanelReflection,uv,5.5);
   panelRadiance=max(panelRadiance-broad.rgb/max(broad.a,.001),vec3(0.));
  }
  return vec4(panelRadiance,sampleColor.a*edge*confidence);
 }
`;
