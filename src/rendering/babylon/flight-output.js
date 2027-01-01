import {m78} from '../../scenery/bjorli/field-features.js';
import {PostProcess} from '@babylonjs/core/PostProcesses/postProcess.js';
import {ShaderStore} from '@babylonjs/core/Engines/shaderStore.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {sunVertexWGSL,sunFragmentWGSL} from './sun-optics.js';
import {screenOcclusionWGSL} from './screen-occlusion.js';
import '@babylonjs/core/ShadersWGSL/postprocess.vertex.js';

// WGSL port of Three.js tonemapping_pars_fragment.glsl.js (MIT).
// Matrix coefficients are columns. Keep the original Rec.2020 round trip,
// EV interval, contrast fit and display conversion in that order.
export const agxWGSL=`
const rec2020=mat3x3f(
 vec3f(.6274,.0691,.0164),vec3f(.3293,.9195,.0880),vec3f(.0433,.0113,.8956));
const srgb=mat3x3f(
 vec3f(1.6605,-.1246,-.0182),vec3f(-.5876,1.1329,-.1006),vec3f(-.0728,-.0083,1.1187));
const inset=mat3x3f(
 vec3f(.856627153,.137318973,.111898213),vec3f(.095121241,.761241991,.076799419),vec3f(.048251606,.101439036,.811302368));
const outset=mat3x3f(
 vec3f(1.127100582,-.141329763,-.141329763),vec3f(-.110606643,1.157823702,-.110606643),vec3f(-.016493939,-.016493939,1.251936407));
const agxInput=inset*rec2020;
fn agx(linear:vec3f)->vec3f {
 ${m78?`let luma78=max(0.,dot(linear,vec3f(.2126,.7152,.0722)));
 let shoulder78=1./(1.+.041*max(0.,luma78-1.2));
 let lift78=1.+.105*(1.-smoothstep(.013,.17,luma78));
 let chroma78=1.-.095*smoothstep(.045,.33,linear.g-max(linear.r,linear.b));
 let rgb=agxInput*(mix(vec3f(luma78),linear,chroma78)*lift78*shoulder78);`:'let rgb=agxInput*linear;'}
 let x=saturate((log2(max(vec3f(1.e-10),rgb))+12.47393)/16.5);
 let x2=x*x;
 let x4=x2*x2;
 let sig=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
 let y=saturate(srgb*pow(max(vec3f(0.),outset*sig),vec3f(2.2)));
 return select(1.055*pow(y,vec3f(1./2.4))-.055,12.92*y,y<=vec3f(.0031308));
}`;

// Apply exposure once to the completed main-camera image. Mirrors, probes,
// the panel history and the refraction source stay in linear HDR.
export function installFlightOutput(camera,processing,antialias,optics,mainOcclusion=false){
 const ao=mainOcclusion&&antialias&&camera.getEngine().isWebGPU&&
  new URLSearchParams(globalThis.location?.search).get('ssao')!=='0';
 const name=ao?'flightAgXContact':'flightAgX';
 if(optics)ShaderStore.ShadersStoreWGSL.flightAgXVertexShader=sunVertexWGSL;
 ShaderStore.ShadersStoreWGSL[name+'PixelShader']=agxWGSL+`
 varying vUV:vec2f;
 var textureSampler:texture_2d<f32>;
 uniform flightExposure:f32;
 ${ao?`var sceneDepth:texture_2d<f32>;
 uniform contactParams:vec4f;
 ${screenOcclusionWGSL('textureLoad(sceneDepth,coord,0).r','textureLoad(textureSampler,coord,0).rgb')}`:''}
 ${optics?sunFragmentWGSL:''}
 @fragment fn main(input:FragmentInputs)->FragmentOutputs {
  // This last pass is 1:1. Use Babylon's oriented UVs for the screen
  // flip and fetch the resolved HDR pixel without a second filter.
  let p=vec2i(input.vUV*vec2f(textureDimensions(textureSampler)));
  var linear=textureLoad(textureSampler,p,0);
  ${ao?`if(uniforms.contactParams.w>0.){
   let z=occlusionDepth(p);
   let metres=uniforms.contactParams.y/max(1e-8,z+uniforms.contactParams.x);
   let weight=smoothstep(3.,6.,metres);
   let contact=screenOcclusion(p,z,vec2i(textureDimensions(sceneDepth)),uniforms.contactParams);
   linear=vec4f(contactLighting(linear.rgb,weight*contact),linear.a);
  }`:''}
  let colour=${optics?'sunlight(linear.rgb,input.vUV,input.transmittedSun)':'linear.rgb'};
  fragmentOutputs.color=vec4f(agx(colour*uniforms.flightExposure),1.);
 }`;
 const uniforms=optics?['flightExposure','solarDisc','solarView']:['flightExposure'];
 if(ao)uniforms.push('contactParams');
 const output=new PostProcess('Flight AgX',name,{
  camera,shaderLanguage:ShaderLanguage.WGSL,textureType:Constants.TEXTURETYPE_HALF_FLOAT,
  vertexUrl:optics?'flightAgX':'postprocess',
  uniforms,samplers:ao?['sceneDepth']:[],size:1
 });
 output.samples=antialias?4:1;
 output.onApply=effect=>{
  effect.setFloat('flightExposure',processing.exposure);
  if(optics){
   effect.setVector4('solarDisc',optics.disc);
   effect.setVector4('solarView',optics.view);
  }
 };
 if(ao)attachOutputOcclusion(output,camera);
 processing.applyByPostProcess=true;
 return output;
}

// Babylon WebGPU allocates the single-sample resolve of a 4x depth
// attachment as R32Float. Enable the native resolve before the first draw
// into each target, without a second geometry pass or depth allocation.
export function attachOutputOcclusion(output,camera){
 output.onSizeChangedObservable.add(()=>{
  const target=output.inputTexture;
  target.resolveMSAADepth=target.samples===4&&
   target.depthStencilTexture?._hardwareTexture?.format==='r32float';
 });
 output.onApplyObservable.add(effect=>{
  const target=output.inputTexture,p=camera.projection.m;
  const active=target.resolveMSAADepth&&p[11]===-1&&p[14]>0&&!camera.getScene().mePass?.visible;
  // Keep a valid float binding when a backend cannot resolve depth.
  effect._bindTexture('sceneDepth',active?target.depthStencilTexture:target.texture);
  effect.setFloat4('contactParams',p[10],p[14],Math.abs(p[5])*target.height*.5,active?1:0);
 });
}
