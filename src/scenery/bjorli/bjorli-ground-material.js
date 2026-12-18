import {createBjorliGroundMask} from './bjorli-ground-mask.js';
import * as THREE from 'three';
// Compressed maps belong to the renderer which decoded them. A Three.js
// viewer or a later WebGPU scene must resolve its own set.
const standardMaps=new WeakMap(),cinematicMaps=new WeakMap(),originals=new THREE.TextureLoader();
// CC0 Poly Haven forest floor: two metre scan, used only for local surface detail.
export function bjorliGroundTextures(loader=originals,cinematic=false){
 const sources=cinematic?cinematicMaps:standardMaps;
 if(sources.has(loader))return sources.get(loader);
 const ready={value:false};let remaining=5;
 const textures=Object.fromEntries(['color','normal','arm','gravel','grass'].map(name=>{
  const texture=loader.load(name==='grass'?'/scenery/voss-ground-sample/grass-color.jpg':`/textures/terrain/bjorli/${name==='gravel'?'gravel-color':'ground-'+name}.jpg`,()=>{ready.value=--remaining===0;});
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;
  if(name==='color'||name==='gravel'||name==='grass')texture.colorSpace=THREE.SRGBColorSpace;
  return [name,{value:texture}];
 }));textures.mask={value:createBjorliGroundMask(cinematic)};textures.ready=ready;
 sources.set(loader,textures);return textures;
}
