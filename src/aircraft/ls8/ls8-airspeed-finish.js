import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {FlightPart} from '../flight-part.js';
import {FlightMaterial} from '../gltf-materials.js';
import {FlightStream} from '../flight-geometry.js';
import {dialProfile} from '../instrument-geometry.js';

export function createAirspeedContactGeometry(){
 // A 3 mm feathered contact band, not a screen-space halo or full-panel AO.
 const geometry=dialProfile([[.0398,0],[.043,0]]);
 const p=geometry.attributes.position,colors=[];
 for(let i=0;i<p.count;i++){
  const radius=Math.hypot(p.getX(i),p.getY(i));
  colors.push(.012,.015,.016,radius<.041?.26:0);
 }
 geometry.setAttribute('color',new FlightStream(Float32Array.from(colors),4));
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
 const geometry=source.clone();geometry.index=new FlightStream(Uint32Array.from(kept),1);base.geometry=geometry;
 const original=Array.isArray(base.material)?base.material[0]:base.material;
 const material=original.clone();
 if(material.map){
  material.map=material.map.clone();material.map.generateMipmaps=true;
  material.map.samplingMode=Constants.TEXTURE_TRILINEAR_SAMPLINGMODE;
  material.map.anisotropy=anisotropy;material.map.needsUpdate=true;
  material.emissiveMap=material.map;
 }
 material.roughness=.86;material.metalness=0;material.envMapIntensity=.12;
 material.emissiveIntensity=.14;base.material=material;
 const scene=model.node.getScene();
 const ringGeometry=dialProfile([[.0349,-.0002],[.037,.0042],[.0395,.0042],[.040,-.0002]],128);
 const ring=new FlightPart(scene,'LS8_ASI_SmoothBezel',ringGeometry,new FlightMaterial({color:Color3.FromHexString('#252a2b').toLinearSpace(true),roughness:.48,metalness:.18,envMapIntensity:.35,side:Mesh.DOUBLESIDE}));
 ring.receiveShadow=true;base.attach(ring);
 ring.layers.mask=base.layers.mask;
 const contactGeometry=createAirspeedContactGeometry();
 const contactMaterial=new FlightMaterial({unlit:true,vertexColors:true,transparent:true,depthWrite:false,side:Mesh.DOUBLESIDE,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const contact=new FlightPart(scene,'LS8_ASI_ContactShade',contactGeometry,contactMaterial);contact.position.z=-.00025;contact.layers.mask=base.layers.mask;base.attach(contact);
 const setEnabled=enabled=>{
  contact.visible=enabled;
  ring.material.roughness=enabled?.42:.48;
  ring.material.metalness=enabled?0:.18;
  ring.material.envMapIntensity=enabled?.45:.35;
 };
 setEnabled(true);
 base.userData.refinedAsi=true;
 const dispose=()=>{
  contact.dispose();contactGeometry.dispose();contactMaterial.dispose();
  ring.dispose();ringGeometry.dispose();ring.material.dispose();
  geometry.dispose();material.map?.dispose();material.dispose();
  base.geometry=source;base.material=original;delete base.userData.refinedAsi;
 };
 dispose.setEnabled=setEnabled;
 return dispose;
}
