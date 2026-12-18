import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {ShadowDepthWrapper} from '@babylonjs/core/Materials/shadowDepthWrapper.js';

// PF vertices blend a single moving control with the stationary airframe.
// All fitted parts share this palette, including the depth pass.
// Apply the same Blender curl target before skinning in colour, shadow
// and eye depth. The grip matrix is in rest space, independent of bank.
export const gripFlexWGSL=`
fn meGripDelta(delta:vec3f,grip:mat4x4f)->vec3f{
 let angle=length(grip[1].xz);
 return delta*smoothstep(.012,.27,angle);
}`;
const channels=['pfGrain','pfWear','pfSeams'];
const joints=['pfGrip','pfLeft','pfRight'];
const varyings=`
varying pfData: vec4f;
varying pfUV: vec4f;
varying pfFit: vec3f;`;
class Pilot extends MaterialPluginBase {
 constructor(material,object,getTexture){
  super(material,'MePilot',204,{},true,true);
  this.bones=object.skeleton.bones;
  this.pose=joints.map(()=>Matrix.Identity());
  const m=object.material;
  this.maps=[m.pilotGrain,m.pilotWear,m.pilotSeams].map(getTexture);
 }
 getClassName(){return 'MePilot';}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
 getAttributes(a){a.push('pfSurface','pfControl','pfAtlas','pfFlex');}
 getUniforms(){return {ubo:joints.map(name=>({name,size:16,type:'mat4'}))};}
 getSamplers(a){a.push(...channels);}
 bindForSubMesh(buffer){
  for(let i=0;i<3;i++){
   Matrix.FromArrayToRef(this.bones[i+1].matrixWorld.elements,0,this.pose[i]);
   buffer.updateMatrix(joints[i],this.pose[i]);
   buffer.setTexture(channels[i],this.maps[i]);
  }
 }
 getCustomCode(stage){
  if(stage==='vertex')return {
   CUSTOM_VERTEX_DEFINITIONS:varyings+gripFlexWGSL+`
    attribute pfSurface: vec4f;
    attribute pfControl: vec2f;
    attribute pfFlex: vec3f;
    attribute pfAtlas: vec4f;`,
   CUSTOM_VERTEX_UPDATE_POSITION:`
    vertexOutputs.pfData=vertexInputs.pfSurface;
    vertexOutputs.pfUV=vertexInputs.pfAtlas;
    let control=vertexInputs.pfControl;
    vertexOutputs.pfFit=vec3f(0.,positionUpdated.z,smoothstep(.06,.74,normalUpdated.y));
    if(control.x>.5){
     var bone=uniforms.pfGrip;
     if(control.x>2.5){bone=uniforms.pfRight;}
     else if(control.x>1.5){bone=uniforms.pfLeft;}
     let rest=positionUpdated+meGripDelta(vertexInputs.pfFlex,uniforms.pfGrip);
     let fitted=(bone*vec4f(rest,1.)).xyz;
     let strain=clamp((fitted.z-positionUpdated.z)*control.y*12.,-1.,1.);
     vertexOutputs.pfFit.x=strain;
     positionUpdated=mix(positionUpdated,fitted,control.y);
     normalUpdated=normalize(mix(normalUpdated,(bone*vec4f(normalUpdated,0.)).xyz,control.y));
    }`
  };
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:varyings+channels.map(n=>'\nvar '+n+'Sampler: sampler;\nvar '+n+': texture_2d<f32>;').join(''),
   '!var roughness: f32=reflectivityOut\\.roughness;':surface
  };
 }
}

export function installPilot(material,object,getTexture){
 new Pilot(material,object,getTexture);
 const wrapper=material.shadowDepthWrapper=new ShadowDepthWrapper(material,material.getScene());
 material.onDisposeObservable.addOnce(()=>wrapper.dispose());
}

// Grain, fit and tailoring use linear data. Sample before branching so
// neighbouring finish IDs cannot corrupt implicit mip selection.
const surface=`
 var roughness: f32=reflectivityOut.roughness;
 let pf=fragmentInputs.pfData;
 let id=i32(round(pf.y*16.));
 let uv=fragmentInputs.pfUV;
 let fabricUV=vec2f(uv.x,1.-uv.y);
 var stitch=fabricUV*vec2f(1./3.,64./24.);
 if(id==2){stitch=fabricUV*vec2f(.25,56./24.)+vec2f(.125,0.);}
 if(id==3){stitch=fabricUV*vec2f(.5,50./24.);}
 let g=textureSample(pfGrain,pfGrainSampler,uv.xy)-.5;
 let f=textureSample(pfWear,pfWearSampler,uv.zw);
 let s=textureSample(pfSeams,pfSeamsSampler,vec2f(stitch.x,1.-stitch.y));
 let h=f.r-.5;
 let shade=f.g-.5;
 let scale=length(fwidth(uv.xy));
 var dye=reflectivityOut.surfaceAlbedo;
 var relief=0.;
 var nap=0.;
 var spec=.55;
 roughness=pf.x;
 if(id==0){
  let d=(pf.z-.5)*36.;
  let l=.5+.5*sin(2.11*d+.103*d*abs(d)+g.r*3.3+h*5.+shade*3.2);
  let fold=l*l*l*l*(.62+shade)*pf.w*(1.-smoothstep(.023,.075,scale));
  let up=fragmentInputs.pfFit.z;
  let blood=(f.b-.5)*up;
  dye*=max(vec3f(.17),vec3f(.97,.884,.806)+.31*g.r+vec3f(1.04,1.35,1.48)*shade*up+vec3f(-.42,.18,.39)*blood-vec3f(.19,.29,.34)*fold);
  // Fade microrelief before a texel spans a pore. Keep broad tendons.
  let resolved=1.-smoothstep(.013,.060,scale);
  relief=.000056*g.r*resolved+.00054*h*up-.000106*fold;
  dye*=vec3f(.94,.974,1.01)+vec3f(.048,-.014,-.025)*fold;
  roughness+=g.r*.21+shade*.13*up+.052*fold+.10*blood;
  spec=.48;
 }else if(id==1||id==13){
  let flight=id==13;
  dye+=select(vec3f(.009,.013,.023),vec3f(.004,.007,.011),flight)*f.b;
  dye*=max(vec3f(.17),1.+g.g*vec3f(1.48,1.21,.93)*select(1.,.36,flight)+.72*(s.r-.5)+.84*shade);
  dye=mix(dye,select(vec3f(.14,.078,.046),vec3f(.066,.107,.182),flight),s.g*.60);
  relief=select(.000226,.000093,flight)*g.g+.0007*(s.r-.5)+.00024*s.g+select(.0048,.0031,flight)*h;
  roughness+=.09*g.g-.063*s.g+.04*f.b;
  nap=.10;
  spec=select(.27,.36,flight);
 }else if(id==2){
  dye*=max(.23,1.+.56*g.b+1.22*(s.a-.5)+1.54*shade);
  roughness+=.19*g.b-.147*f.b-.085*shade;
  relief=.000174*g.b+.00105*(s.a-.5)+.011*h;
  let fit=fragmentInputs.pfFit;
  let wrinkle=sin(218.*fit.y+6.*fit.x+2.4*h)*abs(fit.x);
  relief+=.0015*wrinkle;
  dye*=1.+.059*wrinkle;
  spec=.68;
  nap=.185;
 }else if(id==3){
  dye*=1.+1.13*(s.b-.5)+.74*g.b;
  relief=.00070*(s.b-.5)+.00014*g.b;
  nap=.32;
 }else if(id==4){
  let knit=g.a-.015;
  let cover=max(.23,1.+1.64*shade);
  dye*=max(.18,1.+1.87*knit)*cover;
  relief=.00084*knit+.000079*g.b+.00071*shade;
  roughness+=.19*knit-.06*shade;
  spec=.49*cover;
  nap=.2;
 }else if(id==5){
  dye*=.81+.62*g.r+1.16*f.b;
  roughness+=.21*g.r-.16*f.b;
  relief=.00021*g.r+.00091*h;
  nap=.29;
 }else if(id==8){
  dye*=1.+.38*g.r+.14*g.b;
  relief=.00019*g.r;
  roughness+=.24*g.r;
 }else if(id==10){
  // Smoother keratin over the pink nail bed with fine ridges.
  dye=mix(dye,vec3f(.51,.226,.164),.19)*(1.+.032*g.r);
  roughness=clamp(.34+.065*g.r+.046*shade,.25,.43);
  relief=.000012*g.r;
  spec=.76;
 }else if(id==9){
  spec=3.;
 }else{
  let braid=g.b+.44*g.g;
  dye*=1.+.98*braid+.17*g.r;
  relief=.00034*braid;
  nap=.22;
  if(id==11){
   let keeperUV=abs(fabricUV-.5);
   let bars=(1.-smoothstep(.057,.082,abs(keeperUV.y-.135)))*(1.-smoothstep(.31,.36,keeperUV.x));
   dye=mix(dye,vec3f(.41,.51,.108),bars*(.77+.19*g.b));
  }
 }
 let px=dpdx(fragmentInputs.vPositionW);
 let py=dpdy(fragmentInputs.vPositionW);
 let aPF=cross(py,normalW);
 let bPF=cross(normalW,px);
 let determinantPF=dot(px,aPF);
 // Bound height derivatives at UV islands, thin silhouettes and
 // material boundaries. Do not interpret a nail edge as a skin normal.
 let seamPF=max(fwidth(pf.y)*16.,max(length(fwidth(uv.zw)),scale));
 let filteredPF=1.-smoothstep(.038,.21,seamPF);
 let slopePF=(aPF*dpdx(relief)+bPF*dpdy(relief))*filteredPF*sign(determinantPF)/max(abs(determinantPF),1e-10);
 normalW=normalize(normalW-slopePF*inverseSqrt(1.+4.*dot(slopePF,slopePF)));
 let rim=1.-clamp(dot(normalW,viewDirectionW),0.,1.);
 // Thin skin scatters a little warm light back towards the eye.
 // Keep the approximation in the lit lobe so it vanishes in darkness.
 if(id==0){
  let scatter=clamp(.30+.55*rim+.15*fragmentInputs.pfFit.z,0.,1.);
  let thickness=clamp(.56+1.25*(f.g-.5)-.18*pf.w,.15,.94);
  let wrap=saturate(.48-.52*dot(normalW,geometricNormalW)+.62*rim);
  let warmEdge=(1.-thickness)*wrap*rim;
  let skinWrap=(1.-thickness)*(.27+.73*rim);
  dye=mix(dye,vec3f(.56,.24,.143),.10*skinWrap);
  dye*=vec3f(1.)+vec3f(.105,.024,-.024)*scatter+vec3f(.32,.083,.041)*warmEdge;
  roughness+=.055*(1.-rim);
  spec*=.87;
 }
 // Forward scatter from fibres varies with the orientation of the
 // cloth. Retain the folds, including the darker shadow under a cuff.
 let fuzz=nap*rim*(.32+rim)*(.65+.7*fragmentInputs.pfFit.z);
 reflectivityOut.surfaceAlbedo=dye*(1.+fuzz)+vec3f(.032,.036,.042)*fuzz;
 reflectivityOut.colorReflectanceF0*=spec;
 roughness=clamp(roughness,.25,.98);
 microSurface=1.-roughness;`;
