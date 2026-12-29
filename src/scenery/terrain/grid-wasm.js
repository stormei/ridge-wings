import {createKernel} from '../../wasm/kernel.js';

export async function localSampler({dtm10,dtm1},bytes){
 if(!dtm10)return null;
 const {width,height,data}=dtm10;
 if(width<2||height<2||data.length!==4*width*height||dtm1&&dtm1.length!==16000000)return null;
 const kernel=createKernel(new URL('../../wasm/grid.wasm',import.meta.url));
 if(!await kernel.load(bytes))return null;
 return kernel.run(w=>{
  function copy(raster,fine){
   const length=raster.length/4,ptr=w.raster(fine,length);
   const pixels=new Uint16Array(w.memory.buffer,ptr,length);
   for(let i=0;i<length;i++)pixels[i]=raster[4*i]*256+raster[4*i+1];
  }
  copy(data,false);
  if(dtm1)copy(dtm1,true);
  return (east,south)=>kernel.run(w=>{
   const n=east.length,ptr=w.axes(n),buffer=w.memory.buffer;
   const axes=new Float64Array(buffer,ptr,n*2);
   axes.set(east);axes.set(south,n);
   const values=new Float64Array(buffer,w.sample(n,width,height),n*n);
   const positions=new Float32Array(buffer,w.positions(),n*n*3).slice();
   return {values,positions};
  });
 });
}
