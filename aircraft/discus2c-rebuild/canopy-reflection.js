import {Vector3,Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {bakeInstrumentSurround} from '../../src/aircraft/arcus/arcus-asi-reflection.js';

// Calibrated against the clear forward canopy in the supplied MSFS video.
// Keep strong grazing reflections while avoiding a dark cockpit-shaped veil.
export const DISCUS_INTERIOR_REFLECTION_STRENGTH=.32;

export function projectDiscusInteriorRay(origin,direction,probe,radius,target=new Vector3()){
 const offset=origin.clone().subtractInPlace(probe),ray=direction.clone().normalize(),b=offset.dot(ray);
 const discriminant=b*b+radius*radius-offset.lengthSquared();if(discriminant<=0)return null;
 const root=Math.sqrt(discriminant),near=-b-root,far=-b+root,t=near>.002?near:far;
 if(t<=.002)return null;
 return target.copyFrom(offset).addInPlace(ray.scale(t)).normalize();
}

export function isDiscusInteriorReflectionMesh(mesh){
 return mesh.isMesh&&mesh.userData.discusInterior===true&&!mesh.material.transmission&&
  !mesh.userData.instrumentGlass&&!mesh.material.transparent;
}

// Depth is kept separate from filtered radiance: blurring depth at a seat/sky
// boundary would smear an opaque cockpit silhouette over a canopy opening.
export const discusInteriorReflectionGLSL=`
 uniform samplerCube uDiscusInterior,uDiscusInteriorPrevious;
 uniform float uDiscusInteriorReady,uDiscusInteriorBlend,uDiscusInteriorStrength;
 uniform mat4 uDiscusViewToInterior;
 uniform vec3 uDiscusInteriorEye;
 vec4 discusInteriorTap(samplerCube source,vec3 ray){
  vec4 sampleColor=textureLod(source,ray,0.0);
  return vec4(sampleColor.rgb,smoothstep(.005,.25,sampleColor.a));
 }
 vec4 discusInteriorRadiance(samplerCube source,vec3 ray,float spread){
  vec3 up=abs(ray.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.);
  vec3 tangent=normalize(cross(ray,up)),bitangent=normalize(cross(ray,tangent));
  vec3 a=tangent*spread,b=bitangent*spread;
  return discusInteriorTap(source,ray)*.4+
   (discusInteriorTap(source,normalize(ray+a))+discusInteriorTap(source,normalize(ray-a))+
    discusInteriorTap(source,normalize(ray+b))+discusInteriorTap(source,normalize(ray-b)))*.15;
 }
 vec4 discusInteriorReflection(vec3 origin,vec3 direction,float roughness){
  vec3 point=(uDiscusViewToInterior*vec4(origin,1.)).xyz;
  vec3 ray=normalize(mat3(uDiscusViewToInterior)*direction),offset=point-uDiscusInteriorEye;
  vec3 sampleRay=ray;float projectedRadius=0.;
  // Reproject nearby surfaces from the actual glass point to the eye-space
  // capture. World coordinates never enter this millimetre-scale operation.
  for(int stepIndex=0;stepIndex<3;stepIndex++){
   vec4 hit=textureLod(uDiscusInterior,sampleRay,0.0);
   if(hit.a<=.2501)break;
   float radius=(hit.a-.25)*2.5/.75,b=dot(offset,ray);
   float discriminant=b*b+radius*radius-dot(offset,offset);
   if(discriminant<=0.)return vec4(0.);
   // A radial shell has two intersections, but only one may correspond to
   // actual captured geometry. Prefer the near hit when its measured depth
   // agrees; otherwise use the supported far hit instead of an invented wall.
   float root=sqrt(discriminant),nearT=-b-root,farT=-b+root;
   float t=farT;
   if(nearT>.002){
    vec3 nearRay=normalize(offset+ray*nearT),farRay=normalize(offset+ray*farT);
    vec4 nearHit=textureLod(uDiscusInterior,nearRay,0.),farHit=textureLod(uDiscusInterior,farRay,0.);
    float nearError=nearHit.a>.2501?abs((nearHit.a-.25)*2.5/.75-radius):1e4;
    float farError=farHit.a>.2501?abs((farHit.a-.25)*2.5/.75-radius):1e4;
    if(nearError<=farError)t=nearT;
   }
   if(t<=.002)return vec4(0.);
   sampleRay=normalize(offset+ray*t);projectedRadius=radius;
  }
  vec4 depth=textureLod(uDiscusInterior,sampleRay,0.0);
  float confidence=1.;
  if(projectedRadius>0.&&depth.a>.2501){
   float measuredRadius=(depth.a-.25)*2.5/.75,tolerance=max(.025,measuredRadius*.08);
   confidence=1.-smoothstep(tolerance,2.*tolerance,abs(measuredRadius-projectedRadius));
  }
  float spread=max(.006,roughness*roughness*1.6);
  vec4 current=discusInteriorRadiance(uDiscusInterior,sampleRay,spread);
  // A completed crossfade needs only the current five taps. The old
  // target may already be rendering another set of faces at this point.
  if(uDiscusInteriorBlend>=1.)return current*confidence;
  vec4 previous=discusInteriorRadiance(uDiscusInteriorPrevious,sampleRay,spread);
  return mix(previous,current,uDiscusInteriorBlend)*confidence;
 }
`;

export function createDiscusCanopyReflection(visual,aircraft,renderer,lights,{include=isDiscusInteriorReflectionMesh,label='Discus full cockpit',instrumentSampler=null,adaptive=false}={}){
 const uniforms={texture:{value:null},previous:{value:null},blend:{value:1},ready:{value:0}};
 const transform={value:Matrix.Identity()},probe=visual.getPilotEye(new Vector3());
 // The aircraft root defines an unscaled coordinate system shared by all
 // moving canopy panels, including the little hatch and sliding window.
 const anchor=visual.model,restores=[],receivers=new Set(visual.glass.map(mesh=>mesh.material));
 visual.model.traverse(mesh=>{if(mesh.isMesh&&mesh.material.userData.instrumentGlass)receivers.add(mesh.material);});
 for(const material of receivers){
  const instrument=material.userData.instrumentGlass===true;
  if(!material.userData.discusCanopy&&!instrument)continue;
  const sampler=instrument&&instrumentSampler;
  const grazing=material.userData.meGrazingReflection===true;
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.onBeforeCompile=function(shader,renderer){
   previous.call(this,shader,renderer);
   Object.assign(shader.uniforms,{uDiscusInterior:uniforms.texture,uDiscusInteriorPrevious:uniforms.previous,
    uDiscusInteriorBlend:uniforms.blend,uDiscusInteriorReady:uniforms.ready,uDiscusInteriorStrength:{value:instrument?1:material.userData.interiorReflectionStrength??DISCUS_INTERIOR_REFLECTION_STRENGTH},
    uDiscusViewToInterior:transform,uDiscusInteriorEye:{value:probe}});
   shader.fragmentShader=discusInteriorReflectionGLSL+(sampler?.glsl??'')+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(uDiscusInteriorReady>.5){
     vec3 eyeDirection=normalize(vViewPosition);
     vec4 cockpit=${sampler?'sampleInstrumentInterior':'discusInteriorReflection'}(-vViewPosition,reflect(-eyeDirection,normal),roughnessFactor);
     float facing=clamp(dot(normal,eyeDirection),0.,1.);
     vec3 fresnel=F_Schlick(material.specularColorBlended,material.specularF90,facing);
     // Local surfaces occlude sky reflections only where the capture sees an
     // actual cockpit surface. Transmission and direct sun stay physical.
     float reflectionWeight=mix(uDiscusInteriorStrength,1.,${grazing?'smoothstep(.06,.80,1.-facing)':'pow(1.-facing,4.)'});
     outgoingLight+=reflectionWeight*(cockpit.rgb*fresnel-cockpit.a*reflectedLight.indirectSpecular)${instrument?'/lensAlpha':''};
    }
    #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>key.call(material)+':discus-interior-cube-v5-'+instrument+'-'+grazing+(sampler?.key??'');material.needsUpdate=true;
  restores.push(()=>{material.onBeforeCompile=previous;material.customProgramCacheKey=key;material.needsUpdate=true;});
 }
 const lastEye=new Vector3(),lastHeading=new Quaternion(),heading=new Quaternion();
 const eye=new Vector3(),body=new Quaternion(),lastBody=new Quaternion();
 let lastSample=null,activity=0;
 let capture,pending=false,disposed=false,enabled=false;
 return {get count(){return capture?.count??0;},get stats(){return {mapping:'depth-corrected cockpit cubemap',faceSize:512,faces:6,...capture?.stats};},
  update(camera,active,now,weatherBusy=false){
   if(disposed)return;enabled=active;
   if(enabled&&!pending){pending=true;
    bakeInstrumentSurround(renderer,visual.model,lights,{lens:anchor,probe,uniforms,
     include,label,resolution:512,cullFaces:adaptive,
     refreshContinuously:true,refreshIntervalMs:500,isCancelled:()=>disposed,
     materialFactory(source){
      const material=source.clone();
      // Keep the same normals, roughness, AO and live screen textures as the
      // cockpit itself; use the weather probe for PBR metals in the capture.
      if(material.surface==='pbr'||material.surface==='coated')material.envMap=source.envMap??visual.glass.find(mesh=>mesh.material.userData.discusCanopy)?.material.envMap??null;
      return material;
     }
    }).then(result=>{if(disposed)result?.dispose();else{capture=result;capture?.setEnabled(enabled);}})
     .catch(error=>{if(!disposed)console.error('Discus cockpit reflection capture failed',error);});
   }
   capture?.setEnabled(enabled);
   camera.updateWorldMatrix(true,false);anchor.updateWorldMatrix(true,false);
   Matrix.FromArray(camera.matrixWorld.elements).multiplyToRef(anchor.node.getWorldMatrix().clone().invert(),transform.value);
   if(adaptive&&enabled){
    transform.value.getTranslationToRef(eye);
    Quaternion.FromRotationMatrixToRef(transform.value,heading);
    anchor.node.getWorldMatrix().decompose(null,body);
    if(lastSample!==null){
     const dt=Math.max(1,now-lastSample);
     const angle=(a,b)=>2*Math.acos(Math.min(1,Math.abs(Quaternion.Dot(a,b))));
     const motion=angle(heading,lastHeading)+angle(body,lastBody)+Vector3.Distance(eye,lastEye)*3.;
     activity=Math.max(Math.min(1,motion*2150/dt),activity*Math.exp(-dt/280));
    }
    lastSample=now;lastEye.copyFrom(eye);lastHeading.copyFrom(heading);lastBody.copyFrom(body);
   }else lastSample=null;
   if(enabled)capture?.update(now,adaptive?activity:null,weatherBusy);
  },dispose(){disposed=true;uniforms.ready.value=0;capture?.dispose();for(const restore of restores)restore();}
 };
}
