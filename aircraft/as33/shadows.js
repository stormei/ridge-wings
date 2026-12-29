import {Mesh} from '@babylonjs/core/Meshes/mesh.js';

// Strength of the authored cabin bakes under the simulator's dynamic skylight.
const cabinOcclusion=new Map([
 ['cockpit-irradiance',.52],
 ['as33-cabin-contact',.76],
 ['AS33 | cockpit contact accessibility',.80],
 ['AS33 Me | cabin accessibility',.72],
 ['hood-bake',.74],
 ['Instrument seats | cavity profile',.90],
]);

// The glTF loader does not enable shadow casting or receiving on imported meshes.
export function configureAS33Shadows(model,foreground=false){
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  for(const material of materials){
   const strength=cabinOcclusion.get(material.aoMap?.name);
   if(strength!==undefined)material.aoMapIntensity=strength;
  }
  const solid=materials.every(material=>!material.transparent && !(material.transmission>0));
  // Thin bonded tapes sit directly on the painted skin. Their offset is
  // smaller than one shadow texel and cannot produce a resolvable cast shadow.
  const seal=materials.every(material=>material.name==='AS 33 ivory sealing tape');
  for(const material of materials){
   if(/^(Warm white gelcoat|AS 33 fin identification|AS 33 prototype registration)/i.test(material.name))material.shadowSide=Mesh.BACKSIDE;
  }
  const caster=solid && !seal && !/printed.legends|pad.printed|ivory ink/i.test(materials.map(m=>m.name).join(' '));
  mesh.receiveShadow=solid;
  mesh.userData.foregroundCastsShadow=caster;
  mesh.castShadow=caster&&!foreground;
 });
}
