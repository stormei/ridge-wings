// Replace evaluated Blender surfaces in place. Keep object names, parent pivots,
// animations and the existing live-dial material binding on the main aircraft.
import {as33CockpitFitUrl,loadAS33MeInteriorRefinement} from './interior-refinement.js';
export const as33PanelRefinementUrl=new URL('./AS33-Me-panel-refinement.glb',import.meta.url).href;
export const as33RadioRefinementUrl=new URL('./AS33-Me-radio-refinement.glb',import.meta.url).href;
export const as33QualityRefinementUrl=new URL('./AS33-Me-reference-quality.glb',import.meta.url).href;
export async function loadAS33MeQualityRefinement(model,loader){
 const result=await loadAS33MePanelRefinement(model,loader,as33QualityRefinementUrl);
 model.userData.as33ReferenceQuality=true;
 model.userData.as33QualityRevision=2;
 result.interior=await loadAS33MeInteriorRefinement(model,loader);
 result.cockpitFit=await loadAS33MeInteriorRefinement(model,loader,{url:as33CockpitFitUrl,revision:85,cockpitFit:true});
 return result;
}
export async function loadAS33MeRadioRefinement(model,loader){
 const result=await loadAS33MePanelRefinement(model,loader,as33RadioRefinementUrl);
 model.traverse(object=>{if(/^Radio_key_legend/.test(object.name)||/^Radio key legend/.test(object.name))object.visible=false;});
 return result;
}
export async function loadAS33MePanelRefinement(model,loader,url=as33PanelRefinementUrl){
 const patch=await loader.loadAsync(url),replaced=[];
 const normalized=name=>name.replace(/\s/g,'_').replace(/[\[\].:/]/g,'');
 patch.scene.updateMatrixWorld(true);model.updateMatrixWorld(true);
 const parts=[];patch.scene.traverse(mesh=>{if(mesh.isMesh&&mesh.userData.as33ReplaceName)parts.push(mesh);});
 // Validate every target before touching the aircraft, so a mismatched revision
 // cannot silently display half of the refined instrument.
 const matches=parts.map(part=>{
  const name=part.userData.as33ReplaceName,target=model.getObjectByName(normalized(name))??model.getObjectByName(name);
  if(!target?.isMesh)throw new Error('AS33 panel refinement target missing: '+name);
  return {part,target,name};
 });
 const oldGeometry=new Set(),oldMaterials=new Set();
 for(const {part,target,name}of matches){
  oldGeometry.add(target.geometry);for(const material of [].concat(target.material))oldMaterials.add(material);
  const geometry=part.geometry.clone();geometry.applyMatrix4(part.matrixWorld).applyMatrix4(target.matrixWorld.clone().invert());
  target.geometry=geometry;target.material=part.material;target.userData.panelRefinement=true;replaced.push(name);
 }
 const activeGeometry=new Set(),activeMaterials=new Set();model.traverse(mesh=>{if(mesh.isMesh){activeGeometry.add(mesh.geometry);for(const material of [].concat(mesh.material))activeMaterials.add(material);}});
 for(const geometry of oldGeometry)if(!activeGeometry.has(geometry))geometry.dispose();
 for(const material of oldMaterials)if(!activeMaterials.has(material))material.dispose();
 return {revision:1,replaced};
}
