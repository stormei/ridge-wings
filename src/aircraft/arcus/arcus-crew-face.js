import {CockpitTile} from '../cockpit-tile.js';

// Face island occupies the same rectangle in both donor atlases. Decode the
// authored atlas once, but upload only this compact shared face patch to GPU.
export const ARCUS_FACE_UV=Object.freeze([.209,.35]);
export const ARCUS_FACE_MASK_U=.211;
export const ARCUS_FACE_SIZE=Object.freeze([224,384]);
export async function loadArcusCrewFace({loader,canvasFactory=()=>document.createElement('canvas')}={}){
 const url='/textures/aircraft/arcus-pilot-face-atlas-v1.png';
 const source=await loader?.loadAsync(url);
 const image=source?source.image:new Image();
 if(!source){image.src=url;await image.decode();}
 try{
  const canvas=canvasFactory();[canvas.width,canvas.height]=ARCUS_FACE_SIZE;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Crew face texture canvas unavailable');
  ctx.drawImage(image,0,0,image.width*ARCUS_FACE_UV[0],image.height*ARCUS_FACE_UV[1],0,0,canvas.width,canvas.height);
  return new CockpitTile(canvas,canvas.width,'Arcus shared refined pilot face',{canvas:true,repeat:false,anisotropy:2});
 }finally{source?.dispose();}
}
