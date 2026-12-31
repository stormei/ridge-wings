// Reflected rays meet an approximate tree belt in world space. Nearby
// trunks move relative to the distant ridge as the eye passes a window.
// Keep the result in linear space for the normal sun, cloud and fog passes.
export const villageReflection=`
 fn enlbPane(eye:vec3f,n:vec3f,p:vec3f,interior:vec3f,pixel:f32)->vec3f{
  let ray=reflect(-eye,n);
  let rim=1.-clamp(abs(dot(n,eye)),0.,1.);
  let belt=(p.xz*.025+ray.xz)*vec2f(32.,27.);
  let azimuth=dot(ray.xz,vec2f(4.8,7.1));
  let horizon=.104+.055*sin(azimuth)+.028*sin(2.7*azimuth+.6);
  let crown=abs(fract(belt.x+1.27*belt.y)-.5);
  let detail=1.-smoothstep(.07,.34,pixel);
  let line=horizon*.47+.063*sin(belt.x*.6+belt.y*.91)+(.071-.22*crown)*detail;
  let aa=.009+.056*min(pixel,1.);
  let shade=mix(vec3f(.023,.033,.024),vec3f(.081,.113,.065),smoothstep(-.52,-.04,ray.y));
  let gap=smoothstep(.08,.61,.47*sin(belt.x*.58-belt.y*.43)+.26*sin(belt.x+2.*belt.y)+.16);
  let root=-.26+.1*sin(belt.y*.24+belt.x*.33);
  let stand=smoothstep(root-.04,root+.07,ray.y)*(1.-gap*.86);
  let pine=mix(vec3f(.011,.025,.027),vec3f(.064,.105,.093),smoothstep(root,.08,ray.y));
  let trees=mix(shade*vec3f(1.14,1.06,1.03),pine,stand);
  let mountain=vec3f(.085,.139,.183)*(.8+.2*cos(azimuth*3.));
  let valley=mix(trees,mountain,smoothstep(line-aa,line+aa,ray.y));
  let distant=mix(valley,vec3f(.134,.182,.214),gap*stand);
  let vapour=smoothstep(.42,1.55,sin(azimuth*1.7+ray.y*23.)+.62*sin(ray.z*31.-ray.y*9.));
  let sky=mix(vec3f(.32,.53,.76),vec3f(.83,.87,.89),vapour);
  let sceneTint=mix(distant,sky,smoothstep(horizon-aa,horizon+aa,ray.y));
  let transfer=.51+.40*rim*rim;
  return mix(interior*.47,sceneTint,transfer);
 }`;

// Only the transparent-looking pixels in the two opening tiles should
// reflect. Retain the timber door, mullions, painted trim and foundation.
export const joineryVertex={
 CUSTOM_VERTEX_DEFINITIONS:`
  #ifndef UV1
  attribute uv:vec2f;
  #endif
  varying joineryUV:vec2f;`,
 CUSTOM_VERTEX_MAIN_BEGIN:'vertexOutputs.joineryUV=vertexInputs.uv;'
};
export const joineryFragment={
 CUSTOM_FRAGMENT_DEFINITIONS:villageReflection+'\n varying joineryUV:vec2f;',
 CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
  let windowUV=fragmentInputs.joineryUV*vec2f(5.,1.);
  let panelPixel=max(length(dpdx(windowUV)),length(dpdy(windowUV)));
  let blue=smoothstep(.006,.038,surfaceAlbedo.b-surfaceAlbedo.r);
  let glassWeight=blue*(1.-smoothstep(.08,.38,panelPixel))*step(windowUV.x,2.);
  if(glassWeight>.001){
   let reflected=enlbPane(viewDirectionW,normalW,fragmentInputs.vPositionW,surfaceAlbedo,panelPixel);
   surfaceAlbedo=mix(surfaceAlbedo,reflected,glassWeight);
  }`
};
export const landmarkGlass={
 CUSTOM_FRAGMENT_DEFINITIONS:villageReflection,
 CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
  let glassPoint=fragmentInputs.vPositionW;
  let glassPixel=max(length(dpdx(glassPoint)),length(dpdy(glassPoint)));
  surfaceAlbedo=enlbPane(viewDirectionW,normalW,glassPoint,surfaceAlbedo,glassPixel);`
};
