import {featherImageryDetail,featherImageryPatches} from './terrain-imagery-feather.js';

const makeCanvas=(width,height)=>new OffscreenCanvas(width,height);
const thumbnail=makeCanvas(256,256);
const context=thumbnail.getContext('2d',{willReadFrequently:true});
const snapshot=canvas=>createImageBitmap(canvas,{colorSpaceConversion:'none',premultiplyAlpha:'none'});

self.onmessage=async({data:{id,bitmap,options,patches}})=>{
 const transfers=[];
 try{
  context.clearRect(0,0,256,256);
  context.drawImage(bitmap,0,0,256,256);
  const pixels=context.getImageData(0,0,256,256).data;
  const result={id,pixels};
  if(options&&patches){
   result.patches=featherImageryPatches(bitmap,options.fadeFraction,options.reduction,makeCanvas,patches);
   for(const patch of result.patches){
    patch.feather=await snapshot(patch.feather);
    transfers.push(patch.feather);
   }
  }else if(options){
   const canvas=featherImageryDetail(bitmap,options.fadeFraction,options.reduction,makeCanvas);
   result.feather=await snapshot(canvas);
   transfers.push(result.feather);
  }
  self.postMessage(result,[pixels.buffer,...transfers]);
 }catch(error){
  for(const image of transfers)image.close();
  self.postMessage({id,error:String(error.stack||error)});
 }finally{bitmap.close();}
};
