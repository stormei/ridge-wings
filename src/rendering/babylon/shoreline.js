import {bankMask} from './bjorli-banks.js';
import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {PixelField} from './pixel-field.js';

// The water polygons already define the visible shoreline. Rasterize the
// interior, leaving the same 8 m bank as the reference distance threshold.
// Drawing all rings with even-odd winding preserves islands.
export function lakeInterior(polygons,banks=false){
 if(!polygons?.length)return null;
 let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
 for(const polygon of polygons)for(const [x,z] of polygon.outer){
  x0=Math.min(x0,x);z0=Math.min(z0,z);
  x1=Math.max(x1,x);z1=Math.max(z1,z);
 }
 x0-=32;z0-=32;x1+=32;z1+=32;
 const cell=Math.max(4,(x1-x0)/8192,(z1-z0)/8192);
 const canvas=document.createElement('canvas');
 const w=canvas.width=Math.ceil((x1-x0)/cell),h=canvas.height=Math.ceil((z1-z0)/cell);
 const ctx=canvas.getContext('2d');
 ctx.setTransform(1/cell,0,0,-1/cell,-x0/cell,z1/cell);
 for(const polygon of polygons)for(const ring of [polygon.outer,...(polygon.holes??[])]){
  ctx.moveTo(...ring[0]);
  for(let i=1;i<ring.length;i++)ctx.lineTo(...ring[i]);
  ctx.closePath();
 }
 ctx.fill('evenodd');
 ctx.globalCompositeOperation='destination-out';
 ctx.lineWidth=16;
 ctx.lineJoin='round';
 ctx.stroke();
 const pixels=ctx.getImageData(0,0,w,h).data;
 const mask=banks?bankMask(pixels,w,h):new Uint8Array(w*h);
 if(!banks)for(let i=0;i<mask.length;i++)mask[i]=pixels[4*i+3];
 const texture=new PixelField(mask,w,h,banks?Constants.TEXTUREFORMAT_RG:Constants.TEXTUREFORMAT_RED);
 return {texture,banks,bounds:new Vector4(x0,z1,1/(cell*w),-1/(cell*h))};
}
