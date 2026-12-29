import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';
import {createShorelineSource} from '../water/shoreline-source.js';
import {createShorelineMaskArray,ShorelineLayers} from '../water/shoreline-mask-array.js';

// Shader-only experiment: reuse existing GPU imagery and coastline textures.
// No transparent terrain overlay, new geometry, or additional scene capture.
export function createShorelineImageryBlend(material,{width=45,strength=.985}={}){
 const fallback=new PixelField(new Uint8Array([0,0,0,255]),1,1,Constants.TEXTUREFORMAT_RGBA);fallback.needsUpdate=true;
 const photoSource=createShorelineSource(),wideSource=createShorelineSource(),maskSource=createShorelineSource();
 const masks=createShorelineMaskArray();
 const arrayFallback=new ShorelineLayers(1);
 const uniforms={shorePhoto:{value:fallback},shoreMask:{value:fallback},
  shoreWidePhoto:{value:fallback},shoreWideBounds:{value:new Vector4()},shoreWideReady:{value:0},
  shoreRegionalMask:{value:fallback},shoreRegionalBounds:{value:new Vector4()},shoreRegionalReady:{value:0},
  shorePhotoWeight:{value:0},shoreMaskWeight:{value:0},
  shoreTiles:{value:arrayFallback},shoreTileBounds:{value:masks.bounds},shoreTileReady:{value:masks.ready},
  shorePhotoBounds:{value:new Vector4()},shoreMaskBounds:{value:new Vector4()},
  shoreBlendReady:{value:0},shoreBlendWidth:{value:width},shoreBlendStrength:{value:strength},shoreBlendSoftness:{value:1}};
 // Only the WebGL showcase compiles GLSL. Flight uses the same shoreline
 // readiness tracking with a native WGSL surface.
 if(material.onBeforeCompile)installShoreShader(material,uniforms);
 const layers=material.userData??material.metadata;

 return {uniforms,update(lods,coast,p,now=performance.now()){
  const tuning=layers.waterTuningEnabled?layers.waterTuning:null;
  uniforms.shoreBlendWidth.value=tuning?.shoreWidth??width;
  uniforms.shoreBlendStrength.value=tuning?.shoreStrength??strength;
  uniforms.shoreBlendSoftness.value=tuning?.shoreSoftness??1;
  uniforms.shoreBlendReady.value=0;
  masks.update(coast.slots);uniforms.shoreTiles.value=masks.texture??arrayFallback;
  // Loaded imagery remains useful to water even when its terrain mesh is hidden.
  const available=lods.filter(l=>l.bounds&&l.mesh?.material.map);
  const lod=available.find(l=>l.name==='middle')??available[0];
  const wide=available.find(l=>l.name==='horizon')??available.at(-1);
  const slot=coast.slots.find(s=>s.loaded.value>.5&&p.x>=s.bounds.value.x&&p.z>=s.bounds.value.y&&p.x<=s.bounds.value.x+s.bounds.value.z&&p.z<=s.bounds.value.y+s.bounds.value.w);
  uniforms.shoreRegionalReady.value=coast.loaded?.value??0;
  uniforms.shoreRegionalMask.value=coast.mask?.value??fallback;
  uniforms.shoreRegionalBounds.value.copyFrom(coast.bounds?.value??new Vector4());
  const source=l=>{if(!l)return null;const b=l.bounds;return {texture:l.mesh.material.map,bounds:new Vector4(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ)};};
  const photo=photoSource.update(source(lod),now),widePhoto=wideSource.update(source(wide),now);
  const mask=maskSource.update(slot?{texture:slot.texture.value,bounds:slot.bounds.value}:null,now);
  uniforms.shorePhoto.value=photo.texture??fallback;uniforms.shorePhotoWeight.value=photo.weight;
  uniforms.shoreWidePhoto.value=widePhoto.texture??fallback;uniforms.shoreWideReady.value=widePhoto.weight;
  uniforms.shoreMask.value=mask.texture??fallback;uniforms.shoreMaskWeight.value=mask.weight;
  uniforms.shorePhotoBounds.value.copyFrom(photo.bounds??new Vector4());
  uniforms.shoreWideBounds.value.copyFrom(widePhoto.bounds??new Vector4());
  uniforms.shoreMaskBounds.value.copyFrom(mask.bounds??new Vector4());
  uniforms.shoreBlendReady.value=(photo.texture||widePhoto.texture)&&(mask.texture||uniforms.shoreRegionalReady.value)?1:0;
 },dispose(){photoSource.dispose();wideSource.dispose();maskSource.dispose();masks.dispose();arrayFallback.dispose();fallback.dispose();}};
}

function installShoreShader(material,uniforms){
 const compile=material.onBeforeCompile,cache=material.customProgramCacheKey.bind(material);
 material.onBeforeCompile=shader=>{
  compile(shader);Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader=`uniform sampler2D shorePhoto;uniform sampler2D shoreMask;
   uniform sampler2D shoreWidePhoto;uniform vec4 shoreWideBounds;uniform float shoreWideReady;
   uniform sampler2D shoreRegionalMask;uniform vec4 shoreRegionalBounds;uniform float shoreRegionalReady;
   uniform float shorePhotoWeight;uniform float shoreMaskWeight;
   uniform highp sampler2DArray shoreTiles;
   uniform vec4 shoreTileBounds[9];uniform float shoreTileReady[9];
   uniform vec4 shorePhotoBounds;uniform vec4 shoreMaskBounds;
   uniform float shoreBlendReady;uniform float shoreBlendWidth;uniform float shoreBlendStrength;uniform float shoreBlendSoftness;
   float shoreMaskSample(vec2 p,float footprint){
    vec2 uv=(p-shoreMaskBounds.xy)/max(shoreMaskBounds.zw,vec2(1.));
    vec2 edge=min(uv,1.-uv);
    float localWeight=shoreMaskWeight*smoothstep(0.,.04,min(edge.x,edge.y));
    vec2 ruv=(p-shoreRegionalBounds.xy)/max(shoreRegionalBounds.zw,vec2(1.));
    float regional=1.;
    if(shoreRegionalReady>.5&&all(greaterThanEqual(ruv,vec2(0.)))&&all(lessThanEqual(ruv,vec2(1.)))){
     float metres=max(shoreRegionalBounds.z/float(textureSize(shoreRegionalMask,0).x),shoreRegionalBounds.w/float(textureSize(shoreRegionalMask,0).y));
     regional=textureLod(shoreRegionalMask,vec2(ruv.x,1.-ruv.y),max(0.,log2(max(footprint/max(metres,.01),1.)))).r;
    }
    for(int i=0;i<9;i++){
     if(shoreTileReady[i]<.5)continue;
     vec4 b=shoreTileBounds[i];vec2 t=(p-b.xy)/b.zw;
     if(any(lessThan(t,vec2(0.)))||any(greaterThan(t,vec2(1.))))continue;
     float size=float(textureSize(shoreTiles,0).x),interior=size-2.;
     float metres=max(b.z,b.w)/interior;
     float level=max(0.,log2(max(footprint/max(metres,.01),1.)));
     // Array rows are copied directly from the top-down red channel data.
     // Unlike the existing 2D texture, the array is not flipped on upload.
     return textureLod(shoreTiles,vec3((t*interior+1.)/size,float(i)),level).r;
    }
    if(localWeight<=0.)return regional;
    float texelMetres=max(shoreMaskBounds.z,shoreMaskBounds.w)/2048.;
    float lod=max(0.,log2(max(footprint/max(texelMetres,.01),1.)));
    uv=(uv*2048.+1.)/2050.;
    return mix(regional,textureLod(shoreMask,vec2(uv.x,1.-uv.y),lod).r,localWeight);
   }
   float shoreSea(vec2 p){return shoreMaskSample(p,0.);}
   float shoreFilteredSea(vec2 p,float footprint){
    return shoreMaskSample(p,footprint);
   }
   `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float shoreClarity=0.;vec3 shoreUnderwaterColour=vec3(0.);
   vec2 photoUv=(fjordWorld.xz-shorePhotoBounds.xy)/max(shorePhotoBounds.zw,vec2(1.));
   vec2 maskUv=(fjordWorld.xz-shoreMaskBounds.xy)/max(shoreMaskBounds.zw,vec2(1.));
   float shoreFootprint=max(length(dFdx(fjordWorld.xz)),length(dFdy(fjordWorld.xz)));
   vec2 wideUv=(fjordWorld.xz-shoreWideBounds.xy)/max(shoreWideBounds.zw,vec2(1.));
   vec2 photoEdge=min(photoUv,1.-photoUv),wideEdge=min(wideUv,1.-wideUv);
   float localPhotoWeight=shorePhotoWeight*smoothstep(.02,.08,min(photoEdge.x,photoEdge.y));
   float wideWeight=shoreWideReady*smoothstep(.02,.05,min(wideEdge.x,wideEdge.y));
   // Derivatives must be computed outside divergent shoreline branches.
   vec2 photoDx=dFdx(photoUv),photoDy=dFdy(photoUv),wideDx=dFdx(wideUv),wideDy=dFdy(wideUv);
   if(shoreBlendReady>.5&&max(localPhotoWeight,wideWeight)>0.){
    vec2 p=fjordWorld.xz;float w=shoreBlendWidth;
    float sea=shoreSea(p);
    // Existing mask mipmaps give a continuous area average rather than four
    // binary taps switching at a fixed radius. Two scales soften the tail.
    float innerBank=1.-shoreFilteredSea(p,w*.8);
    float outerBank=1.-shoreFilteredSea(p,w*2.);
    float bank=innerBank*.35+outerBank*.65;
    // Only the sea side. Avoid colouring offshore water or mapped land.
    float blend=shoreBlendStrength*smoothstep(.5,.85,sea)*smoothstep(.005,.25*shoreBlendSoftness,bank);
    blend*=max(localPhotoWeight,wideWeight);
    // Filter the photo, not the existence of the shallow-water band.
    vec4 photo=textureGrad(shoreWidePhoto,vec2(wideUv.x,1.-wideUv.y),wideDx*vec2(1.,-1.),wideDy*vec2(1.,-1.));
    if(localPhotoWeight>0.)photo=mix(photo,textureGrad(shorePhoto,vec2(photoUv.x,1.-photoUv.y),photoDx*vec2(1.,-1.),photoDy*vec2(1.,-1.)),localPhotoWeight);
    // Rejection uses a world-fixed mip, so rotating the camera cannot change
    // a green/dark rejection threshold through automatic mip selection.
    vec4 classification=textureLod(shoreWidePhoto,vec2(wideUv.x,1.-wideUv.y),0.);
    if(localPhotoWeight>0.)classification=mix(classification,textureLod(shorePhoto,vec2(photoUv.x,1.-photoUv.y),0.),localPhotoWeight);
    // Suppress green land spill and nearly black/baked-shadow imagery.
    float green=classification.g-max(classification.r,classification.b);
    blend*=1.-smoothstep(.015,.08,green);
    blend*=smoothstep(.015,.06,max(classification.r,max(classification.g,classification.b)))*photo.a;
    shoreClarity=blend;
    shoreUnderwaterColour=photo.rgb*vec3(.92,.97,.98);
    diffuseColor.rgb=mix(diffuseColor.rgb,photo.rgb*vec3(.82,.90,.92),blend);
   }
  `);
  // A body-colour change alone was being buried by the fjord's absorption
  // grade and reflection composite. Mix the shallow image after that stage.
  // Keep alpha opaque: the real terrain below is intentionally clipped out.
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   // Use the mean water plane for shallow transmission, not animated ripples.
   float shoreFacing=clamp(abs(cameraPosition.y-fjordWorld.y)/max(length(cameraPosition-fjordWorld),.01),0.,1.);
   float shoreTransmission=shoreClarity*(1.-.85*pow(1.-shoreFacing,5.));
   float shoreIllumination=clamp(fjordWeatherDiffuse,.22,1.1);
   vec3 shoreRadiance=shoreUnderwaterColour*shoreIllumination+reflectedLight.directSpecular*.35;
   outgoingLight=mix(outgoingLight,shoreRadiance,shoreTransmission);
   #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>cache()+'-shore-imagery-v8';material.needsUpdate=true;
}
