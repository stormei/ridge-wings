import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {isFlightPBR} from '../babylon/flight-surface.js';
import {FlightMaterial} from '../../aircraft/gltf-materials.js';
import {applyAsk21PanelFinish} from '../../aircraft/ask21/ask21-panel-finish.js';
import {createAsk21VinylTexture} from '../../aircraft/ask21/ask21-vinyl-texture.js';

export function analogInstrumentFinish(name){
 const n=name.toLowerCase().replaceAll('.','');
 if(/^ask21_native_front_(asi|alt|vario|vario2|gmeter|turnslip|compass)_/.test(n)){
  if(/glass|vitre|shadow|face2|digit/.test(n))return null;
  if(/needle|_(gctr|minctr|maxctr)$/.test(n))return 'needle';
  if(/_(face|alt-face|backplane|background|tcscala|scala)$/.test(n))return 'dial';
  if(/_(ring|bezel|body|mc-cready)$/.test(n))return 'bezel';
  return null;
 }
 if(!/^fgi_(asi|alt|vario)_/.test(n)||/glass|shadow|face2/.test(n))return null;
 if(/needle/.test(n))return 'needle';
 // The altimeter's printed face and case share one mesh/atlas.
 if(n==='fgi_alt_altcase')return 'dial';
 if(/case|mc-cready/.test(n))return 'bezel';
 if(/face|base|scale|mc-cready/.test(n))return 'dial';
 return null;
}

export function cockpitFinishKind(name){
 const n=name.toLowerCase().replaceAll('.','');
 if(/^ask21_native_/.test(n)){
  if(/_panelf[12]$/.test(n))return 'panel';
  if(/screws|_57mm-s[1-4]$/.test(n))return 'hardware';
  if(/knob|button|switch|_lever$/.test(n))return 'rubber';
 }
 if(n==='canopyframeint'||/^canopy(front|rear)(frame|bars|left|right)/.test(n))return 'frame';
 if(['interior','interior2','noseint'].includes(n)||/^interior[fr]/.test(n))return 'shell';
 if(/^seat[fr](cushion|rear)$/.test(n)||/^armrest[lr]/.test(n))return 'fabric';
 if(/^stick-(front|rear)$/.test(n)||/^ptt-/.test(n))return 'rubber';
 if(/^(pedal|trim-|airvent|releasecable-)/.test(n))return 'control';
 if(/^(seatcushion|armrest_cushion|backrest|headrest)$/.test(n))return 'fabric';
 if(/^(belt|harness)/.test(n))return 'fabric';
 if(n==='stick_stick_mesh')return 'rubber';
 if(n==='fgi_s3_s3body')return 'instrument-case';
 if(/^(canopywindowscrews|fgi_.*screws)$/.test(n))return 'hardware';
 if(/^fgi_.*(knob|button)/.test(n)||['button','buttonradio','buttonvario','buttonxpdr','pushbuttons'].includes(n))return 'rubber';
 if(['gearlever','speedbrakelever','trimlever','ventilation_lever'].includes(n))return 'control';
 return null;
}

export function createCockpitFinishPass(model,{fabricNormal=null,rubberNormal=null,compositeNormal=null,interiorAo=null,reflection=null,glass=[]}){
 let vinylTexture=null;
 const entries=[],glassBefore=glass.map(m=>({m,opacity:m.opacity,roughness:m.roughness,envMapIntensity:m.envMapIntensity,onBeforeCompile:m.onBeforeCompile,cacheKey:m.customProgramCacheKey,enabled:{value:0}}));
 for(const g of glassBefore){
  g.m.onBeforeCompile=shader=>{
   g.onBeforeCompile.call(g.m,shader);
   shader.uniforms.uInstrumentReflection=g.enabled;
   shader.fragmentShader='uniform float uInstrumentReflection;\n'+shader.fragmentShader;
   // Use the existing physical sky reflection. Keep face-on glass clear;
   // stronger grazing reflections follow the actual lens normal and view.
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float lensGrazing=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
    diffuseColor.a*=mix(1.,mix(.65,2.4,lensGrazing),uInstrumentReflection);
    ${g.m.userData.clearInstrumentLens?`// Alpha controls transmission, not the physical reflected radiance.
    // Compensate straight-alpha blending for the clear lens's specular light.
    outgoingLight/=mix(1.,max(diffuseColor.a,.04),uInstrumentReflection);`:''}
    #include <opaque_fragment>
   `);
  };
  g.m.customProgramCacheKey=()=>`${g.cacheKey.call(g.m)}-instrument-fresnel-${!!g.m.userData.clearInstrumentLens}-v2`;
  g.m.needsUpdate=true;
 }
 model.traverse(mesh=>{
  const analog=analogInstrumentFinish(mesh.name);
  if(mesh.isMesh&&analog){
   const original=mesh.material;
   const finish=source=>{
    const m=source.clone();
    // Printed mechanical dials should respond to cockpit light, not glow
    // like LCDs. Keep their artwork, markings and needle calibration intact.
    if(isFlightPBR(m)){
     m.roughness=analog==='needle'?.48:analog==='bezel'?.48:.82;m.metalness=0;
     m.envMap=reflection;m.envMapIntensity=analog==='needle'?.32:analog==='bezel'?.35:.25;
     // The export assigned the same glossy coat to paint, paper and metal.
     // Removing that coat restores a diffuse printed dial and painted bezel.
     if('clearcoat'in m)m.clearcoat=0;
     // A small readability floor compensates for the compact cockpit's
     // approximate indirect lighting; zero fill crushes the printed scales.
     m.emissiveIntensity=analog==='needle'?.055:analog==='bezel'?0:.085;
     if(mesh.userData.ask21Native&&analog!=='bezel'){m.emissive.set(m.color.r,m.color.g,m.color.b);m.emissiveMap=m.map;}
     const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
     m.onBeforeCompile=shader=>{
      previous.call(m,shader);
      if(analog!=='needle')shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
       diffuseColor.rgb=max(diffuseColor.rgb,vec3(${analog==='dial'?'.018':'.025'}));
      `);
     };
     m.customProgramCacheKey=()=>`${key}-printed-instrument-${analog}-v3`;
    }
    return m;
   };
   entries.push({mesh,original,finished:Array.isArray(original)?original.map(finish):finish(original)});
   return;
  }
  const kind=cockpitFinishKind(mesh.name);if(!mesh.isMesh||!kind)return;
  const original=mesh.material;
  const convert=source=>{
   const surface=kind==='panel'&&/^ask21_native_/i.test(mesh.name)?'coated':'pbr';
   const material=new FlightMaterial({surface,
    name:`Cockpit_${kind}_${mesh.name}`,map:source.map??null,color:source.color?new Color3(source.color.r,source.color.g,source.color.b):Color3.White(),
    side:source.side,roughness:{panel:.78,frame:.48,shell:.62,fabric:.96,rubber:.66,control:.42,hardware:.38,'instrument-case':.52}[kind],metalness:kind==='hardware'?.65:kind==='control'?.12:0,
    envMap:reflection,envMapIntensity:kind==='control'?.35:kind==='hardware'?.5:kind==='fabric'?.08:kind==='frame'?.28:kind==='rubber'?.32:.18,
    normalMap:kind==='fabric'?fabricNormal:kind==='rubber'?rubberNormal:compositeNormal,
    normalScale:Vector2.One().scaleInPlace(kind==='fabric'?.36:kind==='rubber'?.32:kind==='hardware'?.025:.085),
   });
   if(mesh.geometry.attributes.uv1){material.aoMap=interiorAo;material.aoMapIntensity=kind==='frame'?.6:kind==='fabric'?.78:.72;}
   // Preserve authored colours, labels and any painted harness details.
   // The dark parts of the frame atlas represent its rubber/seal treatment.
   material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     ${kind==='frame'?'float seal=1.-smoothstep(.035,.14,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));roughnessFactor=mix(roughnessFactor,.94,seal);':''}
     #ifdef USE_NORMALMAP
      float finishGrain=texture2D(normalMap,vNormalMapUv).r-.5;
      roughnessFactor=clamp(roughnessFactor+finishGrain*.35,.28,.98);
     #endif
    `);
    if(kind==='rubber'||kind==='instrument-case')shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     diffuseColor.rgb=max(diffuseColor.rgb,vec3(.03,.029,.027));
    `);
    if(kind==='panel')shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     // Original black atlas areas represent charcoal paint, not a light void.
     diffuseColor.rgb=max(diffuseColor.rgb,vec3(.045,.043,.04));
    `);
   };
   material.customProgramCacheKey=()=>`cockpit-finish-${kind}-v3`;
   if(kind==='panel'&&/^ask21_native_/i.test(mesh.name)){
    const rim=/panelf1$/i.test(mesh.name);
    if(!vinylTexture)vinylTexture=createAsk21VinylTexture();
    applyAsk21PanelFinish(material,{rim,vinylTexture});
   }
   return material;
  };
  entries.push({mesh,original,finished:Array.isArray(original)?original.map(convert):convert(original)});
 });
 let enabled=null;
 return {
  setEnabled(value){
   if(value===enabled)return;enabled=value;
   for(const e of entries)e.mesh.material=value?e.finished:e.original;
   for(const g of glassBefore){g.enabled.value=value?1:0;g.m.opacity=g.opacity;g.m.roughness=value?.065:g.roughness;g.m.envMapIntensity=value?g.envMapIntensity*2.2:g.envMapIntensity;}
  },
  dispose(){vinylTexture?.dispose();for(const e of entries){e.mesh.material=e.original;for(const m of Array.isArray(e.finished)?e.finished:[e.finished])m.dispose();}for(const g of glassBefore){g.m.opacity=g.opacity;g.m.roughness=g.roughness;g.m.envMapIntensity=g.envMapIntensity;g.m.onBeforeCompile=g.onBeforeCompile;g.m.customProgramCacheKey=g.cacheKey;g.m.needsUpdate=true;}}
 };
}
