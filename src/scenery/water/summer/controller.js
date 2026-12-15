import * as T from 'three';
import {createSpectralGlitterField} from './short-spectrum.js';
import {createWaterCrests} from './crests.js';
import {applySummerOptics} from './optics.js';

export function createSummerFjordController(mesh,mainCamera){
 const flat=mesh.geometry,originalCull=mesh.frustumCulled;
 const bounds=new T.Box3().setFromObject(mesh),b={minX:bounds.min.x,maxX:bounds.max.x,minZ:bounds.min.z,maxZ:bounds.max.z};
 const crests=createWaterCrests(b,mesh.position.y),sunWind={value:12*.514444};
 const adaptive=flat.type==='PlaneGeometry'&&Math.abs(mesh.rotation.z)<1e-6;
 let geometry=null,short=null,enabled=false;
 const ensure=()=>{short??=createSpectralGlitterField();return short;};
 const material=mesh.material,compile=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey.bind(material);
 material.customProgramCacheKey=()=>key()+(enabled?'-summer-spectral-sun-v1':'');
 material.onBeforeCompile=(shader,renderer)=>{
  compile(shader,renderer);if(!enabled)return;
  shader.uniforms.crestMask=shader.uniforms.fjordMask;
  applySummerOptics(shader,{short:ensure(),crests,sunWind});
 };
 const before=mesh.onBeforeRender;
 mesh.onBeforeRender=function(renderer,scene,camera,...args){
  if(enabled&&(!mainCamera||camera===mainCamera)){
   crests.setCamera(camera);camera.getWorldDirection(crests.uniforms.crestCaptureForward.value);crests.uniforms.crestCaptureForward.value.y*=-1;
  }
  return before.call(this,renderer,scene,camera,...args);
 };
 return {setEnabled(value){
  if(enabled===value)return;enabled=value;
  if(enabled){ensure();if(adaptive)geometry??=new T.PlaneGeometry(2,2,128,128);}
  crests.uniforms.crestEnabled.value=enabled&&adaptive?1:0;
  mesh.geometry=enabled&&adaptive?geometry:flat;mesh.frustumCulled=enabled&&adaptive?false:originalCull;
  material.needsUpdate=true;
 },update(renderer,time,knots){
  if(!enabled)return;sunWind.value=knots*.514444;crests.update(time,knots);ensure().update(renderer,time);
 },dispose(){mesh.geometry=flat;geometry?.dispose();short?.dispose();}};
}
