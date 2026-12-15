import {createBjorliGroundMask} from './bjorli-ground-mask.js';
import * as THREE from 'three';
let textures;
// CC0 Poly Haven forest floor: two metre scan, used only for local surface detail.
export function bjorliGroundTextures(){
 if(textures)return textures;
 const loader=new THREE.TextureLoader(),ready={value:false};let remaining=5;
 textures=Object.fromEntries(['color','normal','arm','gravel','grass'].map(name=>{
  const texture=loader.load(name==='grass'?'/scenery/voss-ground-sample/grass-color.jpg':`/textures/terrain/bjorli/${name==='gravel'?'gravel-color':'ground-'+name}.jpg`,()=>{ready.value=--remaining===0;});
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;
  if(name==='color'||name==='gravel'||name==='grass')texture.colorSpace=THREE.SRGBColorSpace;
  return [name,{value:texture}];
 }));textures.mask={value:createBjorliGroundMask()};textures.ready=ready;return textures;
}
