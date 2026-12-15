import {installPilot} from './as33-pilot.js';
import {environmentWGSL} from './as33-pmrem.js';
import {dfg} from './fields/dfg.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {ShadowDepthWrapper} from '@babylonjs/core/Materials/shadowDepthWrapper.js';
import {skyForScene} from './sky.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';

// Keep the GLB coordinates intact, including on merged rigid siblings.
// The knobs and rolled covers share the 0.157 slope of the panel.
const varyings=`
varying meLocal: vec3f;
varying meX: vec3f;
varying meY: vec3f;`;
const vertex={
 CUSTOM_VERTEX_DEFINITIONS:varyings,
 CUSTOM_VERTEX_MAIN_END:`
  vertexOutputs.meLocal=vertexInputs.position;
  vertexOutputs.meX=normalize(finalWorld[0].xyz);
  vertexOutputs.meY=normalize(finalWorld[1].xyz+0.157*finalWorld[2].xyz);`
};
const grain=`
fn meHash(p:vec2f)->f32{
 var a=fract(p.xyx*vec3f(.1031,.11369,.13787));
 a+=vec3f(dot(a,a.yzx+19.19));
 return fract((a.x+a.y)*a.z);
}
fn meGrain(p:vec2f)->f32{
 let i=floor(p);
 let u=fract(p);
 let f=u*u*(3.0-2.0*u);
 return mix(mix(meHash(i),meHash(i+vec2f(1,0)),f.x),
            mix(meHash(i+vec2f(0,1)),meHash(i+1.0),f.x),f.y)-.5;
}`;

// Babylon evaluates reflectivity inside a separate function. Inject here,
// after the maps and before geometry info, anisotropy and both light lobes.
const roughnessHook='!var roughness: f32=reflectivityOut\\.roughness;';
const roughnessStart='var roughness: f32=reflectivityOut.roughness;';
const detail=`
 let localMM=fragmentInputs.meLocal*1000.0;
 let plane=localMM.xy+localMM.z*vec2f(.357,.791);
 let detailFade=1.0-smoothstep(.42,1.6,length(fwidth(plane)));
 var textureGrain=0.;
 if(detailFade>0.){textureGrain=meGrain(plane*1.8)*detailFade;}
 let broad=meGrain(plane*.119);
 var meTint=1.0;
 let part=uniforms.mePart;
 if(part.w<.5){
  roughness=clamp(roughness+.08*textureGrain+.038*broad,.21,.93);
  meTint+=.056*broad+.075*textureGrain;
 }else if(part.w<1.5){
  var pores=0.;
  if(detailFade>0.){pores=meGrain(plane*.79)*detailFade;}
  let pressure=meGrain(plane*.052);
  meTint+=.085*broad+.12*pores+.045*textureGrain;
  roughness=clamp(roughness+pores*.14+pressure*.10+textureGrain*.088,.24,.87);
 }else{
  let rel=localMM-part.xyz;
  let knobP=vec2f(rel.x,dot(rel.yz,normalize(vec2f(1.,.157))));
  let radius=length(knobP);
  if(part.w<2.5){
   let tool=sin(radius*36.)*(1.-smoothstep(.025,.11,fwidth(radius)));
   let worn=smoothstep(2.,6.,radius)*(.72+.46*meGrain(plane*.3));
   roughness=clamp(roughness-.028*worn+.031*tool+.054*textureGrain,.21,.79);
   meTint+=.052*broad;
  }else{
   let angle=atan2(knobP.y,knobP.x+.00001)*64.;
   let mx=fragmentInputs.meX;
   let my=fragmentInputs.meY;
   let shoulder=smoothstep(.18,.87,abs(dot(normalW,normalize(cross(mx,my)))));
   let coverage=(1.-shoulder)*(1.-smoothstep(1.1,3.4,fwidth(angle)))*smoothstep(2.5,4.5,radius);
   let flute=cos(angle)*coverage;
   let thumb=meGrain(knobP*.37+part.xy);
   let polished=smoothstep(3.2,6.,radius)*(.92+.56*thumb);
   roughness+=.034*shoulder-.052*polished*shoulder;
   roughness=clamp(roughness+.056*flute+.06*textureGrain-.07*polished,.27,.67);
   meTint+=.092*flute+.075*broad;
   let inPlane=normalize(vec3f(-knobP.y,knobP.x,.157*knobP.x)+vec3f(.0001));
   normalW=normalize(normalW+(mx*inPlane.x+my*inPlane.y)*(.089*sin(angle)*coverage));
  }
 }
 let nx=dpdx(normalW);
 let ny=dpdy(normalW);
 roughness=sqrt(roughness*roughness+min(.058,.19*(dot(nx,nx)+dot(ny,ny))));
 microSurface=1.-roughness;
 reflectivityOut.surfaceAlbedo*=meTint;`;

class MeEffect extends MaterialPluginBase {
 constructor(material,name,defines={}){super(material,name,205,defines,true,true);}
 getClassName(){return this.name;}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
}
const vectors=(...names)=>({ubo:names.map(name=>({name,size:4,type:'vec4'}))});
class Finish extends MeEffect{
 getUniforms(){return vectors('mePart');}
 bindForSubMesh(buffer){
  const {kind,center:c}=this.data;
  buffer.updateFloat4('mePart',c?.x??0,c?.y??0,c?.z??0,['matte','leather','turned','flutes'].indexOf(kind));
 }
 getCustomCode(stage){
  if(stage==='vertex')return vertex;
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:varyings+grain,
   [roughnessHook]:roughnessStart+detail
  };
 }
}
class Twill extends MeEffect{
 getCustomCode(stage){
  if(stage==='vertex')return null;
  return {
   '!anisotropicOut=anisotropicBlock\\(\\s*uniforms\\.vAnisotropy,':`
    let bundle=surfaceMetallicOrReflectivityColorMap.r*2.-1.;
    let angle=(1.-smoothstep(-.32,.32,bundle))*1.57079633;
    anisotropicOut=anisotropicBlock(vec3f(cos(angle),sin(angle),.45*abs(bundle)),`
  };
 }
}
class Print extends MeEffect{
 getUniforms(){return vectors('mePrint','meHand','meTip');}
 bindForSubMesh(buffer,scene){
  const {tip,origin,rotation:q}=this.data??{};
  const canvas=scene.getEngine().getRenderingCanvas();
  const scale=canvas?.clientWidth?canvas.width/canvas.clientWidth:1;
  const dpr=Math.min(2,globalThis.devicePixelRatio??1);
  const bias=dpr>1.5?Math.max(-.5,Math.log2(scale/dpr)):0;
  buffer.updateFloat4('mePrint',origin?.x??0,origin?.y??0,bias,tip?1:0);
  buffer.updateFloat4('meHand',q?.x??0,q?.y??0,q?.z??0,q?.w??1);
  buffer.updateFloat4('meTip',tip?.x??0,tip?.y??0,0,0);
 }
 getCustomCode(stage){
  if(stage==='vertex')return vertex;
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:varyings,
   '!var albedoTexture: vec4f=TEXRD\\(albedoSampler,[^;]+;':`
    let axis=fragmentInputs.vAlbedoUV-.5;
    let rr=dot(axis,axis)*4.*uniforms.mePrint.w;
    var albedoTexture=textureSampleBias(albedoSampler,albedoSamplerSampler,
     fragmentInputs.vAlbedoUV+uvOffset+axis*(.0028*rr),uniforms.mePrint.z);`,
   CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
    #ifdef ALBEDO
    var meOcclusion=vec4f(1.);
    if(uniforms.mePrint.w>0.){
     let dial=(fragmentInputs.meLocal.xy-uniforms.mePrint.xy)*vec2f(1.,1.01225);
     let sa=dot(uniforms.meHand.xyz,normalize(vec3f(0.,-.157,1.)));
     let c=1.-2.*sa*sa;
     let s=2.*sa*uniforms.meHand.w;
     let tip=mat2x2f(c,s,-s,c)*uniforms.meTip.xy;
     let t=clamp(dot(dial,tip)/max(dot(tip,tip),1.e-10),-.10,1.);
     let off=dial-tip*t;
     let shade=exp(-dot(off,off)/.0000069)*mix(.62,.31,t);
     let barrel=smoothstep(.59,.99,rr);
     meOcclusion=vec4f(1.-.18*barrel,(1.-shade)*(1.-.41*barrel),1.-shade,1.-shade);
     meOcclusion.z*=1.-.45*barrel;
    }
    #endif`,
   CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION:`
    #ifdef ALBEDO
     finalEmissive*=meOcclusion.z;
    #endif`
  };
 }
}

// Compose in CPU double precision before the GPU sees the translation.
// A kilometre-scale float world position can lose an entire display layer.
// Rebind per draw, even when adjacent instrument parts share a material.
class FlightEye extends MaterialPluginBase{
 eye=Matrix.Identity();
 constructor(material){
  super(material,'MeEye',199,{},true,false);
  this.registerForExtraEvents=true;
  this._enable(true);
 }
 getClassName(){return 'MeEye';}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
 getUniforms(){return {ubo:[{name:'meEye',size:16,type:'mat4'}]};}
 hardBindForSubMesh(buffer,scene,engine,sub){
  sub.getRenderingMesh().getWorldMatrix().multiplyToRef(scene.getViewMatrix(),this.eye);
  buffer.updateMatrix('meEye',this.eye);
 }
 getCustomCode(stage){
  if(stage!=='vertex')return null;
  return {CUSTOM_VERTEX_MAIN_END:`
   #ifndef SM_NORMALBIAS
    let cockpitEye=uniforms.meEye*vec4f(positionUpdated,1.);
    vertexOutputs.position=scene.projection*cockpitEye;
   #endif`};
 }
}

export function installMeShaders(material,source,object,getTexture){
 const scene=material.getScene(),state=scene.mePass;
 if(source.pilotGrain)installPilot(material,object,getTexture);
 const opticsSurface=source.userData.meComposite||source.userData.meVent||source.userData.meLens;
 if(state&&((state.lighting&&state.foreground.has(object?.batchSource??object))||opticsSurface)){
  material.maxSimultaneousLights=6;
  if(!object.isInstancedMesh)new FlightEye(material);
 }
 if(state?.airframe.has(object?.batchSource??object)&&skyForScene(scene)){
  const capture=new CabinCapture(material,'MeCapture');
  capture.source=source;
  capture.sheen=source.userData.meFinish?.kind==='leather' ? .31 : 0;
  capture.dfg=getTexture(dfg);
  capture.baked=!!(source.userData.meVisibility||object.geometry?.attributes.meDaylight);
 }
 const {meComposite,meVent,meLens}=source.userData;
 if(state&&skyForScene(scene)&&(meComposite||meVent||meLens)){
  const optics=new Optics(material,'MeOptics',{ME_CANOPY:false});
  optics.source=source;
  optics.dfg=getTexture(dfg);
 }
 const {meFinish,mePointer,wingFlex}=source.userData;
 if(wingFlex){
  new WingFlex(material,'MeWingFlex').data=wingFlex;
  if(object.isMesh){
   const wrapper=material.shadowDepthWrapper=new ShadowDepthWrapper(material,scene);
   material.onDisposeObservable.addOnce(()=>wrapper.dispose());
  }
 }
 if(meFinish?.kind==='twill'&&source.roughnessMap){
  material.anisotropy.isEnabled=true;
  material.anisotropy.intensity=.45;
  new Twill(material,'MeTwill');
 }else if(meFinish)new Finish(material,'MeFinish').data=meFinish;
 if(mePointer||source.map&&source.name.startsWith('R2 | Print '))new Print(material,'MePrint').data=mePointer;
}

// The aircraft and terrain share the directional shadow generator, but
// use different weather attenuation and cockpit exposure.
function bindSun(buffer,scene,name,sheen=0){
  const sun=scene.mePass.sun,lamp=scene.lights[0];
  const sky=scene.mePass.lighting?.sky;
  buffer.updateFloat4('meShadows',sun?.shadow.radius??1,sky?.shadow.radius??1,
   sun?.shadow.normalBias??0,sky?.shadow.normalBias??0);
  if(sun){
   const gain=sun.intensity/Math.max(.001,lamp.intensity);
   buffer.updateFloat4(name,gain*sun.color.r/Math.max(.001,lamp.diffuse.r),
    gain*sun.color.g/Math.max(.001,lamp.diffuse.g),gain*sun.color.b/Math.max(.001,lamp.diffuse.b),sheen);
  }else buffer.updateFloat4(name,1,1,1,sheen);
}
// Three.js shadowmap_vertex and shadowmap_pars_fragment (MIT). Offset
// the receiver along its geometric normal, before normal maps or lens sag.
// The two directional lights occupy slots 0 and 2 around the hemisphere.
const receiverOffsets={};
for(const [slot,channel] of [[0,'z'],[2,'w']]){
 const lhs='vertexOutputs.vPositionFromLight'+slot+'=uniforms.lightMatrix'+slot+'*';
 receiverOffsets['!'+lhs.replaceAll('.','\\.').replace('*','\\*')+'worldPos;']=`
  #ifdef NORMAL
   ${lhs}vec4f(worldPos.xyz+vertexOutputs.vNormalW*uniforms.meShadows.${channel},worldPos.w);
  #else
   ${lhs}worldPos;
  #endif
 `;
}

// Five rotated Vogel samples with hardware bilinear comparison. The
// engine supplies the comparison direction for reversed WebGPU depth.
const shadowFilter=`
fn meShadow(turn:mat2x2f,radius:f32,position:vec4f,depth:f32,
 map:texture_depth_2d,cmp:sampler_comparison,size:vec2f,darkness:f32,falloff:f32)->f32{
 let clip=position.xyz/position.w;
 let uv=clip.xy*.5+.5;
 if(depth<0.||depth>1.||any(uv<vec2f(0.))||any(uv>vec2f(1.))||darkness>=1.){return 1.;}
 var sum=0.;
 ${Array.from({length:5},(_,i)=>{
  const radius=Math.sqrt((i+.5)*.2),angle=i*2.39996323;
  const tap='vec2f('+(radius*Math.cos(angle)).toFixed(10)+','+(radius*Math.sin(angle)).toFixed(10)+')';
  return 'sum+=textureSampleCompareLevel(map,cmp,uv+(turn*'+tap+')*(radius*size.y),clip.z);';
 }).join('\n ')}
 return mix(darkness,1.,sum*.2);
}`;
function sunLighting(name){
 return {
   CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
    // Rotate the five Vogel taps once per pixel for both shadow maps.
    let phaseMe=6.2831853*fract(52.9829189*fract(dot(fragmentInputs.position.xy,vec2f(.06711056,.00583715))));
    let cMe=cos(phaseMe);
    let sMe=sin(phaseMe);
    let meTurn=mat2x2f(cMe,sMe,-sMe,cMe);`,
   '!shadow=computeShadowWithPCF[35]\\(':
    'shadow=meShadow(meTurn,select(uniforms.meShadows.y,uniforms.meShadows.x,numLights==0.),',
   '!aggShadow\\+=shadow;numLights\\+=1.0;':`
    if(numLights==0.){
     info.diffuse*=uniforms.${name}.rgb;
     #ifdef SPECULARTERM
      info.specular*=uniforms.${name}.rgb;
     #endif
     #ifdef CLEARCOAT
      info.clearCoat=vec4f(info.clearCoat.rgb*uniforms.${name}.rgb,info.clearCoat.a);
     #endif
    }
    aggShadow+=shadow;numLights+=1.0;`,
 };
}

// The cockpit probe stores unprocessed radiance and physical radial depth.
// Alpha zero is the open sky. Mip filtering preserves silhouette coverage.
class CabinCapture extends MeEffect{
 getUniforms(){return vectors('meShadows','meCapture','meShift','meSunAndSheen');}
 getSamplers(names){names.push('meOutdoor','meDfg');}
 bindForSubMesh(buffer,scene){
  const p=scene.mePass?.probe;
  buffer.setTexture('meOutdoor',scene.mePass.filtered);
  buffer.setTexture('meDfg',this.dfg);
  bindSun(buffer,scene,'meSunAndSheen',this.sheen);
  const j=scene.mePass?.inFrame?scene.mePass.jitter:null;
  buffer.updateFloat4('meShift',j?.x??0,j?.y??0,this.source.clearcoat??0,this.source.envMapIntensity??1);
  buffer.updateFloat4('meCapture',p?.x??0,p?.y??0,p?.z??0,scene.mePass?.capturing?1:0);
 }
 getCustomCode(stage){
  if(stage==='vertex')return {...receiverOffsets,CUSTOM_VERTEX_MAIN_END:`
   if(uniforms.meCapture.w<.5){
    vertexOutputs.position-=vec4f(uniforms.meShift.xy*vertexOutputs.position.w,0.,0.);
   }`};
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:shadowFilter+skyLookup+`
    fn meRadianceAt(view:vec3f,n:vec3f,r:f32)->vec3f{
     let dir=mix(reflect(-view,n),n,r*r*r*r);
     return outdoorLight(dir,r);
    }`,
   ...sunLighting('meSunAndSheen'),
   CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION:`
    #ifndef UNLIT
     // Three.js lights_physical_pars_fragment and envmap_physical_pars_fragment
     // (MIT). The split-sum table stores GGX scale and bias in RG16F.
     let nv=saturate(dot(normalW,viewDirectionW));
     let fab=textureSampleLevel(meDfg,meDfgSampler,vec2f(roughness,nv),0.).rg;
     let missing=1.-fab.x-fab.y;
     let avg=specularEnvironmentR0+(1.-specularEnvironmentR0)/21.;
     let single=specularEnvironmentR0*fab.x+fab.y;
     let multi=single*avg*missing/(1.-avg*missing);
     var bent=normalW;
     #ifdef ANISOTROPIC
      let bitangent=anisotropicOut.anisotropicBitangent;
      let across=normalize(cross(cross(bitangent,viewDirectionW),bitangent));
      let amount=1.-anisotropicOut.anisotropy*(1.-roughness);
      bent=normalize(mix(across,normalW,amount*amount*amount*amount));
     #endif
     let meIncident=meRadianceAt(viewDirectionW,bent,roughness);
     let skyFill=outdoorLight(normalW,1.);
     let diffuseReturn=surfaceAlbedo*(1.-single-multi);
     let diffuseIBL=skyFill*diffuseReturn*uniforms.meShift.w*aoOut.ambientOcclusionColor;
     var indirect=meIncident*single+skyFill*multi;
     // master-finish adds the hide sheen to indirect specular only.
     let soft=smoothstep(.26,.9,1.-nv);
     indirect+=skyFill*diffuseReturn*(uniforms.meSunAndSheen.w*soft);
     #ifdef CLEARCOAT
      let coatN=clearcoatOut.clearCoatNormalW;
      let coatR=clearcoatOut.clearCoatRoughness;
      let coatUV=vec2f(coatR,saturate(dot(coatN,viewDirectionW)));
      let coatDFG=textureSampleLevel(meDfg,meDfgSampler,coatUV,0.).rg;
      let coat=meRadianceAt(viewDirectionW,coatN,coatR)*(.04*coatDFG.x+coatDFG.y);
      indirect+=coat*uniforms.meShift.z;
     #endif
     finalAmbient+=indirect*uniforms.meShift.w*aoOut.ambientOcclusionColor;
     finalDiffuse+=diffuseIBL*${this.baked?'indirectMe':'vec3f(1.)'};
    #endif`,
   CUSTOM_FRAGMENT_BEFORE_FOG:'let meRadiance=finalColor.rgb;',
   CUSTOM_FRAGMENT_MAIN_END:`
    if(uniforms.meCapture.w>0.){
     let depth=.25+.30*min(2.5,length(fragmentInputs.vPositionW-uniforms.meCapture.xyz));
     fragmentOutputs.color=vec4f(meRadiance,depth);
    }`
  };
 }
}

const reflection=`
var meBackgroundSampler:sampler;
var meBackground:texture_2d<f32>;
// Cubic B-spline reconstruction from Three's transmission_pars_fragment.
// Four bilinear fetches cover the sixteen full-resolution pane texels.
fn throughAcrylic(uv:vec2f,res:vec2f)->vec3f {
 let pixel=uv*res+.5;
 let base=floor(pixel)-.5;
 let f=fract(pixel);
 let a=1.-f;
 let w0=a*a*a/6.;
 let w1=(4.+f*f*(3.*f-6.))/6.;
 let w3=f*f*f/6.;
 let right=1.-w0-w1;
 let lo=(base-w0/(w0+w1))/res;
 let hi=(base+1.+w3/right)/res;
 let low=mix(textureSampleLevel(meBackground,meBackgroundSampler,lo,0.).rgb,
             textureSampleLevel(meBackground,meBackgroundSampler,vec2f(hi.x,lo.y),0.).rgb,right.x);
 let high=mix(textureSampleLevel(meBackground,meBackgroundSampler,vec2f(lo.x,hi.y),0.).rgb,
              textureSampleLevel(meBackground,meBackgroundSampler,hi,0.).rgb,right.x);
 return mix(low,high,right.y);
}
var meInteriorSampler: sampler;
var meInterior: texture_cube<f32>;
var meOldSampler: sampler;
var meOld: texture_cube<f32>;
// Reproject with the current probe's radial depth. Blending depths
// creates a false intersection whenever an instrument moves against sky.
fn currentCapture(d:vec3f,lod:f32)->vec4f{
 return textureSampleLevel(meInterior,meInteriorSampler,cubeUV((uniforms.meCurrentBasis*vec4f(d,0.)).xyz),lod);
}
fn blendCapture(d:vec3f,lod:f32,sampleNow:vec4f)->vec4f{
 var now=sampleNow;
 // The canopy filters five level-zero coverage samples. The lenses
 // reconstruct coverage from the filtered mip's alpha below.
 if(lod==0.){now.a=smoothstep(.005,.25,now.a);}
 if(uniforms.meProbe.w>=1.){return now;}
 var last=textureSampleLevel(meOld,meOldSampler,cubeUV((uniforms.mePreviousBasis*vec4f(d,0.)).xyz),lod);
 if(lod==0.){last.a=smoothstep(.005,.25,last.a);}
 return mix(last,now,uniforms.meProbe.w);
}
fn captured(d:vec3f,lod:f32)->vec4f{
 return blendCapture(d,lod,currentCapture(d,lod));
}
fn meReflection(offset:vec3f,ray:vec3f,r:f32,lens:bool)->vec4f{
 if(uniforms.meProbe.w<0.){return vec4f(0.);}
 let b=dot(offset,ray);
 let offset2=dot(offset,offset);
 if(lens){
  let radii=vec3f(.337,.435,.652);
  let start=((uniforms.meInverse*vec4f(offset,0.)).xyz+vec3f(0.,.096,-.07))/radii;
  let dir=(uniforms.meInverse*vec4f(ray,0.)).xyz/radii;
  let a=dot(dir,dir);
  let v=dot(start,dir);
  let exitT=(-v+sqrt(max(0.,v*v-a*(dot(start,start)-1.))))/a;
  let hint=offset+ray*max(.025,exitT);
  let depth=currentCapture(hint,0.).a;
  let radius=max(.0,(depth-.25)*3.33333);
  let det=b*b+radius*radius-offset2;
  let t=-b+sqrt(max(0.,det));
  let confidence=smoothstep(.002,.05,det)*smoothstep(.01,.12,t)*
                 (1.-smoothstep(.045,.19,abs(length(hint)-radius)));
  let lookup=mix(hint,offset+ray*t,.75*confidence);
  let hit=captured(lookup,clamp(log2(256.*r*r*10.),2.9,5.1));
  return vec4f(hit.rgb,smoothstep(.0,clamp(.25+.30*length(hint),.32,.47),hit.a));
 }
 // Reuse each ray hit for the next intersection and the centre tap.
 var lookup=ray;
 var center=currentCapture(lookup,0.);
 var radius=0.;
 for(var i=0;i<3;i++){
  let hit=center;
  if(hit.a<=.2501){break;}
  radius=(hit.a-.25)/.30;
  let det=b*b+radius*radius-offset2;
  if(det<=0.){return vec4f(0.);}
  let root=sqrt(det);
  let nearT=-b-root;
  let farT=-b+root;
  if(farT<=.002){return vec4f(0.);}
  // Keep the winning intersection's radiance as well as its depth.
  // Sampling that same direction again is redundant.
  lookup=normalize(offset+ray*farT);
  center=currentCapture(lookup,0.);
  if(nearT>.002){
   let nearDir=normalize(offset+ray*nearT);
   let nearHit=currentCapture(nearDir,0.);
   if(center.a<=.2501||(nearHit.a>.2501&&abs(nearHit.a-hit.a)<=abs(center.a-hit.a))){
    lookup=nearDir;
    center=nearHit;
   }
  }
 }
 let depth=center.a;
 let measured=(depth-.25)/.3;
 let tolerance=max(.025,measured*.08);
 var confidence=1.;
 if(radius>0.&&depth>.2501){
  confidence-=smoothstep(tolerance,2.*tolerance,abs(measured-radius));
 }
 let spread=max(.006,r*r*1.6);
 let basis=transpose(uniforms.meInverse);
 let axis=select(basis[1].xyz,basis[0].xyz,abs(dot(lookup,basis[1].xyz))>.9);
 let dx=normalize(cross(lookup,axis))*spread;
 let dy=cross(lookup,dx);
 let hit=.4*blendCapture(lookup,0.,center)+.15*(captured(lookup+dx,0.)+captured(lookup-dx,0.)+
                                      captured(lookup+dy,0.)+captured(lookup-dy,0.));
 return hit*confidence;
}`;

const optics=`
 // Three.js computes the geometry term before the lens perturbs the
 // shading normal. The cabin lookup uses the original surface roughness.
 let deltaNormal=max(abs(dpdx(normalW)),abs(dpdy(normalW)));
 let geometryRoughness=max(deltaNormal.x,max(deltaNormal.y,deltaNormal.z));
 #ifdef ME_CANOPY
  let kind=0.;
 #else
  let kind=uniforms.meLens.w;
 #endif
 let lens=kind>0.;
 let power=uniforms.meLens.x;
 let sheet=fragmentInputs.meLocal;
 let ripple=sin(dot(sheet,vec3f(21.,16.,6.)))*sin(dot(sheet,vec3f(-8.,4.,18.)));
 let edgeMe=pow(1.-saturate(abs(dot(normalW,viewDirectionW))),2.);
 var lip=0.;
 var seat=0.;
 if(lens){
  let radius=uniforms.meExtent.zw;
  let p=(sheet.xy-uniforms.meExtent.xy)/radius;
  let margin=(1.-abs(p))*radius;
  seat=select(min(margin.x,margin.y),(1.-length(p))*radius.x,kind==1.);
  let slope=select(sign(p)*(1.-smoothstep(vec2f(0.),vec2f(.0013),margin)),p,kind==1.);
  lip=1.-smoothstep(.00003,.00135,seat);
  let crown=select(vec2f(1.),vec2f(1.48,.42),kind==3.);
  let mm=p*radius*1000.;
  let coating=sin(dot(mm,vec2f(.71,.24)))*cos(dot(mm,vec2f(-.058,.31)));
  let curve=p*uniforms.meLens.y*crown+slope*lip*.255+vec2f(coating,sin(.48*mm.y-.16*mm.x))*.00081;
  normalW=normalize(normalW+fragmentInputs.meX*curve.x+fragmentInputs.meY*curve.y);
  let dx=dpdx(normalW);
  let dy=dpdy(normalW);
  roughness+=.04*lip+.004*coating;
  roughness=sqrt(roughness*roughness+min(.028,.21*(dot(dx,dx)+dot(dy,dy))));
 }else if(kind==0.){
  roughness+=.006+.0035*ripple+.012*edgeMe;
  normalW=normalize(normalW+.00052*(.12+edgeMe)*vec3f(ripple,-ripple,.22*ripple));
 }
 let surfaceRoughness=roughness;
 roughness=min(1.,max(.0525,roughness)+geometryRoughness);
 microSurface=1.-roughness;`;

const composite=`
 let facingMe=saturate(dot(normalW,viewDirectionW));
 let grazing=pow(1.-facingMe,5.);
 let rayMe=reflect(-viewDirectionW,normalW);
 var interiorMe=vec4f(0.);
 if(kind>=0.){
  interiorMe=meReflection(fragmentInputs.vPositionW-uniforms.meProbe.xyz,rayMe,surfaceRoughness,lens);
 }
 let weight=mix(select(.55,1.,lens),1.,smoothstep(.06,.80,1.-facingMe));
 // Use the authored index of refraction and Three's split-sum DFG
 // for the environment. A resolved interior ray uses Schlick directly.
 let eta=uniforms.meFilm.w;
 let ratio=(eta-1.)/(eta+1.);
 let f0=ratio*ratio*power*uniforms.meFilm.rgb;
 let fresnel=mix(f0,vec3f(power),exp2((-5.55473*facingMe-6.98316)*facingMe));
 let fab=textureSampleLevel(meDfg,meDfgSampler,vec2f(max(.0525,roughness),facingMe),0.).rg;
 // The weather part of the original probe has a 128px footprint.
 // Integrate over the angular footprint of the curved instrument glass.
 let spreadMe=max(length(dpdx(rayMe)),length(dpdy(rayMe)));
 let radiusMe=select(roughness,sqrt(roughness*roughness+max(1./128.,spreadMe)),lens);
 // The cubemap lookup divides by the largest component. A common
 // direction scale cancels, including at the level borders.
 let rr=roughness*roughness;
 let skyMe=outdoorLight(mix(rayMe,normalW,rr*rr),radiusMe)*uniforms.meLens.z;
 // Balance the outdoor contribution on the uncoated instrument
 // domes separately from the weaker anti-reflective screens.
 let outdoorGain=select(1.,.86,lens&&power>=1.);
 let reflectedMe=(f0*fab.x+power*fab.y)*skyMe*outdoorGain;
 let interiorDelta=weight*(interiorMe.rgb*fresnel-interiorMe.a*reflectedMe);
 var highlight=vec3f(0.);
 #ifdef SPECULARTERM
 highlight=finalSpecularScaled*uniforms.meFilm.rgb;
 #endif
 if(lens){
  let gasket=exp(-max(0.,seat)/.00110);
  var lensAlpha=clamp(mix(.080*power,1.,grazing)+.30*gasket,.01,.98);
  highlight/=1.+max(highlight.r,max(highlight.g,highlight.b))/(.95*power*power);
  let ar=saturate((1.-power)*2.3);
  let film=mix(vec3f(1.),mix(vec3f(.89,.96,1.),vec3f(1.,.91,.98),1.-facingMe),ar);
  let coated=reflectedMe*film;
  lensAlpha+=.10*exp(-max(.0,seat)/.00185)*(1.-facingMe);
  let glint=lip*lip*power*(.009+coated*.43)*vec3f(.82,.91,1.);
  let energy=highlight*film+coated+glint+interiorDelta;
  let peak=max(energy.r,max(energy.g,energy.b))/lensAlpha;
  let coverage=mix(lensAlpha,.63,smoothstep(.40,4.5,peak));
  finalColor=vec4f(energy/coverage,coverage);
 }else if(kind<0.){
  let veil=mix(.14,.90,pow(1.-facingMe,3.));
  let scatter=finalDiffuse+surfaceAlbedo*outdoorLight(normalW,1.)*uniforms.meLens.z;
  finalColor=vec4f(.30*scatter+(highlight+reflectedMe)/veil,veil);
 }else{
  let glimmer=max(0.,dot(viewDirectionW,-uniforms.meSun.xyz));
  let pane=vec2f(sheet.x+.21*sheet.z,sheet.y-.28*sheet.z);
  let stroke=length(pane-vec2f(-.20,.22))*510.;
  let fine=pow(max(0.,cos(stroke+.19*sin(2.7*stroke))),10.);
  let marks=fine*(1.-smoothstep(.75,2.4,fwidth(stroke)))*(.5+.5*ripple);
  let light=uniforms.meSolar.rgb*(pow(glimmer,85.)*(.0022+.009*edgeMe)+pow(glimmer,22.)*(.0005+.0048*marks));
  let veil=clamp(mix(.041,1.,grazing),.04,1.);
  finalColor=vec4f((light+highlight+reflectedMe+interiorDelta)/veil,veil);
 }`;

// Babylon renders -Y into face 2 and -Z into face 4 in a right-handed scene.
const skyLookup=`
var meDfgSampler:sampler;
var meDfg:texture_2d<f32>;
fn cubeUV(d:vec3f)->vec3f{return d*vec3f(1.,-1.,-1.);}
${environmentWGSL}`;
class Optics extends MeEffect{
 // Keep the full-screen acrylic program separate from the small domes.
 // Its type is fixed for the material lifetime, even when probes swap.
 prepareDefines(defines){
  defines.ME_CANOPY=!!this.source.userData.meComposite;
 }
 getUniforms(){
  const u=vectors('meShadows','meExtent','meLens','meFilm','meSun','meSolar','meSunGain','meProbe','meSample');
  for(const name of ['meInverse','meCurrentBasis','mePreviousBasis'])u.ubo.push({name,size:16,type:'mat4'});
  return u;
 }
 getSamplers(names){names.push('meBackground','meInterior','meOld','meOutdoor','meDfg');}
 bindForSubMesh(buffer,scene){
  const {specularColor:c,envMapIntensity,specularIntensity,userData:{meVent,meLens:l}}=this.source;
  const pass=scene.mePass;
  const sky=skyForScene(scene);
  const {sun}=sky;
  const lamp=pass.sun??scene.lights[0],d=lamp.color??lamp.diffuse;
  bindSun(buffer,scene,'meSunGain');
  const p=pass.probe;
  buffer.updateFloat4('meProbe',p.x,p.y,p.z,p.w);
  const shift=pass.inFrame?pass.jitter:null;
  buffer.updateFloat4('meSample',shift?.x??0,shift?.y??0,0,0);
  buffer.updateMatrix('meInverse',pass.worldToModel);
  buffer.updateMatrix('meCurrentBasis',pass.currentBasis);
  buffer.updateMatrix('mePreviousBasis',pass.previousBasis);
  buffer.updateFloat4('meExtent',l?.centre.x??0,l?.centre.y??0,(l?.size.x??1)*.5,(l?.size.y??1)*.5);
  buffer.updateFloat4('meLens',specularIntensity,l?.sag??0,envMapIntensity,l?(l.round?1:l.id==='compass'?3:2):meVent?-1:0);
  buffer.updateFloat4('meFilm',c.r,c.g,c.b,this.source.ior);
  buffer.updateFloat4('meSun',sun.x,sun.y,sun.z,0);
  buffer.updateFloat4('meSolar',d.r*lamp.intensity,d.g*lamp.intensity,d.b*lamp.intensity,0);
  buffer.setTexture('meDfg',this.dfg);
  buffer.setTexture('meBackground',pass.transmission);
  buffer.setTexture('meInterior',pass.current);
  buffer.setTexture('meOld',pass.previous);
  buffer.setTexture('meOutdoor',pass.filtered);
 }
 getCustomCode(stage){
  if(stage==='vertex')return {...receiverOffsets,...vertex,
   CUSTOM_VERTEX_MAIN_END:vertex.CUSTOM_VERTEX_MAIN_END+`
   vertexOutputs.position-=vec4f(uniforms.meSample.xy*vertexOutputs.position.w,0.,0.);`};
  return {...sunLighting('meSunGain'),
   CUSTOM_FRAGMENT_DEFINITIONS:shadowFilter+varyings+skyLookup+reflection,
   [roughnessHook]:roughnessStart+optics,CUSTOM_FRAGMENT_BEFORE_FOG:composite,
   CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR:`
    if(kind==0.&&uniforms.meProbe.w>=0.){
     // Project a 3 mm acrylic path in eye space, avoiding cancellation
     // between kilometre-scale world positions during a cross-country flight.
     let pos=(uniforms.meEye*vec4f(fragmentInputs.meLocal,1.)).xyz;
     let n=normalize((scene.view*vec4f(normalW,0.)).xyz);
     let refracted=refract(normalize(pos),n,1./1.49);
     let hit=scene.projection*vec4f(pos+.003*refracted,1.);
     let res=vec2f(textureDimensions(meBackground));
     let uv=clamp(hit.xy/hit.w*.5+.5,.5/res,1.-.5/res);
     let behind=throughAcrylic(uv,res);
     // Restore the glass path's transmission level after Babylon's
     // dielectric energy split. Keep the angular GGX falloff.
     let through=behind*surfaceAlbedo*(1.-f0*fab.x-power*fab.y)/(1.-f0);
     finalColor=vec4f(through+finalColor.rgb*finalColor.a,1.);
    }`};
 }
}

// Bend in model space. Transposing the inverse gives the exact normal
// transform even for a rotated attachment with non-uniform local scale.
class WingFlex extends MeEffect{
 toModel=Matrix.Identity();
 toLocal=Matrix.Identity();
 getUniforms(){
  const u=vectors('meTips');
  for(const name of ['meToModel','meToLocal'])u.ubo.push({name,size:16,type:'mat4'});
  return u;
 }
 bindForSubMesh(buffer){
  const {flexToModel,flexToLocal,flexSpan,flexTips:{value:t}}=this.data;
  Matrix.FromArrayToRef(flexToModel.value.elements,0,this.toModel);
  Matrix.FromArrayToRef(flexToLocal.value.elements,0,this.toLocal);
  buffer.updateMatrix('meToModel',this.toModel);
  buffer.updateMatrix('meToLocal',this.toLocal);
  buffer.updateFloat4('meTips',t.x,t.y,flexSpan.value,0);
 }
 getCustomCode(stage){
  if(stage!=='vertex')return null;
  return {CUSTOM_VERTEX_UPDATE_POSITION:`
   var rest=uniforms.meToModel*vec4f(positionUpdated,1.);
   let span=uniforms.meTips.z-.32;
   let t=clamp((abs(rest.x)-.32)/span,0.,1.);
   let tip=select(uniforms.meTips.y,uniforms.meTips.x,rest.x<0.);
   rest.y+=tip*t*t*(3.-t)/2.;
   positionUpdated=(uniforms.meToLocal*rest).xyz;
   #ifdef NORMAL
    let slope=sign(rest.x)*tip*(3.*t-1.5*t*t)/span;
    var restNormal=(transpose(uniforms.meToLocal)*vec4f(normalUpdated,0.)).xyz;
    restNormal.x-=slope*restNormal.y;
    normalUpdated=normalize((transpose(uniforms.meToModel)*vec4f(restNormal,0.)).xyz);
   #endif`};
 }
}
