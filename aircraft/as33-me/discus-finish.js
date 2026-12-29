import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {lensSampler} from './master-glass.js';
import {applyAS33MeQualityUpholstery,applyAS33MeQualitySurfaceResponse,applyAS33MeInteriorSurfaceResponse} from './quality-finish.js';
import {createDiscusCanopyGlass,createDiscusInstrumentGlass,createDiscusDisplayBacklight} from '../discus2c-rebuild/cockpit-optics.js';
import {filterImportedDiscusMaps} from '../discus2c-rebuild/cockpit-materials.js';
import {createDiscusCanopyReflection} from '../discus2c-rebuild/canopy-reflection.js';

// Share the Discus optical pipeline, retaining the AS33's UVs, maps and geometry.
export function applyAS33MeDiscusFinish(model,{reflection=null,anisotropy=4,panelLighting=true,instrumentsOnly=false}={}){
 const replaced=new Set(),cache=new Map();let covers=0,canopies=0,displays=0;
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const name=mesh.name.toLowerCase().replaceAll('_',' ');
  const canopy=!instrumentsOnly&&/^cast acrylic/i.test(mesh.material.name??'')&&mesh.material.transmission>0;
  const cover=/cover glass/.test(name)&&!/(bevelled|lens seat)/.test(name);
  const analogGaugeLens=cover&&/^(winter asi|airspeed|mechanical vario) (curved )?cover glass$/.test(name);
  const lensProfile=/lx9070|motor|sustainer controller/.test(name)?'nav':/electronic vario/.test(name)?'vario':/radio/.test(name)?'radio':null;
  const profile=/lx9070.*display/.test(name)?'nav':/electronic vario dial/.test(name)?'vario':/vhf radio readout/.test(name)?'radio':/sustainer controller readout/.test(name)?'nav':null;
  const housing=/^(Instrument housings|Instrument seats) \|/.test(mesh.material.name);
  if(instrumentsOnly&&!cover&&!profile&&!housing)return;
  if(canopy||cover||profile){
   const source=mesh.material,key=source.id+':'+(canopy?'canopy':cover?'cover-'+(lensProfile??(analogGaugeLens?'round gauge':'gauge')):'display-'+profile);
   let material=cache.get(key);
   if(!material){
    if(canopy){material=createDiscusCanopyGlass(source,{name:source.name});material.roughness=.012;material.envMap=reflection;}
    else if(cover){
     material=createDiscusInstrumentGlass(source,{name:source.name,pbrMetallicRoughness:{roughnessFactor:analogGaugeLens ? .09 : .13}},{navigation:lensProfile==='nav',display:lensProfile,polished:panelLighting&&!analogGaugeLens});
     if(material.specularColor.copyFrom)material.specularColor.set(.98,.99,1);else material.specularColor.setRGB(.98,.99,1);material.envMap=reflection;
    }else material=createDiscusDisplayBacklight(profile==='nav'?(source.emissiveMap??source.map):source.map,profile);
    material.name=source.name+' · Discus optics';cache.set(key,material);
   }
   mesh.material=material;replaced.add(source);
   if(canopy){mesh.userData.as33Glass=true;canopies++;}
   if(cover){mesh.userData.instrumentGlass=true;covers++;}
   if(profile){mesh.userData.displayBacklight=profile;displays++;}
  }
  for(const material of [].concat(mesh.material)){
   filterImportedDiscusMaps(material,anisotropy);
   if((material.surface||material.isMeshStandardMaterial)&&reflection){material.envMap=reflection;material.envMapIntensity=.9;}
   if(analogGaugeLens)material.envMapIntensity=.72;
   if(housing){
    material.roughness=.46;
    material.metalness=.32;
    material.envMapIntensity=.65;
   }
  }
  // Full cockpit capture excludes the long exterior wings and motor assembly.
  mesh.userData.as33MeReflectionSurface=!canopy&&!cover&&
   /cockpit|seat|headrest|backrest|sidewall|sill|harness|panel|coaming|dash|stick|instrument|dial|radio|readout|display|knob|button|compass|vario|vent|latch|frame/i.test(name)&&
   !/wing|outer panel|inner panel|fuselage|propeller|ea911|mast|tail|stabili|rudder|elevator/i.test(name);
 });
 const active=new Set();model.traverse(mesh=>{if(mesh.isMesh)for(const material of [].concat(mesh.material))active.add(material);});
 for(const material of replaced)if(!active.has(material))material.dispose();
 if(instrumentsOnly)return {canopies,covers,displays};
 if(model.userData.as33ReferenceQuality)applyAS33MeQualityUpholstery(model);
 if(model.userData.as33QualityRevision>=2)applyAS33MeQualitySurfaceResponse(model);
 if(model.userData.as33InteriorRevision>=3)applyAS33MeInteriorSurfaceResponse(model);
 return {canopies,covers,displays};
}

export function createAS33MeDiscusReflection(visual,aircraft,renderer,lights){
 const adapter={model:visual.model,glass:visual.glass,getPilotEye:(out=new Vector3())=>
  // Move the capture inside the free volume above the grip. This leaves the
  // seat, headrest, sill and coaming in view for both eyes and the lenses.
  visual.master?out.set(0,.735,-1.35):out.set(visual.eye.x-visual.model.position.x,
   visual.eye.y-visual.model.position.y,visual.eye.z-visual.model.position.z)};
 return createDiscusCanopyReflection(adapter,aircraft,renderer,lights,{
  include:mesh=>mesh.isMesh&&(mesh.userData.as33MeReflectionSurface||visual.master&&/^(Inner frame|Canopy catch|Canopy surround|Vent \| polished)/.test(mesh.userData.name??''))&&!mesh.material.transparent&&!mesh.material.transmission,
  instrumentSampler:visual.master?lensSampler:null,adaptive:!!visual.master,
  label:'AS33 Me full cockpit'
 });
}
