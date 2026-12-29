import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/index.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {RawTexture3D} from '@babylonjs/core/Materials/Textures/rawTexture3D.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart,groundGeometry} from '../scenery/airfield/ground.js';

// Only the older untextured vessel uses the directional visibility volume.
// R6 ships its own baked ORM and colour atlases in the GLB.
class FerryFinish extends MaterialPluginBase {
 getClassName(){return 'FerryFinish';}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
 getSamplers(names){names.push('ferryVisibility');}
 bindForSubMesh(buffer){buffer.setTexture('ferryVisibility',this.volume);}
 getCustomCode(stage){
  if(stage==='vertex')return {
   CUSTOM_VERTEX_DEFINITIONS:'varying ferryPoint: vec3f; varying ferryNormal: vec3f;',
   CUSTOM_VERTEX_MAIN_BEGIN:'vertexOutputs.ferryPoint=vertexInputs.position;vertexOutputs.ferryNormal=vertexInputs.normal;'
  };
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:`
    varying ferryPoint: vec3f;
    varying ferryNormal: vec3f;
    var ferryVisibilitySampler:sampler;
    var ferryVisibility:texture_3d<f32>;`,
   CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
    let ferryP=fragmentInputs.ferryPoint;
    let ferryN=fragmentInputs.ferryNormal;
    let ferryUVW=(ferryP+.49*ferryN-vec3f(-11.,-5.,-56.))/(.6*vec3f(38.,46.,188.));
    let ferryVisibilitySample=textureSample(ferryVisibility,ferryVisibilitySampler,ferryUVW);
    let access=clamp(ferryVisibilitySample.r+2.*dot(ferryVisibilitySample.gba-.5,normalize(ferryN)),0.,1.);
    let streak=.5+.5*sin(ferryP.z*1.42+sin(ferryP.z*.83)+ferryP.x*.36+ferryP.y*.12);
    let wear=streak*(1.-smoothstep(.18,1.1,fwidth(ferryP.z)+fwidth(ferryP.x)));
    ${this.deck?'let lane=(abs(ferryP.x)-2.8)/1.25; surfaceAlbedo*=.92+.08*wear-.13*exp(-lane*lane);':
      this.hull?'let wet=1.-smoothstep(.08,.95,ferryP.y+.12*wear); surfaceAlbedo*=.96+.04*wear-.33*wet;':
      this.paint?'surfaceAlbedo*=1.-.065*wear*(1.-smoothstep(3.,12.,ferryP.y));':''}
    surfaceAlbedo*=mix(.28,1.,access);`,
   CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION:`
    #if defined(REFLECTION) && !defined(UNLIT)
     finalRadianceScaled*=mix(.52,1.,access);
    #endif`
  };
 }
}
async function ferryVolume(scene,signal){
 const response=await fetch('/models/watercraft/mf-vestrefjord.ao.gz',{signal});
 if(!response.ok)throw Error('Ferry ambient occlusion unavailable');
 let bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes[0]===31&&bytes[1]===139){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  bytes=new Uint8Array(await new Response(stream).arrayBuffer());
 }
 if(bytes.length!==38*46*188*4)throw Error('Invalid ferry occlusion volume');
 const volume=new RawTexture3D(bytes,38,46,188,Constants.TEXTUREFORMAT_RGBA,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);
 volume.wrapU=volume.wrapV=volume.wrapR=Texture.CLAMP_ADDRESSMODE;
 volume.gammaSpace=false;
 return volume;
}
function finish(m,volume){
 const hull=m.name.startsWith('Hull'),deck=m.name.startsWith('Vehicle deck');
 const paint=m.name.startsWith('Porcelain')||m.name.startsWith('Signal red'),glass=m.name.startsWith('Marine glazing');
 if(glass||hull||paint){
  m.metallic=0;
  m.clearCoat.isEnabled=true;
  m.clearCoat.intensity=glass?.9:hull?.32:.23;
  m.clearCoat.roughness=glass?.065:hull?.22:.31;
 }
 if(glass){m.roughness=.095;m.indexOfRefraction=1.52;m.albedoColor.scaleInPlace(.38);}
 if(m.name==='Window seals')m.roughness=.87;
 if(m.name==='Galvanized fittings'){m.metallic=.83;m.roughness=.38;}
 if(hull||deck||paint)m.roughness=deck?.91:hull?.39:.36;
 if(volume)Object.assign(new FerryFinish(m,'FerryFinish',210,{},true,true),{volume,hull,deck,paint});
}

// All five bundled models are rigid. Bake their local node transforms once,
// keeping the original Babylon PBR materials and shared packed texture data.
export async function vesselTemplate(renderer,name,signal){
 const {scene}=renderer,legacy=name==='mf-vestrefjord';
 const response=await fetch('/models/watercraft/'+name+'.glb',{signal});
 if(!response.ok)throw Error('Watercraft HTTP '+response.status);
 const source=await LoadAssetContainerAsync(new Uint8Array(await response.arrayBuffer()),scene,
  {pluginExtension:'.glb',rootUrl:'/models/watercraft/',name:name+'.glb'});
 let volume;
 const dispose=()=>{source.dispose();volume?.dispose();};
 try{
  if(legacy)volume=await ferryVolume(scene,signal).catch(error=>{
   if(!signal.aborted)console.warn('Ferry ambient occlusion:',error);
  });
  signal.throwIfAborted();
  const parts=[],min=Vector3.One().scaleInPlace(Infinity),max=min.negate();
  for(const mesh of source.meshes){
   if(!mesh.getTotalVertices())continue;
   mesh.bakeCurrentTransformIntoVertices();
   const geometry=groundGeometry(mesh.getVerticesData('position'),{uv:mesh.getVerticesData('uv'),
    normals:mesh.getVerticesData('normal'),indices:mesh.getIndices()});
   const {min:a,max:b}=geometry.boundingBox;
   min.minimizeInPlaceFromFloats(a.x,a.y,a.z);max.maximizeInPlaceFromFloats(b.x,b.y,b.z);
   const material=mesh.material;
   if(renderer.materials?.processing)material.imageProcessingConfiguration=renderer.materials.processing;
   material.enableSpecularAntiAliasing=true;
   if(legacy)finish(material,volume);
   if(name.startsWith('boat-')){material.roughness=.6;material.metallic=.08;}
   parts.push({geometry,material,name:mesh.name});
  }
  return {center:Vector3.Center(min,max),size:max.subtract(min),dispose,instantiate(){
   const group=new GroundPart();
   group.name=name;
   for(const part of parts){
    const mesh=new GroundPart(part.geometry,part.material);
    mesh.name=part.name;mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
   }
   return group;
  }};
 }catch(error){dispose();throw error;}
}
