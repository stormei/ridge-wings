import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import * as THREE from 'three';

export function createAirspeedContactGeometry(){
 // A 3 mm feathered contact band, not a screen-space halo or full-panel AO.
 const geometry=new THREE.RingGeometry(.0398,.043,64,1);
 const p=geometry.attributes.position,colors=[];
 for(let i=0;i<p.count;i++){
  const radius=Math.hypot(p.getX(i),p.getY(i));
  colors.push(.012,.015,.016,radius<.041?.26:0);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
 return geometry;
}

// Preserve the original 80mm face, artwork and needle calibration.
export function refineLs8Airspeed(model,anisotropy=8){
 const base=model.getObjectByName('FGI_ASI_asibase')??model.getObjectByName('FGI_ASI_asi.base');
 if(!base?.isMesh||base.userData.refinedAsi)return null;
 const source=base.geometry,position=source.getAttribute('position'),indices=source.index;
 if(!position||!indices)return null;
 const kept=[];
 for(let i=0;i<indices.count;i+=3){
  const ids=[indices.getX(i),indices.getX(i+1),indices.getX(i+2)];
  const outer=ids.every(id=>Math.hypot(position.getX(id),position.getY(id))>.0348);
  if(!outer)kept.push(...ids);
 }
 const geometry=source.clone();geometry.setIndex(kept);base.geometry=geometry;
 const original=Array.isArray(base.material)?base.material[0]:base.material;
 const material=original.clone();
 if(material.map){
  material.map=material.map.clone();material.map.generateMipmaps=true;
  material.map.minFilter=THREE.LinearMipmapLinearFilter;
  material.map.magFilter=THREE.LinearFilter;material.map.anisotropy=anisotropy;material.map.needsUpdate=true;
  material.emissiveMap=material.map;
 }
 material.roughness=.86;material.metalness=0;material.envMapIntensity=.12;
 material.emissiveIntensity=.14;base.material=material;
 const profile=[new Vector2(.040,-.0002),new Vector2(.0395,.0042),new Vector2(.037,.0042),new Vector2(.0349,-.0002)];
 const ringGeometry=new THREE.LatheGeometry(profile,128);ringGeometry.rotateX(Math.PI/2);
 const ring=new THREE.Mesh(ringGeometry,new THREE.MeshStandardMaterial({color:0x252a2b,roughness:.48,metalness:.18,envMapIntensity:.35,side:THREE.DoubleSide}));
 ring.name='LS8_ASI_SmoothBezel';ring.receiveShadow=true;base.add(ring);
 ring.layers.mask=base.layers.mask;
 const contactGeometry=createAirspeedContactGeometry();
 const contactMaterial=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const contact=new THREE.Mesh(contactGeometry,contactMaterial);
 contact.name='LS8_ASI_ContactShade';contact.position.z=-.00025;contact.layers.mask=base.layers.mask;base.add(contact);
 const setEnabled=enabled=>{
  contact.visible=enabled;
  ring.material.roughness=enabled?.42:.48;
  ring.material.metalness=enabled?0:.18;
  ring.material.envMapIntensity=enabled?.45:.35;
 };
 setEnabled(true);
 base.userData.refinedAsi=true;
 const dispose=()=>{
  contact.removeFromParent();contactGeometry.dispose();contactMaterial.dispose();
  ring.removeFromParent();ringGeometry.dispose();ring.material.dispose();
  geometry.dispose();material.map?.dispose();material.dispose();
  base.geometry=source;base.material=original;delete base.userData.refinedAsi;
 };
 dispose.setEnabled=setEnabled;
 return dispose;
}
