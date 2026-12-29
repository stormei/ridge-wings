// Babylon 9.40 removes a disposed mesh from its primary material. Pass
// overrides can still hold that same mesh through their own meshMap.
// Keep a single hook per aircraft mesh, including the detached deck.
const tracked=new WeakMap();
export function trackMePass(mesh,target){
 let passes=tracked.get(mesh);
 if(!passes){
  passes=new Set();
  tracked.set(mesh,passes);
  mesh.onDisposeObservable.addOnce(()=>{
   for(const id of passes){
    const material=mesh.getMaterialForRenderPass(id);
    if(!material)continue;
    mesh.setMaterialForRenderPass(id,undefined);
    if(material.meshMap)delete material.meshMap[mesh.uniqueId];
   }
   tracked.delete(mesh);
  });
 }
 passes.add(target.renderPassId);
}
