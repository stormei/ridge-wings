import {Vector3} from 'three';
import {bakeInstrumentSurround} from '../../src/aircraft/arcus/arcus-asi-reflection.js';

// All seven optical covers share model coordinates and the same material.
// The cube stores local cockpit radiance and radial distance; transparent
// openings retain the environment reflected by the Blender material.
export function createInstrumentOptics(model,renderer,lights,redraw,weatherCube=null){
 const lens=model.getObjectByName('LX9070_bonded_cover_glass');
 const material=lens.material;
 lens.geometry.computeBoundingBox();
 const probe=lens.geometry.boundingBox.getCenter(new Vector3());
 const uniforms={texture:{value:null},previous:{value:null},blend:{value:1},ready:{value:0}};
 const original=material.onBeforeCompile,originalKey=material.customProgramCacheKey;
 material.depthWrite=false;
 material.forceSinglePass=true;
 material.onBeforeCompile=function(shader,renderer){
  original.call(this,shader,renderer);
  if(weatherCube){
   shader.defines.AS33_WEATHER_REFLECTION=1;
   shader.uniforms.panelWeatherCube={value:weatherCube};
  }
  Object.assign(shader.uniforms,{localGlassMap:uniforms.texture,previousGlassMap:uniforms.previous,
   localGlassBlend:uniforms.blend,localGlassReady:uniforms.ready,localGlassOrigin:{value:probe}});
  shader.vertexShader='varying vec3 lensPoint,lensView,lensNormal;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   lensPoint=position;
   lensView=transpose(mat3(modelViewMatrix))*(-mvPosition.xyz);
   lensNormal=normal;
  `);
  shader.fragmentShader='#ifdef AS33_WEATHER_REFLECTION\nuniform samplerCube panelWeatherCube;\n#endif\n'+'varying vec3 lensPoint,lensView,lensNormal; uniform samplerCube localGlassMap,previousGlassMap; uniform vec3 localGlassOrigin; uniform float localGlassReady,localGlassBlend;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 eye=normalize(lensView), N=normalize(lensNormal);
   vec3 ray=reflect(-eye,N), sampleRay=ray, offset=lensPoint-localGlassOrigin;
   float cosine=clamp(abs(dot(eye,N)),0.,1.);
   vec3 f=F_Schlick(material.specularColorBlended,material.specularF90,cosine);
   vec3 reflection=reflectedLight.indirectSpecular;
   #ifdef AS33_WEATHER_REFLECTION
    vec3 worldRay=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
    reflection=textureCube(panelWeatherCube,worldRay,.6).rgb*f;
   #endif
   if(localGlassReady>.5){
    vec4 local=textureCube(localGlassMap,sampleRay);
    for(int i=0;i<2;i++){
     if(local.a<=.25)break;
     float radius=(local.a-.25)*2.5/.75, b=dot(offset,ray);
     float disc=b*b+radius*radius-dot(offset,offset);
     if(disc<=0.)break;
     float t=-b+sqrt(disc);
     if(t<=.002)break;
     sampleRay=normalize(offset+t*ray);
     local=textureCube(localGlassMap,sampleRay);
    }
    if(localGlassBlend<1.)local=mix(textureCube(previousGlassMap,sampleRay),local,localGlassBlend);
    // Filtered texels on an opening contain coverage-weighted cockpit
    // colour. Keep that radiance and admit the sky through the uncovered part.
    float occupied=smoothstep(0.,.25,local.a);
    reflection=reflection*(1.-occupied)+local.rgb*f;
   }
   // Alpha blending transmits the dial beneath the lens. Preserve specular
   // radiance instead of multiplying it by the glass coverage a second time.
   float coverage=clamp(max(max(f.r,f.g),f.b)+diffuseColor.a*.12,.012,.98);
   outgoingLight=(reflectedLight.directSpecular+reflection)/coverage;
   diffuseColor.a=coverage;
   #include <opaque_fragment>
  `);
 };
 material.customProgramCacheKey=()=>weatherCube?'as33-gauge-weather-v2':'as33-gauge-studio-v2';
 material.needsUpdate=true;
 let capture,pending=false,disposed=false;
 function include(o){
  return o.isMesh && !o.material.transparent && /seat|headrest|backrest|sidewall|sill|shoulder_harness|padded_dashboard|stick_grip|cockpit_tub/i.test(o.name);
 }
 return {
  update(enabled,now){
   if(disposed)return;
   if(enabled&&!pending){
    pending=true;
    bakeInstrumentSurround(renderer,model,lights,{lens,probe,uniforms,include,label:'AS 33 panel',isCancelled:()=>disposed}).then(result=>{
     if(disposed)result?.dispose();
     else{capture=result;redraw?.();}
    }).catch(error=>console.error('AS 33 instrument reflection capture failed',error));
   }
   capture?.setEnabled(enabled);
   if(enabled)capture?.update(now);
  },
  dispose(){disposed=true;capture?.dispose();material.onBeforeCompile=original;material.customProgramCacheKey=originalKey;material.needsUpdate=true;}
 };
}
