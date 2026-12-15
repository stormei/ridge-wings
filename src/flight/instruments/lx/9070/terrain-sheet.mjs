import {reliefPixels} from './relief.mjs';

// The Kartverket adapter is local to Bjorli. Keep both grids at their native
// ground resolution across zoom changes, without changing numerical sampling.
export function terrainSheet(){
 let atlas;
 function raster(size,span,settings){
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=size;
  const pixels=reliefPixels(size,span,0,0,settings.provider.height,settings);
  sheet.getContext('2d').putImageData(new ImageData(pixels,size),0,0);
  return sheet;
 }
 return (ctx,span,x,z,s)=>{
  const size=ctx.canvas.width;
  if(!s.terrain){ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);return}
  const key=[s.palette,s.offset,s.shadows].join();
  if(!atlas||key!==atlas.key||s.provider!==atlas.source){
   const start=performance.now();
   atlas={key,source:s.provider,regional:raster(1600,16000,s),local:raster(2000,2000,s)};
   s.sheetMs=performance.now()-start;
  }
  const k=size/span;
  if(Math.max(Math.abs(x),Math.abs(z))+span/2>=8000){
   ctx.fillStyle='#bfc5c9';ctx.fillRect(0,0,size,size);
   ctx.beginPath();
   for(let u=0;u<2*size;u+=14){ctx.moveTo(0,u);ctx.lineTo(u,0)}
   ctx.strokeStyle='#a5abaf';ctx.lineWidth=1.5;ctx.stroke();
  }
  function paint(bitmap,extent){
   const left=Math.max(-extent,x-span/2),right=Math.min(extent,x+span/2);
   const top=Math.max(-extent,z-span/2),bottom=Math.min(extent,z+span/2);
   if(left>=right||top>=bottom)return;
   const w=right-left,h=bottom-top,r=bitmap.width/(2*extent);
   ctx.drawImage(bitmap,(left+extent)*r,(top+extent)*r,w*r,h*r,size/2+(left-x)*k,size/2+(top-z)*k,w*k,h*k);
  }
  paint(atlas.regional,8000);
  if(k>.1)paint(atlas.local,1000);
 };
}
