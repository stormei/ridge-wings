import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const materialKey=name=>name.replace(/^(?:ARCUS_PATCH \| )+/,'').replace(/\.\d{3}$/,'');
function identity(object,patch=false){
 for(let o=object;o;o=o.parent){const key=o.userData[patch?'arcus_patch_node':'simulator_node_name'];if(key)return key;}
 return object.name;
}
// Geometry-only sidecar: the authored hierarchy, controls and materials remain
// on the original aircraft. UV2 is a separate assembled-interior contact bake.
export function createArcusCockpitAssets(scene,contact,artwork=new Map()){
 contact.colorSpace=THREE.NoColorSpace;contact.flipY=false;contact.channel=2;
 contact.minFilter=THREE.LinearMipmapLinearFilter;contact.magFilter=THREE.LinearFilter;
 contact.generateMipmaps=true;contact.anisotropy=4;
 const patches=new Map(),geometries=new Set(),placeholders=new Set();let disposed=false;
 scene.traverse(o=>{if(!o.isMesh)return;geometries.add(o.geometry);
  const mats=Array.isArray(o.material)?o.material:[o.material];
  if(mats.length!==1)throw Error('Arcus patch expects glTF split primitives');
  placeholders.add(mats[0]);const key=identity(o,true)+'|'+materialKey(mats[0].name);
  if(patches.has(key))throw Error('Duplicate Arcus cockpit patch '+key);
  let receiver=false;for(let n=o;n;n=n.parent)receiver ||= !!n.userData.arcus_contact_receiver;
  patches.set(key,{geometry:o.geometry,receiver});
 });
 for(const t of artwork.values()){t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;}
 return {contact,patches,owns:texture=>texture===contact||[...artwork.values()].includes(texture),
  applyArtwork(material){const kind=material.name.match(/^Dial artwork \| (asi|alt|vario|evario|compass|radio|nav)(?:\.|$)/)?.[1]??(material.name==='PBR19 | cockpit operating signs'?'signs':null),map=artwork.get(kind==='asi'&&material.userData.arcusAsiDetail?'asi-front':kind)??artwork.get(kind);if(!map)return false;
   material.map=map;if(material.emissiveMap)material.emissiveMap=map;return true;
  },
  apply(mesh){const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];if(mats.length!==1)return false;
   const patch=patches.get(identity(mesh)+'|'+materialKey(mats[0].name));if(!patch)return false;
   mesh.geometry=patch.geometry;geometries.delete(patch.geometry);
   if(patch.receiver){const m=mats[0].clone();delete m.userData.arcusRuntimeFinished;m.aoMap=contact;m.aoMapIntensity=.85;if(identity(mesh)==='COCKPIT_TUB')m.userData.arcusSidewall=true;mesh.material=m;mesh.userData.arcusContact=true;}
   mesh.userData.arcusCockpitRefined=true;return true;
  },
  dispose(){if(disposed)return;disposed=true;for(const g of geometries)g.dispose();for(const m of placeholders)m.dispose();contact.dispose();for(const t of artwork.values())t.dispose();}
 };
}
export async function loadArcusCockpitAssets(){
 const kinds=['asi','alt','vario','evario','compass','radio','nav','signs'],loader=new THREE.TextureLoader();
 const results=await Promise.allSettled([new GLTFLoader().loadAsync('/models/arcus-s/cockpit-refinement-v1.glb'),loader.loadAsync('/textures/aircraft/arcus-s/cockpit-contact-panel-v3.png'),...kinds.map(k=>loader.loadAsync(`/textures/aircraft/arcus-s/${k==='signs'?'cockpit-signs-v1.png':k==='asi'?'dial-asi-front-v2.png':['alt','vario','evario'].includes(k)?`dial-${k}-v2.png`:`dial-${k}-v1.png`}`))]);
 if(results.some(r=>r.status==='rejected')){
  for(const r of results)if(r.status==='fulfilled'){if(r.value.isTexture)r.value.dispose();else r.value.scene.traverse(o=>{o.geometry?.dispose();for(const m of o.material?Array.isArray(o.material)?o.material:[o.material]:[])m.dispose();});}
  throw Error('Arcus cockpit refinement assets failed to load');
 }
 return createArcusCockpitAssets(results[0].value.scene,results[1].value,new Map(kinds.map((k,i)=>[k,results[i+2].value])));
}
