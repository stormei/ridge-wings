import {featherImageryDetail} from './terrain-imagery-feather.js';
self.onmessage=async({data:{id,bitmap,options}})=>{
 try{const canvas=new OffscreenCanvas(256,256),context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(bitmap,0,0,256,256);const pixels=context.getImageData(0,0,256,256).data;
  if(options){const result=featherImageryDetail(bitmap,options.fadeFraction,options.reduction,(w,h)=>new OffscreenCanvas(w,h)),feather=await createImageBitmap(result,{colorSpaceConversion:'none',premultiplyAlpha:'none'});self.postMessage({id,pixels,feather},[pixels.buffer,feather]);}
  else self.postMessage({id,pixels},[pixels.buffer]);}
 catch(error){self.postMessage({id,error:String(error.stack||error)});}
 finally{bitmap.close();}
};
