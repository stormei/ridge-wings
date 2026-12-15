import * as THREE from 'three';

// Face island occupies the same rectangle in both donor atlases. Decode the
// authored atlas once, but upload only this compact shared face patch to GPU.
export const ARCUS_FACE_UV=Object.freeze([.209,.35]);
export const ARCUS_FACE_MASK_U=.211;
export const ARCUS_FACE_SIZE=Object.freeze([224,384]);
export async function loadArcusCrewFace({loader=new THREE.TextureLoader(),canvasFactory=()=>document.createElement('canvas')}={}){
 const source=await loader.loadAsync('/textures/aircraft/arcus-pilot-face-atlas-v1.png');
 try{
  const canvas=canvasFactory();[canvas.width,canvas.height]=ARCUS_FACE_SIZE;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Crew face texture canvas unavailable');
  ctx.drawImage(source.image,0,0,source.image.width*ARCUS_FACE_UV[0],source.image.height*ARCUS_FACE_UV[1],0,0,canvas.width,canvas.height);
  const face=new THREE.CanvasTexture(canvas);face.name='Arcus shared refined pilot face';
  face.colorSpace=THREE.SRGBColorSpace;face.flipY=false;
  face.minFilter=THREE.LinearMipmapLinearFilter;face.magFilter=THREE.LinearFilter;face.anisotropy=2;
  return face;
 }finally{source.dispose();}
}
