import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';
import {RawTexture2DArray} from '@babylonjs/core/Materials/Textures/rawTexture2DArray.js';

export class ShorelineLayers extends PixelField {
 constructor(size){
  super(new Uint8Array(size*size*9).fill(255),size,size,Constants.TEXTUREFORMAT_RED);
 }
 create(scene){
  const {data,width,height}=this.image;
  return new RawTexture2DArray(data,width,height,9,this.format,scene,true,false,Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
 }
}

// One sampler for all nine streamed coastline tiles. Preserve loaded layers
// while their streaming slots are in flight; no aircraft-centred selection.
export function createShorelineMaskArray(){
 let texture=null,size=0;
 const sources=Array(9).fill(null),bounds=Array.from({length:9},()=>new Vector4()),ready=Array(9).fill(0);
 return {bounds,ready,get texture(){return texture;},update(slots){
  let changed=false;
  for(let i=0;i<Math.min(9,slots.length);i++){
   const slot=slots[i],source=slot.texture.value,image=source?.image;
   if(slot.loaded.value<.5||!image?.data||image.width!==image.height||source===sources[i])continue;
   if(!texture){
    size=image.width;texture=new ShorelineLayers(size);
   }
   if(image.width!==size)continue;
   texture.image.data.set(image.data,i*size*size);
   bounds[i].copyFrom(slot.bounds.value);ready[i]=1;sources[i]=source;changed=true;
  }
  if(changed)texture.needsUpdate=true;
  return changed;
 },dispose(){texture?.dispose();}};
}
