import {readRasterTile} from '../vegetation/raster-tile.js';
import {createBjorliGroundMask} from './bjorli-ground-mask.js';
import * as THREE from 'three';
// Compressed maps belong to the renderer which decoded them. A Three.js
// viewer or a later WebGPU scene must resolve its own set.
const standardMaps=new WeakMap(),cinematicMaps=new WeakMap(),originals=new THREE.TextureLoader();
// CC0 Poly Haven forest floor: two metre scan, used only for local surface detail.
export function bjorliGroundTextures(loader=originals,cinematic=false){
 const sources=cinematic?cinematicMaps:standardMaps;
 if(sources.has(loader))return sources.get(loader);
 // The WebGPU flight passes its own scenery loader, including the JPEG
 // fallback. The standalone Three.js showcase uses the default loader.
 const params=new URLSearchParams(globalThis.location?.search);
 const bogMask=loader!==originals&&params.get('scenery12')!=='0'&&params.get('terrainRealism')!=='0';
 const ready={value:false};let remaining=5;
 const textures=Object.fromEntries(['color','normal','arm','gravel','grass'].map(name=>{
  const texture=loader.load(name==='grass'?'/scenery/voss-ground-sample/grass-color.jpg':`/textures/terrain/bjorli/${name==='gravel'?'gravel-color':'ground-'+name}.jpg`,()=>{ready.value=--remaining===0;});
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;
  if(name==='color'||name==='gravel'||name==='grass')texture.colorSpace=THREE.SRGBColorSpace;
  return [name,{value:texture}];
 }));textures.mask={value:createBjorliGroundMask(cinematic||bogMask)};textures.ready=ready;
 if(bogMask && ['scenery20','scenery21','scenery41'].every(k=>params.get(k)!=='0')){
  const size=2800;
  // Never upload an empty full-size map. A neutral texel keeps the same
  // shader layout during startup and on missing or incomplete downloads.
  function mask(bytes,width){
   const t=new THREE.DataTexture(bytes,width,width);
   t.magFilter=t.minFilter=THREE.LinearFilter;
   t.needsUpdate=true;
   return t;
  }
  const empty=mask(new Uint8Array(4),1);
  textures.rocks={value:empty};
  readRasterTile('/terrain/bjorli-rock.bin',size*size*4,undefined,fetch).then(bytes=>{
   textures.rocks.value=mask(bytes,size);
   empty.dispose();
  }).catch(error=>console.warn('Regional rock detail unavailable',error));
 }
 sources.set(loader,textures);return textures;
}
