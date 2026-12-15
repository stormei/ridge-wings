import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {ShadowDepthWrapper} from '@babylonjs/core/Materials/shadowDepthWrapper.js';

// PF vertices blend a single moving control with the stationary airframe.
// All six parts share this palette, including the depth pass.
const channels=['pfGrain','pfWear','pfSeams'];
const joints=['pfGrip','pfLeft','pfRight'];
const varyings=`
varying pfData: vec4f;
varying pfUV: vec4f;
varying pfUp: f32;`;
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
 getAttributes(a){a.push('pfSurface','pfControl','pfAtlas');}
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
   CUSTOM_VERTEX_DEFINITIONS:varyings+`
    attribute pfSurface: vec4f;
    attribute pfControl: vec2f;
    attribute pfAtlas: vec4f;`,
   CUSTOM_VERTEX_UPDATE_POSITION:`
    vertexOutputs.pfData=vertexInputs.pfSurface;
    vertexOutputs.pfUV=vertexInputs.pfAtlas;
    vertexOutputs.pfUp=smoothstep(.06,.74,normalUpdated.y);
    let control=vertexInputs.pfControl;
    if(control.x>.5){
     var bone=uniforms.pfGrip;
     if(control.x>2.5){bone=uniforms.pfRight;}
     else if(control.x>1.5){bone=uniforms.pfLeft;}
     positionUpdated=mix(positionUpdated,(bone*vec4f(positionUpdated,1.)).xyz,control.y);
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
  let up=fragmentInputs.pfUp;
  let blood=(f.b-.5)*up;
  dye*=max(vec3f(.17),vec3f(.97,.884,.806)+.31*g.r+vec3f(1.04,1.35,1.48)*shade*up+vec3f(-.42,.18,.39)*blood-vec3f(.19,.29,.34)*fold);
  relief=.000093*g.r+.00081*h*up-.000159*fold;
  roughness+=g.r*.21+shade*.13*up+.052*fold+.10*blood;
  spec=.48;
 }else if(id==1){
  dye+=vec3f(.043,.081,.124)*f.b;
  dye*=max(vec3f(.17),1.+g.g*vec3f(1.48,1.21,.93)+.86*(s.r-.5)+1.48*shade);
  dye+=vec3f(.016,.019,.02)*max(0.,g.g);
  dye=mix(dye,vec3f(.39,.218,.098)*clamp(dye.b*5.8,.19,1.),s.g*.84);
  relief=.000256*g.g+.00096*(s.r-.5)+.00034*s.g+.0096*h;
  roughness+=.135*g.g-.094*s.g+.07*f.b;
  nap=.32;
 }else if(id==2){
  dye*=max(.23,1.+.56*g.b+1.22*(s.a-.5)+1.54*shade);
  roughness+=.19*g.b-.147*f.b-.085*shade;
  relief=.000174*g.b+.00105*(s.a-.5)+.011*h;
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
  dye*=1.+.053*g.r;
  relief=.000022*g.r;
  spec=.74;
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
 let slopePF=(aPF*dpdx(relief)+bPF*dpdy(relief))*sign(determinantPF)/max(abs(determinantPF),1e-10);
 normalW=normalize(normalW-slopePF*inverseSqrt(1.+4.*dot(slopePF,slopePF)));
 let rim=1.-clamp(dot(normalW,viewDirectionW),0.,1.);
 reflectivityOut.surfaceAlbedo=dye*(1.+nap*rim*rim);
 reflectivityOut.colorReflectanceF0*=spec;
 roughness=clamp(roughness,.25,.98);
 microSurface=1.-roughness;`;
