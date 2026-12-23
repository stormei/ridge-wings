// One decoder per regional mask. Fetches may overlap, but extraction runs
// serially off the render thread. Only the original red bytes cross back.
self.onmessage=async({data:{id,url}})=>{
 let image;
 try{
  const response=await fetch(url);
  if(!response.ok)throw Error('Coast mask HTTP '+response.status);
  image=await createImageBitmap(await response.blob());
  const {width,height}=image;
  const canvas=new OffscreenCanvas(width,height);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const rgba=ctx.getImageData(0,0,width,height).data;
  const red=new Uint8Array(width*height);
  for(let i=0;i<red.length;i++)red[i]=rgba[4*i];
  self.postMessage({id,width,height,red},[red.buffer]);
 }catch(error){
  self.postMessage({id,error:String(error)});
 }finally{image?.close();}
};
