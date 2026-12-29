import {ToHalfFloat} from '@babylonjs/core/Misc/halfFloat.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {RawTexture3D} from '@babylonjs/core/Materials/Textures/rawTexture3D.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';
import {smoothstep} from '../airfield/ground.js';

// Inverse of Three's AgX display transform. Input/output are linear sRGB.
// This lets an already-exposed photograph survive the shared HDR display pass.
const recToRgb=[1.6605,-.5876,-.0728,-.1246,1.1329,-.0083,-.0182,-.1006,1.1187];
const rgbToRec=[.6274,.3293,.0433,.0691,.9195,.0113,.0164,.088,.8956];
const inset=[.856627153315983,.0951212405381588,.0482516061458583,.137318972929847,.761241990602591,.101439036467562,.11189821299995,.0767994186031903,.811302368396859];
const outset=[1.1271005818144368,-.11060664309660323,-.016493938717834573,-.1413297634984383,1.157823702216272,-.016493938717834257,-.14132976349843826,-.11060664309660294,1.2519364065950405];
// Keep the 3x3 colour transforms in double precision until the LUT is
// quantised. Rounding these coefficients to Float32 changes half-float bins.
function mul(m,[x,y,z]){
 return [m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
}
function inverse([a,b,c,d,e,f,g,h,i]){
 const adj=[e*i-f*h,c*h-b*i,b*f-c*e,f*g-d*i,a*i-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d];
 const scale=1/(a*adj[0]+d*adj[1]+g*adj[2]);
 return adj.map(x=>x*scale);
}
const input=inset.map((_,n)=>{
 const row=n-n%3,col=n%3;
 return inset[row]*rgbToRec[col]+inset[row+1]*rgbToRec[col+3]+inset[row+2]*rgbToRec[col+6];
});
const inverseInput=inverse(input),inverseOutput=inverse(recToRgb),inverseOutset=inverse(outset);
class PhotoLookup extends PixelField {
 create(scene){
  const {width,data}=this.image;
  return new RawTexture3D(data,width,width,width,this.format,scene,false,false,
   Constants.TEXTURE_BILINEAR_SAMPLINGMODE,this.type);
 }
}
const curve=x=>15.5*x**6-40.14*x**5+31.96*x**4-6.868*x**3+.4298*x*x+.1191*x-.00232;
const clamp=x=>Math.max(0,Math.min(1,x));
export const srgbToLinear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
export const linearToSrgb=x=>x<=.0031308?x*12.92:1.055*Math.max(0,x)**(1/2.4)-.055;
export function forwardPhotoAgx(rgb){let v=mul(input,rgb).map(x=>curve(clamp((Math.log2(Math.max(x,1e-10))+12.47393)/16.499999)));
 v=mul(outset,v).map(x=>Math.max(0,x)**2.2);return mul(recToRgb,v).map(clamp);}
export function inversePhotoAgx(rgb){
 const target=mul(inverseOutset,mul(inverseOutput,rgb).map(x=>Math.max(0,x)**(1/2.2)));
 const encoded=target.map(value=>{let lo=0,hi=1;for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(curve(mid)<value)lo=mid;else hi=mid;}return 2**(((lo+hi)/2)*16.499999-12.47393);});
 return mul(inverseInput,encoded).map(x=>Math.max(0,Math.min(60000,x)));
}
export function createPhotographicTerrain(){
 const size=65,data=new Uint16Array(size**3*4);let offset=0;
 for(let b=0;b<size;b++)for(let g=0;g<size;g++)for(let r=0;r<size;r++){
  const hdr=inversePhotoAgx([r,g,b].map(x=>srgbToLinear(x/(size-1))));
  for(const value of hdr)data[offset++]=ToHalfFloat(value);data[offset++]=ToHalfFloat(1);
 }
 const texture=new PhotoLookup(data,size,size,Constants.TEXTUREFORMAT_RGBA,Constants.TEXTURETYPE_HALF_FLOAT);
 const uniforms={photoLightingEnabled:{value:1},photoInverseDisplay:{value:texture},photoExposure:{value:1},photoDaylight:{value:1}};
 return {uniforms,sync(exposure,sunHeight){uniforms.photoExposure.value=exposure;uniforms.photoDaylight.value=.008+.992*smoothstep(sunHeight,-.08,.16);},apply(shader){
  Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader=`precision highp sampler3D;uniform sampler3D photoInverseDisplay;uniform float photoLightingEnabled,photoExposure,photoDaylight;\n`+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace(/}\s*$/,`
   #ifdef USE_MAP
   if(photoLightingEnabled>.5){
    // Source colour only: no second sun/sky tint, photographed-shadow pass,
    // procedural vegetation tint, local contrast grade or exposure change.
    vec3 photoDisplay=texture2D(map,vMapUv).rgb*photoDaylight;
    #ifdef USE_FOG
     float photoDistance=vFogDepth;
     #ifdef FOG_EXP2
      photoDistance*=max(fogDensity,0.)*(35000./1.4);
     #endif
     float photoHaze=smoothstep(8000.,60000.,photoDistance)*.65;
     photoDisplay=mix(photoDisplay,fogColor,photoHaze);
    #endif
    vec3 photoSrgb=clamp(sRGBTransferOETF(vec4(photoDisplay,1.)).rgb,0.,1.);
    vec3 photoHdr=texture(photoInverseDisplay,(photoSrgb*64.+.5)/65.).rgb/max(photoExposure,.01);
    gl_FragColor.rgb=linearToOutputTexel(vec4(photoHdr,1.)).rgb;
   }
   #endif
  }`);
 },dispose(){texture.dispose();}};
}
