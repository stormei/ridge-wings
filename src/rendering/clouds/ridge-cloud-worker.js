import {createSoaringWeather} from '../../atmosphere/soaring-weather.js';

// Exact z11 Terrarium bilinear sampling used by Molde's terrainAtWorld.
// Detailed Swiss/Bjorli DEM paths are deliberately not routed through this.
export function terrariumHeight(airport,tiles,x,z){
 const lat=airport.lat-z/111320,lon=airport.lon+x/(111320*Math.cos(airport.lat*Math.PI/180)),n=2048;
 const tx=(lon+180)/360*n,ty=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n;
 const ix=Math.floor(tx),iy=Math.floor(ty),pixels=tiles.get(`11/${ix}/${iy}`);
 if(!pixels)return 0;
 const fx=Math.max(0,Math.min(255,(tx-ix)*255)),fy=Math.max(0,Math.min(255,(ty-iy)*255)),x0=Math.floor(fx),y0=Math.floor(fy),x1=Math.min(255,x0+1),y1=Math.min(255,y0+1);
 const h=(a,b)=>{const o=(b*256+a)*4;return pixels[o]*256+pixels[o+1]+pixels[o+2]/256-32768;};
 const lerp=(a,b,t)=>(1-t)*a+t*b;
 return lerp(lerp(h(x0,y0),h(x1,y0),fx-x0),lerp(h(x0,y1),h(x1,y1),fx-x0),fy-y0)-airport.elevationM;
}
export function calculateRidgeClouds(job,height){
 const model=createSoaringWeather({height,seed:job.seed,initialAnchors:job.anchors});
 model.setTime(job.time);model.configure(job.settings);
 return model.ridgeCloudSources(job.p);
}
if(typeof self!=='undefined'&&typeof document==='undefined'){
 const tiles=new Map();
 self.onmessage=({data})=>{
  try{
   for(const [key,pixels] of data.tiles)tiles.set(key,pixels);
   const start=performance.now(),sources=calculateRidgeClouds(data.job,(x,z)=>terrariumHeight(data.airport,tiles,x,z));
   self.postMessage({id:data.id,sources,ms:performance.now()-start});
  }catch(error){self.postMessage({id:data.id,error:String(error)});}
 };
}
