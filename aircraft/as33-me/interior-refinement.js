import {FlightPart} from '../../src/aircraft/flight-part.js';
import {rebaseGeometry,pivotInParent} from './refinement-geometry.js';
import {bindAS33MeStickGaiter} from './stick-gaiter.js';
export const as33InteriorRefinementUrl=new URL('./AS33-Me-interior-quality.glb',import.meta.url).href;
export const as33CockpitFitUrl=new URL('./AS33-Me-cockpit-fit.glb',import.meta.url).href;
const normalized=name=>name.replace(/\s/g,'_').replace(/[\[\].:/]/g,'');
export async function loadAS33MeInteriorRefinement(model,loader,{url=as33InteriorRefinementUrl,revision=57,cockpitFit=false}={}){
 const revisionKey=cockpitFit?'as33CockpitFitRevision':'as33InteriorRevision';
 const reportKey=cockpitFit?'as33CockpitFitReport':'as33InteriorReport';
 if(model.userData[revisionKey]===revision)return model.userData[reportKey];
 const patch=await loader.loadAsync(url),parts=[],hiddenNames=[];
 patch.scene.updateMatrixWorld(true);model.updateMatrixWorld(true);
 patch.scene.traverse(o=>{
  const {as33ReplaceName,as33AttachTo,as33HideNames}=o.userData;
  if(o.isMesh&&(as33ReplaceName||as33AttachTo))parts.push(o);
  if(as33HideNames)hiddenNames.push(...as33HideNames);
 });
 const find=name=>model.getObjectByName(normalized(name))??model.getObjectByName(name);
 const hidden=hiddenNames.map(name=>{const node=find(name);if(!node)throw new Error('AS33 superseded seat trim missing: '+name);return node;});
 // Validate all material primitives and hinge parents before mutation. Several
 // glTF primitives can share one Blender material; their replacement is unified.
 const matches=parts.map(part=>{
  if(part.userData.as33AttachTo){const parent=find(part.userData.as33AttachTo);if(!parent)throw new Error('AS33 interior attachment missing: '+part.userData.as33AttachTo);return {part,parent};}
  const node=find(part.userData.as33ReplaceName);
  const candidates=node?.isMesh?[node]:node?.children.filter(o=>o.isMesh)??[];
  const targets=candidates.filter(o=>[part.userData.as33SourceMaterial,...(part.userData.as33SourceMaterialAliases??[])].includes(o.material.name));
  if(!targets.length)throw new Error('AS33 interior material target missing: '+part.userData.as33ReplaceName+' / '+part.userData.as33SourceMaterial);
  return {part,node,target:targets[0],redundant:targets.slice(1)};
 });
 const dashboardFit=cockpitFit&&matches.find(({part})=>part.userData.as33DashboardScale!==undefined);
 const freshDashboard=cockpitFit&&matches.find(({part})=>part.userData.as33FreshDashboard);
 if(dashboardFit){
  const {as33DashboardScale:scale,as33DashboardPivot:pivot}=dashboardFit.part.userData;
  if(!Number.isFinite(scale)||scale<=0||!Array.isArray(pivot)||pivot.length!==3||!pivot.every(Number.isFinite)||!dashboardFit.node.parent){
   throw new Error('AS33 dashboard assembly scale or pivot is invalid');
  }
 }
 if(cockpitFit&&model.userData.as33DashboardTransform){
  const {name,position,scale}=model.userData.as33DashboardTransform;
  const panel=find(name);
  panel.position.fromArray(position);panel.scale.fromArray(scale);
  model.updateMatrixWorld(true);
  delete model.userData.as33DashboardTransform;
 }
 if(freshDashboard){
  const rim=find('Instrument hood | padded upper lip');
  for(const child of [...freshDashboard.node.children]){
   if(child===rim||child===freshDashboard.target)continue;
   if(child.userData.as33FreshInstrument){
    child.dispose();child.geometry.dispose();
   }else if(!child.userData.as33RetiredInstrument){
    child.visible=false;
    child.userData.as33RetiredInstrument=true;
    child.name='Retired instrument | '+child.name;
   }
  }
 }
 const oldGeometry=new Set(),oldMaterials=new Set(),replaced=[],added=[];
 for(const {part,target,redundant,parent}of matches){
  const geometry=rebaseGeometry(part,parent??target);
  if(parent){
   const mesh=new FlightPart(part.node.getScene(),part.name,geometry,part.material);
   const {as33InstrumentRole:role,as33InstrumentPivot:pivot}=part.userData;
   mesh.name=role?normalized(role):part.name;
   if(pivot){
    const center=pivotInParent(model,parent,pivot);
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)-center.x,p.getY(i)-center.y,p.getZ(i)-center.z);
    mesh.position.copyFrom(center);
   }
   mesh.userData={...part.userData,as33InteriorDetail:true};parent.attach(mesh);added.push(mesh.name);
  }else{
   oldGeometry.add(target.geometry);oldMaterials.add(target.material);
   target.geometry=geometry;target.material=part.material;target.userData.as33InteriorRefinement=true;
   for(const old of redundant){old.visible=false;old.userData.as33InteriorSuperseded=true;}
   replaced.push(part.userData.as33ReplaceName+' / '+part.userData.as33MaterialSlot);
  }
 }
 const activeGeometry=new Set(),activeMaterials=new Set();model.traverse(o=>{if(o.isMesh){activeGeometry.add(o.geometry);for(const m of [].concat(o.material))activeMaterials.add(m);}});
 for(const geometry of oldGeometry)if(!activeGeometry.has(geometry))geometry.dispose();
 for(const material of oldMaterials)if(!activeMaterials.has(material))material.dispose();
 for(const node of hidden){node.visible=false;node.userData.as33InteriorSuperseded=true;}
 if(dashboardFit){
  const {node,part}=dashboardFit;
  const {as33DashboardScale:scale,as33DashboardPivot:pivot}=part.userData;
  const center=pivotInParent(model,node.parent,pivot);
  model.userData.as33DashboardTransform={name:node.name,position:node.position.asArray(),scale:node.scale.asArray()};
  node.position.subtractInPlace(center).scaleInPlace(scale).addInPlace(center);
  node.scale.scaleInPlace(scale);
  node.updateMatrixWorld(true);
 }
 model.userData[revisionKey]=revision;
 if(revision>=23&&replaced.some(name=>name.startsWith('Stick | waisted leather handgrip /')))bindAS33MeStickGaiter(model);
 return model.userData[reportKey]={revision,replaced,added,hidden:hiddenNames};
}
