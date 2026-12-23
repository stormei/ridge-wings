import {reliefPixels} from './relief.mjs';
import {regionalGrid} from './regional-terrain.mjs';
import {sampleDtm10Grid} from '../../../../scenery/bjorli/bjorli-dtm10.js';
import {sampleDtm1Grid} from '../../../../scenery/bjorli/bjorli-dtm1.js';

// Operate on structured clones. Transferring the live DEM would detach it
// from the simulation. Only completed bitmap storage changes ownership.
let overview,survey;
self.onmessage=({data:{kind,source,settings,x,z}})=>{
 let size,span,sample;
 if(kind==='overview'){
  overview=regionalGrid(source);
  size=2240;span=224000;sample=overview.height;
 }else if(kind==='survey'){
  survey=source;
  const {data,width,height}=survey;
  size=1600;span=16000;
  sample=(x,z)=>sampleDtm10Grid(data,width,height,x,z);
 }else if(kind==='airfield'){
  const {data,width,height}=survey;
  size=2000;span=2000;
  sample=(x,z)=>sampleDtm1Grid(source,x,z,sampleDtm10Grid(data,width,height,x,z));
 }else{
  size=800;span=8000;
  // Each pixel centre lies halfway between four neighbouring 10 m posts.
  sample=(u,v)=>{
   const i=(v-z+3995)/10*801+(u-x+3995)/10;
   const a=source[i],b=source[i+1],c=source[i+801],d=source[i+802];
   return Math.max(a,b,c,d)===65535?overview.height(u,v):((a+b+c+d)*.25-1000)*.1;
  };
 }
 const pixels=reliefPixels(size,span,x,z,sample,settings);
 if(settings.water&&(kind==='overview'||kind==='detail')){
  const step=span/size;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   if(overview.water(x+(i+.5-size/2)*step,z+(j+.5-size/2)*step))pixels.set(water,(i+j*size)*4);
  }
 }
 const canvas=new OffscreenCanvas(size,size);
 canvas.getContext('2d').putImageData(new ImageData(pixels,size),0,0);
 const bitmap=canvas.transferToImageBitmap();
 self.postMessage(bitmap,[bitmap]);
};
const water=new Uint8ClampedArray([142,204,228]);
