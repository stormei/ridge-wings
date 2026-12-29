import {readRasterTile} from '../vegetation/raster-tile.js';
import {createBjorliGroundMask} from './bjorli-ground-mask.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// Compressed maps belong to the renderer that decoded them.
const standardMaps=new WeakMap(),cinematicMaps=new WeakMap();
// CC0 Poly Haven forest floor: two metre scan, used only for local surface detail.
export function bjorliGroundTextures(loader,cinematic=false){
 const sources=cinematic?cinematicMaps:standardMaps;
 if(sources.has(loader))return sources.get(loader);
 const params=new URLSearchParams(globalThis.location?.search);
 const bogMask=!loader.showcase&&params.get('scenery12')!=='0'&&params.get('terrainRealism')!=='0';
 const ready={value:false};let remaining=5;
 const textures=Object.fromEntries(['color','normal','arm','gravel','grass'].map(name=>{
  const texture=loader.load(name==='grass'?'/scenery/voss-ground-sample/grass-color.jpg':`/textures/terrain/bjorli/${name==='gravel'?'gravel-color':'ground-'+name}.jpg`,()=>{ready.value=--remaining===0;});
  texture.tile=true;texture.anisotropy=8;
  if(name==='color'||name==='gravel'||name==='grass')texture.colorSpace='srgb';
  return [name,{value:texture}];
 }));textures.mask={value:createBjorliGroundMask(cinematic||bogMask,loader.makeMask)};textures.ready=ready;
 if(bogMask && ['scenery20','scenery21','scenery41'].every(k=>params.get(k)!=='0')){
  const size=2800;
  // Never upload an empty full-size map. A neutral texel keeps the same
  // shader layout during startup and on missing or incomplete downloads.
  function mask(bytes,width){
   return new PixelField(bytes,width,width,Constants.TEXTUREFORMAT_RGBA);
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
