import {frontSize} from '../../atmosphere/weather-grid.js';

// Two tiles in a single linear-filtered texture. Height decoding is affine
// so interpolation across a byte carry gives the same result as on the CPU.
export function packWeatherFronts(field,shellOffset,datum=0){
 const n=frontSize*frontSize;
 const pixels=new Uint8Array(8*n);
 let bottom=Infinity,top=-Infinity,low=0,mid=0,high=0;
 field.points.forEach((v,i)=>{
  const offset=shellOffset?shellOffset(field.x+(i%frontSize)*field.spacing,
   field.z+Math.floor(i/frontSize)*field.spacing,datum+v.base):0;
  const base=Math.round(v.base+offset+1024),depth=Math.round(v.depth);
  pixels.set([v.low,v.mid,v.high,0].map(c=>Math.round(c*255)),4*i);
  pixels.set([base>>8,base&255,depth>>8,depth&255],4*(n+i));
  bottom=Math.min(bottom,base-1024);
  top=Math.max(top,base-1024+depth);
  low=Math.max(low,v.low);mid=Math.max(mid,v.mid);high=Math.max(high,v.high);
 });
 return {pixels,base:bottom,depth:Math.max(1,top-bottom),low,mid,high};
}
