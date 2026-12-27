import {shadowFilter,penumbraScale} from './as33-shadow-filter.js';
import {installPilot} from './as33-pilot.js';
import {wingPositionWGSL} from './as33-wing-shadow.js';
import {environmentWGSL} from './as33-pmrem.js';
import {dfg} from './fields/dfg.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {ShadowDepthWrapper} from '@babylonjs/core/Materials/shadowDepthWrapper.js';
import {skyForScene} from './sky.js';
import {atmosphereTier} from './atmosphere-profile.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';

// Keep the GLB coordinates intact, including on merged rigid siblings.
// The knobs and rolled covers share the 0.157 slope of the panel.
const localVarying='\nvarying meLocal: vec3f;\n';
const localVertex={
 CUSTOM_VERTEX_DEFINITIONS:localVarying,
 CUSTOM_VERTEX_MAIN_END:'vertexOutputs.meLocal=vertexInputs.position;'
};
const varyings=localVarying+`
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
// A finish is immutable for the lifetime of the material. Compile only
// its grain and normal response, including the knob axes only on flutes.
const detailStart=`
 let localMM=fragmentInputs.meLocal*1000.0;
 let plane=localMM.xy+localMM.z*vec2f(.357,.791);
 let detailFade=1.0-smoothstep(.42,1.6,length(fwidth(plane)));
 var textureGrain=0.;
 if(detailFade>0.){textureGrain=meGrain(plane*1.8)*detailFade;}
 let broad=meGrain(plane*.119);
 var meTint=1.0;
`;
const matte=`
  roughness=clamp(roughness+.08*textureGrain+.038*broad,.21,.93);
  meTint+=.056*broad+.075*textureGrain;
`;
const leather=`
  var pores=0.;
  if(detailFade>0.){pores=meGrain(plane*.79)*detailFade;}
  let pressure=meGrain(plane*.052);
  meTint+=.085*broad+.12*pores+.045*textureGrain;
  // Worn high spots polish before the valleys in the hide.
  let polish=smoothstep(-.26,.28,pressure+.38*pores);
  roughness=clamp(roughness+pores*.11+textureGrain*.074+.036-.079*polish,.29,.86);
`;
const knob=`
  let part=uniforms.mePart;
  let rel=localMM-part.xyz;
  let knobP=vec2f(rel.x,dot(rel.yz,normalize(vec2f(1.,.157))));
  let radius=length(knobP);
`;
const turned=knob+`
   let tool=sin(radius*36.)*(1.-smoothstep(.025,.11,fwidth(radius)));
   let worn=smoothstep(2.,6.,radius)*(.72+.46*meGrain(plane*.3));
   roughness=clamp(roughness-.028*worn+.031*tool+.054*textureGrain,.21,.79);
   meTint+=.052*broad;
`;
const flutes=knob+`
   let angle=atan2(knobP.y,knobP.x+.00001)*64.;
   let mx=fragmentInputs.meX;
   let my=fragmentInputs.meY;
   let shoulder=smoothstep(.18,.87,abs(dot(normalW,normalize(cross(mx,my)))));
   let coverage=(1.-shoulder)*(1.-smoothstep(1.1,3.4,fwidth(angle)))*smoothstep(2.5,4.5,radius);
   let flute=cos(angle)*coverage;
   let thumb=meGrain(knobP*.37+part.xy);
   let polished=smoothstep(3.2,6.,radius)*(.92+.56*thumb);
   roughness+=.024*shoulder-.082*polished*shoulder;
   roughness=clamp(roughness+.056*flute+.06*textureGrain-.07*polished,.27,.67);
   meTint+=.092*flute+.075*broad;
   let inPlane=normalize(vec3f(-knobP.y,knobP.x,.157*knobP.x)+vec3f(.0001));
   normalW=normalize(normalW+(mx*inPlane.x+my*inPlane.y)*(.089*sin(angle)*coverage));
`;
const details={matte,leather,turned,flutes};
const finishKinds=Object.keys(details);
const detailEnd=`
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
class MotorGlass extends MeEffect{
 getCustomCode(stage){
  if(stage==='vertex')return null;
  return {
   '!var albedoTexture: vec4f=TEXRD\\(albedoSampler,[^;]+;':`
    // Radial compression near the centre of the convex mirror. Preserve
    // the four edges and keep the propeller within the original frustum.
    let frameUV=fragmentInputs.vAlbedoUV-.5;
    let sq=frameUV*frameUV;
    let curvature=vec2f(.088,.137)*(1.-4.*sq.x)*(1.-4.*sq.y);
    let reflectedUV=frameUV*(1.-curvature)+.5;
    var albedoTexture=textureSample(albedoSampler,albedoSamplerSampler,reflectedUV);
    let rim=smoothstep(.445,.50,max(abs(frameUV.x),abs(frameUV.y)));
    albedoTexture=vec4f(albedoTexture.rgb*(.92-.21*rim)+.008*rim,albedoTexture.a);`
  };
 }
}
class Finish extends MeEffect{
 prepareDefines(defines){
  defines.ME_FINISH_KIND=Math.max(0,finishKinds.indexOf(this.data.kind));
 }
 getUniforms(){return vectors('mePart');}
 bindForSubMesh(buffer){
  const c=this.data.center;
  buffer.updateFloat4('mePart',c?.x??0,c?.y??0,c?.z??0,0);
 }
 getCustomCode(stage){
  const axes=this.data?.kind==='flutes';
  if(stage==='vertex')return axes?vertex:localVertex;
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:(axes?varyings:localVarying)+grain,
   [roughnessHook]:roughnessStart+detailStart+(details[this.data?.kind]??matte)+detailEnd
  };
 }
}
class Twill extends MeEffect{
 getCustomCode(stage){
  if(stage==='vertex')return null;
  return {
   '!anisotropicOut=anisotropicBlock\\(\\s*uniforms\\.vAnisotropy,':`
    let bundle=surfaceMetallicOrReflectivityColorMap.r*2.-1.;
    // Reduce the anisotropic lobe when a pixel covers opposing tows.
    let weaveCoverage=1.-.66*smoothstep(.4,1.6,fwidth(bundle));
    let angle=(1.-smoothstep(-.32,.32,bundle))*1.57079633;
    anisotropicOut=anisotropicBlock(vec3f(cos(angle),sin(angle),.61*abs(bundle)*weaveCoverage),`,
   // The metallic factor is zero. The unused blue channel varies
   // resin roughness independently of the fibre lobe below it.
   '!,uniforms\\.vClearCoatParams\\s*\\n':`,vec2f(uniforms.vClearCoatParams.x,
       uniforms.vClearCoatParams.y+${(this.variation??.12).toFixed(4)}*(surfaceMetallicOrReflectivityColorMap.b-.5))
`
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
  if(stage==='vertex')return localVertex;
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:localVarying,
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
     // Wider ambient shadow towards the elevated tip and a contact
     // halo around the pivot. Direct light still uses the moving mesh.
     let shade=min(.74,exp(-dot(off,off)/(.0000048+.0000059*t))*mix(.63,.29,t)
                    +.24*exp(-dot(dial,dial)/.000023));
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
 if(source.userData.meMirror)new MotorGlass(material,'MeMotorGlass');
 if(source.pilotGrain)installPilot(material,object,getTexture);
 const {meFinish,mePointer,wingFlex}=source.userData;
 const printed=mePointer||source.map&&source.name.startsWith('R2 | Print ');
 const opticsSurface=source.userData.meComposite||source.userData.meVent||source.userData.meLens;
 if(state&&((state.lighting&&state.foreground.has(object?.batchSource??object))||opticsSurface)){
  material.maxSimultaneousLights=6;
  if(!object.isInstancedMesh)new FlightEye(material);
 }
 if(state?.airframe.has(object?.batchSource??object)&&skyForScene(scene)){
  const capture=new CabinCapture(material,'MeCapture',{ME_GELCOAT:false});
  capture.source=source;
  capture.sheen=source.userData.meFinish?.kind==='leather' ? .31 : 0;
  capture.dfg=getTexture(dfg);
  capture.cabin=!!object.geometry?.attributes.meDaylight;
  capture.baked=!!source.userData.meVisibility||capture.cabin;
 }
 const {meComposite,meVent,meLens}=source.userData;
 if(state&&skyForScene(scene)&&(meComposite||meVent||meLens)){
  const optics=new Optics(material,'MeOptics',{ME_CANOPY:false});
  optics.source=source;
  optics.dfg=getTexture(dfg);
 }
 if(wingFlex){
  new WingFlex(material,'MeWingFlex').data=wingFlex;
  if(object.isMesh){
   const wrapper=material.shadowDepthWrapper=new ShadowDepthWrapper(material,scene);
   material.onDisposeObservable.addOnce(()=>wrapper.dispose());
  }
 }
 if(meFinish?.kind==='twill'&&source.roughnessMap){
  material.anisotropy.isEnabled=true;
  material.anisotropy.intensity=.55;
  new Twill(material,'MeTwill').variation=meFinish.variation;
 }else if(meFinish)new Finish(material,'MeFinish',{ME_FINISH_KIND:0}).data=meFinish;
 if(printed)new Print(material,'MePrint').data=mePointer;
}

// The aircraft and terrain share the directional shadow generator, but
// use different weather attenuation and cockpit exposure.
function sunUniforms(...properties){
 return vectors('meShadows','meAperture',...properties);
}
function bindSun(buffer,scene,name,sheen=0){
  buffer.setTexture('meCloudTransmission',skyForScene(scene).cloudTransmission);
  const sun=scene.mePass.sun,lamp=scene.lights[0];
  const sky=scene.mePass.lighting?.sky;
  // The seat and rails see the bright canopy opening even when the
  // receiver normal points at the floor. Include diffuse overcast light.
  const cabin=scene.mePass.panelLighting;
  const bounce=cabin?scene.mePass.lighting.returnFlux:0;
  buffer.updateFloat4('meAperture',penumbraScale(sun?.shadow,.00465),penumbraScale(sky?.shadow,.016),cabin?1:0,bounce);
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

const cloudTransmission='\nvar meCloudTransmission:texture_2d<f32>;\n';
function sunLighting(name,glass=false){
 return {
   CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
    let meLocalSun=textureLoad(meCloudTransmission,vec2i(0),0).r;
    ${glass&&atmosphereTier===3?`
    // The composite sheet replaces diffuse lighting and retains only
    // the sun's specular term. The other receivers still use both maps.
    #ifdef ME_CANOPY
     let meSunOnly=true;
    #else
     let meSunOnly=false;
    #endif`:'let meSunOnly=false;'}
    // Rotate the five Vogel taps once per pixel for both shadow maps.
    let phaseMe=6.2831853*fract(52.9829189*fract(dot(fragmentInputs.position.xy,vec2f(.06711056,.00583715))));
    let cMe=cos(phaseMe);
    let sMe=sin(phaseMe);
    let meTurn=mat2x2f(cMe,sMe,-sMe,cMe);`,
   '!shadow=computeShadowWithPCF[35]\\(':
    'shadow=meShadow(!meSunOnly||numLights==0.,meTurn,select(uniforms.meShadows.y,uniforms.meShadows.x,numLights==0.),select(uniforms.meAperture.y,uniforms.meAperture.x,numLights==0.),',
   '!aggShadow\\+=shadow;numLights\\+=1.0;':`
    if(numLights==0.){
     let meDirect=uniforms.${name}.rgb*meLocalSun;
     info.diffuse*=meDirect;
     #ifdef SPECULARTERM
      info.specular*=meDirect;
     #endif
     #ifdef CLEARCOAT
      info.clearCoat=vec4f(info.clearCoat.rgb*meDirect,info.clearCoat.a);
     #endif
    }${glass&&atmosphereTier===3?`
    // Cabin fill lights approximate extended sources. Only the actual
    // solar beam has a small angular size and a sharp specular disc.
    // The probe supplies the broad sky and interior reflections.
    #if defined(ME_CANOPY) && defined(SPECULARTERM)
    else{info.specular=vec3f(0.);}
    #endif`:''}
    aggShadow+=shadow;numLights+=1.0;`,
 };
}

// The cockpit probe stores unprocessed radiance and physical radial depth.
// Alpha zero is the open sky. Mip filtering preserves silhouette coverage.
class CabinCapture extends MeEffect{
 prepareDefines(defines){
  const role=this.source.userData.exteriorFinish;
  defines.ME_GELCOAT=role==='shell'||role==='panel';
 }
 getUniforms(){return sunUniforms('meCapture','meShift','meSunAndSheen');}
 getSamplers(names){names.push('meOutdoor','meDfg','meCloudTransmission');}
 bindForSubMesh(buffer,scene){
  const pass=scene.mePass;
  const p=pass.capturing?pass.captureOrigin:pass.probe;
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
   CUSTOM_FRAGMENT_DEFINITIONS:shadowFilter+skyLookup+cloudTransmission+`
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
     let lost=avg*missing;
     let multi=single*lost/(1.-lost);
     var bent=normalW;
     #ifdef ANISOTROPIC
      let bitangent=anisotropicOut.anisotropicBitangent;
      let across=normalize(cross(cross(bitangent,viewDirectionW),bitangent));
      let amount=1.-anisotropicOut.anisotropy*(1.-roughness);
      bent=normalize(mix(across,normalW,amount*amount*amount*amount));
     #endif
     let meIncident=meRadianceAt(viewDirectionW,bent,roughness);
     var skyFill=outdoorLight(normalW,1.);
     #ifdef ME_GELCOAT
      // The broadest lobe mixes the two hemispheres even on the belly.
      // Restore some of the actual ground colour on downward-facing
      // surfaces. Use world up so the transition follows the bank.
      let earthMe=outdoorLight(vec3f(0.,-1.,0.),1.);
      let underside=1.-smoothstep(-.92,.22,normalW.y);
      skyFill=mix(skyFill,earthMe,.32*underside);
      // Neutral adaptation of white paint under blue skylight. Retain
      // luminance, warm sun, and the colour of mirror-like reflections.
      let whiteLuma=dot(skyFill,vec3f(.2126,.7152,.0722));
      let blueExcess=saturate((skyFill.b-skyFill.r)/max(whiteLuma,.001));
      skyFill=mix(skyFill,vec3f(whiteLuma),.46*blueExcess);
     #endif
     let diffuseReturn=surfaceAlbedo*(1.-single-multi);
     let environmentGain=uniforms.meShift.w*aoOut.ambientOcclusionColor;
     let diffuseIBL=skyFill*diffuseReturn*environmentGain;
     var indirect=meIncident*single+skyFill*multi;
     ${this.sheen?`// Only leather has a sheen lobe. Omit its evaluation on other finishes.
     let soft=smoothstep(.26,.9,1.-nv);
     indirect+=skyFill*diffuseReturn*(uniforms.meSunAndSheen.w*soft);`:''}
     #ifdef CLEARCOAT
      // Let the broad resin lobe ride over the weave while the
      // fibre lobe keeps its own directional normal.
      let coatN=normalize(mix(clearcoatOut.clearCoatNormalW,normalW,.14));
      let coatR=clearcoatOut.clearCoatRoughness;
      let coatUV=vec2f(coatR,saturate(dot(coatN,viewDirectionW)));
      let coatDFG=textureSampleLevel(meDfg,meDfgSampler,coatUV,0.).rg;
      let coat=meRadianceAt(viewDirectionW,coatN,coatR)*(.04*coatDFG.x+coatDFG.y);
      #ifdef ME_GELCOAT
       // Fresnel at the air/resin boundary limits how much of the
       // underlying paint lobe can escape at glancing angles.
       let coatShare=saturate((.04*coatDFG.x+coatDFG.y)*uniforms.meShift.z);
       indirect*=1.-coatShare;
      #endif
      indirect+=coat*uniforms.meShift.z;
     #endif
     finalAmbient+=indirect*environmentGain;
     finalDiffuse+=diffuseIBL*${this.baked?'indirectMe':'vec3f(1.)'};
     ${this.cabin?`// Skip the outdoor lookup outside the sills and pedal well,
     // where the baked transfer weight is zero.
     if(meLight.a>0.){
      let cabinLight=meLight.a*(1.-skyAccess)*uniforms.meAperture.w;
      let beam=uniforms.meRailSun;
      let lateral=clamp(fragmentInputs.access.w,-.5,.5);
      // The opposite white sill becomes a broad source in a bank.
      // Attenuate the returned beam with the same cloud map as direct sun.
      let railFlux=beam.w*meLocalSun*max(.0,beam.y)*max(.0,.49+1.1*lateral);
      let groundRGB=outdoorLight(vec3f(0.,-1.,0.),1.);
      let earth=min(groundRGB,vec3f(.55))*(.12+.14*abs(lateral));
      let rimWeight=smoothstep(.025,.46,skyAccess+.27*max(0.,lateral));
      // Warm fabric and floor return reaches the well. The side closer
      // to the sunlit rail receives a more neutral, brighter return.
      let returnTint=mix(vec3f(1.42,1.18,.89),vec3f(1.27,1.08,.94),rimWeight);
      let fill=returnTint*cabinLight+meLight.a*(earth+vec3f(1.24,1.045,.79)*railFlux*(.84+.72*rimWeight));
      finalDiffuse+=diffuseReturn*fill*aoOut.ambientOcclusionColor;
     }`:''}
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
 ${atmosphereTier===3?`
 // The scenery is already temporally filtered and resolved at cockpit
 // resolution. One bilinear read preserves the fractional refraction
 // offset without applying a second low pass to the whole landscape.
 return textureSampleLevel(meBackground,meBackgroundSampler,uv,0.).rgb;`:`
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
 return mix(low,high,right.y);`}
}
var meInteriorSampler: sampler;
var meInterior: texture_cube<f32>;
var mePanelSampler: sampler;
var mePanel: texture_cube<f32>;
fn currentCapture(d:vec3f,lod:f32)->vec4f{
 return textureSampleLevel(meInterior,meInteriorSampler,cubeUV((uniforms.meCurrentBasis*vec4f(d,0.)).xyz),lod);
}
fn captured(d:vec3f,lod:f32)->vec4f{
 var hit=currentCapture(d,lod);
 if(lod==0.){hit.a=smoothstep(.005,.25,hit.a);}
 return hit;
}
// The instrument face leans 157 mm per metre in glTF coordinates.
// Sample only rays crossing its bounds. Use radial depth to reject
// intervening objects and fade at the curved edges of the board.
fn panelReturn(offset:vec3f,ray:vec3f,primary:vec4f)->vec4f{
 let p=(uniforms.meInverse*vec4f(offset,0.)).xyz+vec3f(0.,.735,-1.35);
 let d=(uniforms.meInverse*vec4f(ray,0.)).xyz;
 let rate=d.z-.157*d.y;
 if(rate<.035||uniforms.meProbe.w<.5){return primary;}
 let t=(-1.013+.157*(p.y-.61)-p.z)/rate;
 let q=p+t*d;
 let span=length((q.xy-vec2f(0.,.58))/vec2f(.20,.19));
 if(t<=0.||span>1.09){return primary;}
 let r=q-vec3f(0.,.687,-1.223);
 let uv=cubeUV((uniforms.mePanelBasis*vec4f(r,0.)).xyz);
 let samplePanel=textureSampleLevel(mePanel,mePanelSampler,uv,.38);
 let depthPanel=(samplePanel.a-.25)/.30;
 let panelMatch=1.-smoothstep(.035,.078,abs(depthPanel-length(r)));
 if(panelMatch==0.){return primary;}
 // Reproject a raised bezel using its captured radial depth. Reject
 // disoccluded texels instead of smearing them across the clear sky.
 let along=dot(r,d);
 let discPanel=along*along+depthPanel*depthPanel-dot(r,r);
 var panelHit=samplePanel;
 if(depthPanel>.02 && discPanel>0. && along>.035){
  let correction=clamp(sqrt(discPanel)-along,-.049,.019);
  let refined=r+correction*d;
  let correctedUV=cubeUV((uniforms.mePanelBasis*vec4f(refined,0.)).xyz);
  let corrected=textureSampleLevel(mePanel,mePanelSampler,correctedUV,.38);
  let error=abs((corrected.a-.25)/.30-length(refined));
  panelHit=mix(samplePanel,corrected,1.-smoothstep(.004,.021,error));
 }
 let confidence=panelMatch*(1.-smoothstep(.94,1.09,span));
 return mix(primary,vec4f(panelHit.rgb,1.),confidence);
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
 // Start at the far intersection with the cabin instead of assuming
 // the capture eye lies on the ray. At oblique views the uncorrected
 // direction often sees clear sky and the depth iteration never starts.
 let axes=vec3f(.34,.45,.69);
 let originMe=((uniforms.meInverse*vec4f(offset,0.)).xyz+vec3f(0.,.096,-.07))/axes;
 let dirMe=(uniforms.meInverse*vec4f(ray,0.)).xyz/axes;
 let aa=dot(dirMe,dirMe);
 let bb=dot(originMe,dirMe);
 let disc=bb*bb-aa*(dot(originMe,originMe)-1.);
 let distanceMe=(sqrt(max(0.,disc))-bb)/aa;
 var lookup=ray;
 if(disc>0.&&distanceMe>.025){
  lookup=normalize(offset+ray*distanceMe);
 }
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
 // Reject a disocclusion at its physical footprint. Do not blend a
 // neighbouring red latch across a clear edge of the canopy.
 let tolerance=clamp(measured*.065,.018,.065);
 var confidence=1.;
 if(radius>0.&&depth>.2501){
  confidence-=smoothstep(tolerance,2.*tolerance,abs(measured-radius));
 }
 // A fully rejected hit contributes neither colour nor coverage.
 if(confidence==0.){return vec4f(0.);}
 let spread=clamp(.0024+.68*r*r,.0024,.013);
 let basis=transpose(uniforms.meInverse);
 let axis=select(basis[1].xyz,basis[0].xyz,abs(dot(lookup,basis[1].xyz))>.9);
 let dx=normalize(cross(lookup,axis))*spread;
 let dy=cross(lookup,dx);
 center.a=smoothstep(.005,.25,center.a);
 let hit=.4*center+.15*(captured(lookup+dx,0.)+captured(lookup-dx,0.)+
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
 let forming=vec2f(sin(dot(sheet,vec3f(21.,16.,6.))),sin(dot(sheet,vec3f(-8.,4.,18.))));
 let ripple=forming.x*forming.y;
 let edgeMe=pow(1.-saturate(abs(dot(normalW,viewDirectionW))),2.);
 var waviness=vec3f(0.);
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
  let curve=p*uniforms.meLens.y*crown*select(1.,1.23,kind==1.)+slope*lip*.32+vec2f(coating,sin(.48*mm.y-.16*mm.x))*.00081;
  normalW=normalize(normalW+fragmentInputs.meX*curve.x+fragmentInputs.meY*curve.y);
  let dx=dpdx(normalW);
  let dy=dpdy(normalW);
  roughness+=.04*lip+.004*coating;
  roughness=sqrt(roughness*roughness+min(.028,.21*(dot(dx,dx)+dot(dy,dy))));
 }else if(kind==0.){
  roughness+=.006+.0035*ripple+.012*edgeMe;
  // Small, sheet-locked slope errors become visible at grazing angles.
  waviness=forming.x*fragmentInputs.meX+forming.y*fragmentInputs.meY;
  normalW=normalize(normalW+(.00022+.0019*edgeMe)*waviness);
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
  let offsetMe=fragmentInputs.vPositionW-uniforms.meProbe.xyz;
  interiorMe=meReflection(offsetMe,rayMe,surfaceRoughness,lens);
  if(!lens){interiorMe=panelReturn(offsetMe,rayMe,interiorMe);}
 }
 // At the canopy rim, give a confident cabin hit more of the
 // reflected lobe. Keep the pilot's forward view and lenses unchanged.
 let oblique=smoothstep(.045,.66,1.-facingMe);
 let weight=mix(select(.94,1.,lens),1.,oblique);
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
 // The outdoor probe has no cabin occlusion. Seen from inside the
 // curved sheet, a narrow patch of that probe stretches over the
 // entire forward view. Use its diffuse band for the missing cabin
 // rays. Preserve the resolved panel, lens and exterior reflections.
 let cabinPane=kind==0. && uniforms.meProbe.w>=0.;
 let skyMe=outdoorLight(mix(rayMe,normalW,rr*rr),select(radiusMe,1.,cabinPane))*uniforms.meLens.z;
 // Balance the outdoor contribution on the uncoated instrument
 // domes separately from the weaker anti-reflective screens.
 let outdoorGain=select(1.,.86,lens&&power>=1.);
 let reflectedMe=(f0*fab.x+power*fab.y)*skyMe*outdoorGain;
 // Two acrylic interfaces return a softer secondary image. Preserve
 // the coated LCD response and keep contrast against bright clouds.
 let innerReturn=.78+.18*oblique*interiorMe.a;
 let interfaces=select(1.+innerReturn*(1.-grazing),1.,lens);
 let interiorDelta=weight*(interfaces*interiorMe.rgb*fresnel-interiorMe.a*reflectedMe);
 var highlight=vec3f(0.);
 #ifdef SPECULARTERM
 highlight=finalSpecularScaled*uniforms.meFilm.rgb;
 #endif
 if(lens){
  let gasket=exp(-max(0.,seat)/.00142);
  var lensAlpha=clamp(mix(.080*power,1.,grazing)+.30*gasket,.01,.98);
  highlight/=1.+max(highlight.r,max(highlight.g,highlight.b))/(.95*power*power);
  let ar=saturate((1.-power)*2.3);
  let film=mix(vec3f(1.),mix(vec3f(.74,.91,1.),vec3f(1.,.79,.97),1.-facingMe),ar);
  let antiReflection=mix(1.,.63+.49*grazing,ar);
  let coated=reflectedMe*film*antiReflection;
  lensAlpha+=.10*exp(-max(.0,seat)/.00185)*(1.-facingMe);
  let glint=lip*lip*power*(.018+coated*.64)*vec3f(.82,.91,1.);
  // Offset the weaker inner-surface reflection across the curved dome.
  // Keep LCD coatings subdued and reuse the already filtered sky.
  let rearRay=normalize(rayMe+(.012+.041*lip)*(fragmentInputs.meX+.37*fragmentInputs.meY));
  let rear=outdoorLight(rearRay,min(.44,radiusMe+.073))*uniforms.meLens.z;
  let ghost=(1.-.8*ar)*(.11+.14*lip)*(f0*fab.x+power*fab.y)*rear*(1.-interiorMe.a);
  let energy=highlight*film+coated+ghost+glint+interiorDelta;
  let peak=max(energy.r,max(energy.g,energy.b))/lensAlpha;
  let coverage=mix(lensAlpha,.63,smoothstep(.40,4.5,peak));
  finalColor=vec4f(energy/coverage,coverage);
 }else if(kind<0.){
  // Air/polymer/air, including repeated internal reflections. Clamp the
  // grazing band on subpixel returns where two edges cover the same pixel.
  let cosine=abs(dot(normalW,viewDirectionW));
  let path=uniforms.meLens.y*inverseSqrt(max(.01,1.-(1.-cosine*cosine)/(eta*eta)));
  let interfaceR=mix(f0.g,1.,pow(1.-cosine,5.));
  let reflectance=min(.49,2.*interfaceR/(1.+interfaceR));
  let attenuation=exp(-5.4*path);
  let veil=1.-(1.-reflectance)*attenuation;
  let bevel=1.-smoothstep(.02,.24,cosine);
  let transmissionTint=vec3f(.78,.93,1.)*(1.-attenuation);
  let glint=skyMe*(reflectance*(.76+.18*bevel));
  finalColor=vec4f((glint+highlight+transmissionTint*finalDiffuse)/veil,veil);
 }else{
  let glimmer=max(0.,dot(viewDirectionW,-uniforms.meSun.xyz));
  let pane=vec2f(sheet.x+.21*sheet.z,sheet.y-.28*sheet.z);
  let stroke=length(pane-vec2f(-.20,.22))*510.;
  let fine=pow(max(0.,cos(stroke+.19*sin(2.7*stroke))),10.);
  // Short, discontinuous polishing arcs, filtered at the pixel
  // footprint. No added opacity away from the solar reflection.
  let envelope=smoothstep(.13,.72,ripple+.32*sin(47.*pane.y+23.*pane.x));
  let scratch=dot(pane,vec2f(826.,-293.))+2.6*forming.y;
  let hairline=pow(max(0.,cos(scratch)),16.)*(1.-smoothstep(.74,2.4,fwidth(scratch)));
  let marks=(fine*(1.-smoothstep(.75,2.4,fwidth(stroke)))+.45*hairline)*envelope;
  let light=uniforms.meSolar.rgb*meLocalSun*(pow(glimmer,85.)*(.0022+.009*edgeMe)+pow(glimmer,22.)*(.00045+.0086*marks));
  if(uniforms.meProbe.w<0.){
   // Unpolarized dielectric Fresnel of the outer acrylic surface.
   // The rear reflection crosses the sheet twice. Sum its internal
   // returns and use the remaining transmission for alpha blending.
   let cosT=sqrt(1.-(1.-facingMe*facingMe)/(eta*eta));
   let rs=(facingMe-eta*cosT)/(facingMe+eta*cosT);
   let rp=(eta*facingMe-cosT)/(eta*facingMe+cosT);
   let primary=.5*(rs*rs+rp*rp);
   let path=uniforms.meLens.y/cosT;
   let trans=exp(-path*vec3f(3.8,2.6,2.1));
   let passThrough=(1.-primary)*(1.-primary)*trans/(1.-primary*primary*trans*trans);
   let secondary=normalize(rayMe+normalW*path*(1.-facingMe)*2.8);
   let rear=outdoorLight(secondary,radiusMe+.026)*uniforms.meLens.z;
   let rim=edgeMe*edgeMe*(.012+.042*grazing);
   let veil=1.-passThrough.g*(1.-rim);
   let reflection=primary*(skyMe+rear*trans*passThrough);
   let edgeReturn=rim*passThrough.g*skyMe*vec3f(.76,.89,.94);
   finalColor=vec4f((light+highlight+reflection+edgeReturn)/veil,veil);
  }else{
   let veil=clamp(mix(.041,1.,grazing),.04,1.);
   finalColor=vec4f((light+highlight+reflectedMe+interiorDelta)/veil,veil);
  }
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
  const u=sunUniforms('meExtent','meLens','meFilm','meSun','meSolar','meSunGain','meProbe','meSample');
  for(const name of ['meInverse','meCurrentBasis','mePanelBasis'])u.ubo.push({name,size:16,type:'mat4'});
  return u;
 }
 getSamplers(names){names.push('meBackground','meInterior','mePanel','meOutdoor','meDfg','meCloudTransmission');}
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
  buffer.updateMatrix('mePanelBasis',pass.panelBasis);
  buffer.updateFloat4('meExtent',l?.centre.x??0,l?.centre.y??0,(l?.size.x??1)*.5,(l?.size.y??1)*.5);
  buffer.updateFloat4('meLens',specularIntensity,l?.sag??this.source.userData.pathMetres??0,envMapIntensity,l?(l.round?1:l.id==='compass'?3:2):meVent?-1:0);
  buffer.updateFloat4('meFilm',c.r,c.g,c.b,this.source.ior);
  buffer.updateFloat4('meSun',sun.x,sun.y,sun.z,0);
  buffer.updateFloat4('meSolar',d.r*lamp.intensity,d.g*lamp.intensity,d.b*lamp.intensity,0);
  buffer.setTexture('meDfg',this.dfg);
  buffer.setTexture('meBackground',pass.transmission);
  buffer.setTexture('meInterior',pass.current);
  buffer.setTexture('mePanel',pass.panel);
  buffer.setTexture('meOutdoor',pass.filtered);
 }
 getCustomCode(stage){
  if(stage==='vertex')return {...receiverOffsets,
   CUSTOM_VERTEX_DEFINITIONS:varyings,
   CUSTOM_VERTEX_MAIN_END:vertex.CUSTOM_VERTEX_MAIN_END+`
   vertexOutputs.position-=vec4f(uniforms.meSample.xy*vertexOutputs.position.w,0.,0.);`};
  return {...sunLighting('meSunGain',true),
   CUSTOM_FRAGMENT_DEFINITIONS:shadowFilter+varyings+cloudTransmission+skyLookup+reflection,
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
     // A slight wedge in the formed acrylic bends the transmitted
     // image mainly at the rim, leaving the central view clear.
     let wedge=(scene.view*vec4f(waviness,0.)).xy*(.042+1.06*edgeMe);
     let uv=clamp(hit.xy/hit.w*.5+.5+wedge/res,.5/res,1.-.5/res);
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
   ${wingPositionWGSL}
   #ifdef NORMAL
    let slope=sign(rest.x)*tip*(3.*t-1.5*t*t)/span;
    var restNormal=(transpose(uniforms.meToLocal)*vec4f(normalUpdated,0.)).xyz;
    restNormal.x-=slope*restNormal.y;
    normalUpdated=normalize((transpose(uniforms.meToModel)*vec4f(restNormal,0.)).xyz);
   #endif`};
 }
}
