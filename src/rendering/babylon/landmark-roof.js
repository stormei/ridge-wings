import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {GroundMap} from '../../scenery/airfield/ground.js';

// In an arrival region the mesh world matrix includes the remote site
// transform. Project imagery in the original airport frame instead.
class LandmarkRoof extends MaterialPluginBase {
 getClassName(){return 'LandmarkRoof';}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
 getUniforms(){
  return {ubo:['landmarkRect0','landmarkRect1','landmarkEast','landmarkSouth','roofCut','roofTint']
   .map(name=>({name,size:4,type:'vec4'}))};
 }
 getSamplers(samplers){samplers.push('landmarkPhoto0','landmarkPhoto1');}
 bindForSubMesh(buffer){
  const {roofLayers,roofSplit,roofRatio,roofFrame}=this.data;
  const m=roofFrame?.local.m;
  if(m){
   buffer.updateFloat4('landmarkEast',m[0],m[4],m[8],m[12]);
   buffer.updateFloat4('landmarkSouth',m[2],m[6],m[10],m[14]);
  }else{
   buffer.updateFloat4('landmarkEast',1,0,0,0);
   buffer.updateFloat4('landmarkSouth',0,0,1,0);
  }
  if(roofSplit){
   buffer.updateFloat4('roofCut',roofSplit.x,roofSplit.y,roofSplit.z,1);
   buffer.updateFloat4('roofTint',roofRatio.x,roofRatio.y,roofRatio.z,1);
  }else{
   buffer.updateFloat4('roofCut',0,0,0,0);
   buffer.updateFloat4('roofTint',1,1,1,1);
  }
  for(let i=0;i<2;i++){
   const layer=roofLayers?.[i],rect=layer?.rect.value;
   const texture=layer?.enabled.value&&this.lookup(layer.map.value);
   if(texture)buffer.updateFloat4('landmarkRect'+i,rect.x,rect.y,rect.z,rect.w);
   else buffer.updateFloat4('landmarkRect'+i,0,0,0,0);
   buffer.setTexture('landmarkPhoto'+i,texture||this.lookup(this.empty));
  }
 }
 getCustomCode(stage){
  if(stage==='vertex')return {
   CUSTOM_VERTEX_DEFINITIONS:'varying roofPosition: vec3f;',
   CUSTOM_VERTEX_MAIN_BEGIN:'vertexOutputs.roofPosition=vertexInputs.position;'
  };
  return {
   CUSTOM_FRAGMENT_DEFINITIONS:`
    varying roofPosition: vec3f;
    var landmarkPhoto0Sampler: sampler;
    var landmarkPhoto0: texture_2d<f32>;
    var landmarkPhoto1Sampler: sampler;
    var landmarkPhoto1: texture_2d<f32>;`,
   CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
    let roofLocal=vec4f(fragmentInputs.roofPosition,1.);
    let roofBoundary=dot(roofLocal.xz,uniforms.roofCut.xy)-uniforms.roofCut.z;
    let roofBand=fwidth(roofBoundary);
    surfaceAlbedo*=mix(vec3f(1.),uniforms.roofTint.rgb,uniforms.roofCut.w*(1.-smoothstep(-roofBand,roofBand+.001,roofBoundary)));
    let roofPoint=vec2f(dot(roofLocal,uniforms.landmarkEast),dot(roofLocal,uniforms.landmarkSouth));
    ${[0,1].map(i=>`{
     let rect=uniforms.landmarkRect${i};
     let st=(roofPoint-rect.xy)*rect.zw;
     let sampleRoof=textureSample(landmarkPhoto${i},landmarkPhoto${i}Sampler,vec2f(st.x,1.-st.y));
     let edge=min(st,1.-st);
     if(normalW.y>.62){
      surfaceAlbedo=mix(surfaceAlbedo,sampleRoof.rgb,sampleRoof.a*smoothstep(.01,.065,min(edge.x,edge.y)));
     }
    }`).join('\n')}`
  };
 }
}

export function installLandmarkRoof(material,data,getTexture){
 const plugin=new LandmarkRoof(material,'LandmarkRoof',210,{},true,true);
 plugin.data=data;
 plugin.lookup=getTexture;
 plugin.empty=new GroundMap(new Uint8Array(4),1,1);
 material.onDisposeObservable.addOnce(()=>plugin.empty.dispose());
}
