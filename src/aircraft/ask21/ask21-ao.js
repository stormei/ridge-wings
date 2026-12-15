// Baked, short-range contact occlusion. Colour maps, glass and moving gauges
// remain untouched. Materials are borrowed from the existing finish pipeline.
export function createAsk21AoPass(model,{shell,panel}){
 const targets=[],originals=new Map();let disposed=false;
 model.traverse(mesh=>{
  const group=mesh.userData?.ask21AoGroup;
  if(mesh.isMesh&&mesh.geometry.attributes.uv1&&['shell','panel'].includes(group))targets.push({mesh,group});
 });
 for(const texture of [shell,panel])if(texture)texture.channel=1;
 return {
  count:targets.length,
  setEnabled(enabled){
   if(disposed)return;
   for(const {mesh,group}of targets)for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
    if(!material?.isMeshStandardMaterial)continue;
    if(!originals.has(material))originals.set(material,{map:material.aoMap,intensity:material.aoMapIntensity});
    const wanted=enabled?(group==='shell'?shell:panel):originals.get(material).map;
    if(material.aoMap!==wanted){material.aoMap=wanted;material.needsUpdate=true;}
    material.aoMapIntensity=enabled?(group==='shell'?.45:.35):originals.get(material).intensity;
   }
  },
  dispose(){if(disposed)return;disposed=true;for(const [m,original]of originals){m.aoMap=original.map;m.aoMapIntensity=original.intensity;m.needsUpdate=true;}originals.clear();}
 };
}
