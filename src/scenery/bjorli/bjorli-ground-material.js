import {GroundMap} from '../airfield/ground.js';
import {groundScans} from '../terrain/ground-scans.js';
import {loadYards,atlasSize,yardEnabled,packLandMask} from './yard-map.js';
import {readRasterTile} from '../vegetation/raster-tile.js';
import {createBjorliGroundMask} from './bjorli-ground-mask.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {enlbSurface} from './bjorli-scans.js';
import {enlbPBR,enlbMaterials} from './te3-trial.js';
import {createSurveyField} from './te2-field.js';

// Compressed maps belong to the renderer that decoded them.
const standardMaps=new WeakMap(),cinematicMaps=new WeakMap();
// CC0 Poly Haven forest floor: two metre scan, used only for local surface detail.
export function bjorliGroundTextures(loader,cinematic=false){
 const sources=cinematic?cinematicMaps:standardMaps;
 if(sources.has(loader))return sources.get(loader);
 const params=new URLSearchParams(globalThis.location?.search);
 const bogMask=!loader.showcase&&params.get('scenery12')!=='0'&&params.get('terrainRealism')!=='0';
 const scans=groundScans(loader);
 let remaining=2;
 const ready={get value(){return remaining===0&&scans.ready;}};
 const textures=Object.fromEntries(['normal','arm'].map(name=>{
  const texture=loader.load(`/textures/terrain/bjorli/ground-${name}.jpg`,()=>{remaining--;});
  texture.tile=true;texture.anisotropy=8;
  return [name,{value:texture}];
 }));
 textures.color=scans.color;
 textures.grass=scans.grass;
 textures.gravel=scans.gravel;
 textures.mask={value:createBjorliGroundMask(cinematic||bogMask,loader.makeMask)};textures.ready=ready;
 if(bogMask&&params.get('terrainV2')==='1'&&params.get('location')==='bjorli'){
  const survey=textures.survey=createSurveyField();
  loader.onDispose(survey.dispose);
  const canvas=document.getElementById('game');
  survey.materialAtlas=enlbMaterials(params)&&params.get('terrainDetail')==='1';
  if(survey.materialAtlas&&enlbPBR(params)){
   survey.surfaceState='loading';
   survey.surface=loader.load(enlbSurface,()=>{survey.surfaceState='ready';},()=>{survey.surfaceState='fallback';});
   survey.surface.anisotropy=4;
   if(canvas)canvas.terrainM4Status=()=>survey.surfaceState;
  }
  if(canvas&&survey.materialAtlas)
   canvas.terrainM3Status=()=>survey.materialBound?'bound':survey.state;
  if(canvas&&survey.materialAtlas)canvas.terrainAtlasSize=()=>survey.atlasSize;
  if(canvas)canvas.terrainV2Status=()=>survey.bound?'bound':survey.state;
 }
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
 if(bogMask&&yardEnabled&&typeof window!=='undefined'){
  textures.yards=true;
  loadYards().then(bytes=>{
   if(!bytes)return;
   const original=textures.mask.value;
   textures.mask.value=new GroundMap(packLandMask(bytes,original),atlasSize,atlasSize);
   original.dispose();
  });
 }
 sources.set(loader,textures);return textures;
}
