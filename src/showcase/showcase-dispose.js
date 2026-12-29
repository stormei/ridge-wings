import {Material} from '@babylonjs/core/Materials/material.js';

// Scene meshes can share geometry, materials and textures. Collect first,
// since disposing geometry mutates its meshes and the scene's registries.
export function disposeSceneResources(scene){
 const resources=new Set();
 for(const node of scene.meshes){
  if(node.geometry)resources.add(node.geometry);
  for(const material of node.material?.subMaterials??[node.material]){
   if(!(material instanceof Material))continue;
   resources.add(material);
   for(const texture of material.getActiveTextures())resources.add(texture);
  }
 }
 for(const resource of resources)resource.dispose();
}
