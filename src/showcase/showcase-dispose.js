// Some scene nodes expose a material-like settings object rather than a
// Three material. Only collect actual GPU resources, and release shares once.
export function disposeSceneResources(scene){
 const resources=new Set();
 scene.traverse(node=>{
  if(node.geometry?.isBufferGeometry)resources.add(node.geometry);
  for(const material of Array.isArray(node.material)?node.material:[node.material]){
   if(!material?.isMaterial)continue;
   resources.add(material);
   for(const value of Object.values(material))if(value?.isTexture)resources.add(value);
   for(const uniform of Object.values(material.uniforms??{})){
    const values=Array.isArray(uniform?.value)?uniform.value:[uniform?.value];
    for(const value of values)if(value?.isTexture)resources.add(value);
   }
  }
 });
 resources.forEach(resource=>resource.dispose());
}
