import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Geometry} from '@babylonjs/core/Meshes/geometry.js';
import {CreateGroundVertexData} from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import {createSpectralGlitterField} from './short-spectrum.js';
import {createWaterCrests} from './crests.js';
import {applySummerOptics} from './optics.js';

export function createSummerFjordController(mesh,mainCamera){
 const flat=mesh.geometry,originalCull=mesh.alwaysSelectAsActiveMesh,scene=mesh.getScene();
 mesh.computeWorldMatrix(true);
 const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
 const b={minX:min.x,maxX:max.x,minZ:min.z,maxZ:max.z};
 const crests=createWaterCrests(b,mesh.position.y),sunWind={value:12*.514444};
 const adaptive=mesh.metadata?.adaptivePlane&&Math.abs(mesh.rotation.z)<1e-6;
 let geometry=null,short=null,enabled=false;
 const ensure=()=>{short??=createSpectralGlitterField(scene);return short;};
 const material=mesh.material,compile=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey.bind(material);
 material.customProgramCacheKey=()=>key()+(enabled?'-summer-spectral-sun-v1':'');
 material.onBeforeCompile=(shader,renderer)=>{
  compile(shader,renderer);if(!enabled)return;
  shader.uniforms.crestMask=shader.uniforms.fjordMask;
  applySummerOptics(shader,{short:ensure(),crests,sunWind});
 };
 const observer=scene.onBeforeRenderObservable.add(()=>{
  const camera=scene.activeCamera;
  if(enabled&&camera&&(!mainCamera||camera===mainCamera)){
   crests.setCamera(camera);
   const direction=crests.uniforms.crestCaptureForward.value;
   Vector3.TransformNormalToRef(Vector3.Forward(scene.useRightHandedSystem),camera.getWorldMatrix(),direction);direction.normalize();direction.y*=-1;
  }
 },-1,true);
 return {setEnabled(value){
  if(enabled===value)return;enabled=value;
  if(enabled){ensure();if(adaptive&&!geometry){
    const data=CreateGroundVertexData({width:2,height:2,subdivisions:128});
    for(let i=0;i<data.positions.length;i+=3){
     data.positions[i+1]=-data.positions[i+2];data.positions[i+2]=0;
    }
    geometry=new Geometry('Fjord crests',scene,data);
   }}
  crests.uniforms.crestEnabled.value=enabled&&adaptive?1:0;
  const next=enabled&&adaptive?geometry:flat;
  if(mesh.geometry!==next){
   // The six indices of the flat surface cannot cover the crest grid.
   mesh.releaseSubMeshes();next.applyToMesh(mesh);
  }
  mesh.alwaysSelectAsActiveMesh=enabled&&adaptive?true:originalCull;
  material.needsUpdate=true;
 },update(renderer,time,knots){
  if(!enabled)return;sunWind.value=knots*.514444;crests.update(time,knots);ensure().update(renderer,time);
 },dispose(){scene.onBeforeRenderObservable.remove(observer);flat.applyToMesh(mesh);geometry?.dispose();short?.dispose();}};
}
