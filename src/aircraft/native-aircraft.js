import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_clearcoat.js';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_ior.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/loaders/glTF/glTFFileLoader.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import '@babylonjs/loaders/glTF/2.0/Extensions/ExtrasAsMetadata.js';

// Keep authoring names intact. Each instance owns transforms and animation
// targets. Materials, textures and rigid geometry live with the source.
export async function loadAircraftAsset(scene,url,{processing,canopy}={}){
 if(!scene.useRightHandedSystem)throw Error('Aircraft require the flight right-handed scene');
 const asset=await LoadAssetContainerAsync(url,scene,{pluginExtension:typeof url==='string'&&url.endsWith('.gltf')?'.gltf':'.glb',
  pluginOptions:{gltf:{animationStartMode:0}}});
 // The aircraft render into the same linear HDR target as the terrain.
 // Reuse the flight canopy Fresnel coverage without a second scene capture.
 for(const m of asset.materials){
  if(processing)m.imageProcessingConfiguration=processing;
  m.enableSpecularAntiAliasing=true;
  if(!scene.environmentTexture&&m.metallic!=null)m.metallic*=.68;
  if(!canopy?.(m))continue;
  m.albedoColor.set(.12,.19,.24);
  m.alpha=.063;
  m.transparencyMode=Material.MATERIAL_ALPHABLEND;
  m.useLinearAlphaFresnel=m.useSpecularOverAlpha=m.useRadianceOverAlpha=true;
  m.disableDepthWrite=true;
 }
 const live=new Set();
 let retired=false;
 function instantiate(name){
  if(retired)throw Error('Aircraft asset already released');
  const nodes=asset.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
  const root=new TransformNode(name,scene);
  root.rotationQuaternion=Quaternion.Identity();
  for(const node of nodes.rootNodes)node.parent=root;
  const children=root.getDescendants();
  const names=new Map(children.map(n=>[n.name,n]));
  const meshes=root.getChildMeshes().filter(mesh=>mesh.getTotalVertices());
  for(const mesh of meshes){
   mesh.isPickable=false;
   mesh.layerMask=scene.defaultRenderableLayerMask;
   mesh.computeWorldMatrix(true);
  }
  const instance={root,meshes,nodes,find:key=>names.get(key),
   pose(position,yaw,pitch,roll){
    root.position.set(position.x,position.y,position.z);
    Quaternion.RotationYawPitchRollToRef(yaw,pitch,roll,root.rotationQuaternion);
   },
   bounds(){
    const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate();
    for(const mesh of meshes){
     mesh.computeWorldMatrix(true);
     const box=mesh.getBoundingInfo().boundingBox;
     min.minimizeInPlace(box.minimumWorld);max.maximizeInPlace(box.maximumWorld);
    }
    return {min,max};
   },
   dispose(){
    if(!live.delete(instance))return;
    nodes.dispose();
    root.dispose();
   }};
  live.add(instance);
  return instance;
 }
 return {instantiate,dispose(){
  if(retired)return;
  retired=true;
  for(const instance of live)instance.dispose();
  asset.dispose();
 }};
}
