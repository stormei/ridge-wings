import {loadCityDtm,sampleCityDtm} from './molde-city-dtm.js';
export const MOLDE_DTM_BOUNDS={west:6.87,south:62.55,east:7.53,north:62.81};
// Skåla on the Skålahalvøya peninsula, Molde (WGS84).
export const SKALA={lat:62.7388,lon:7.6182,elevation:1128};
export function skalaTileDistance(west,east,south,north){
 return Math.hypot(Math.max(west-SKALA.lon,0,SKALA.lon-east)*111320*Math.cos(SKALA.lat*Math.PI/180),
  Math.max(south-SKALA.lat,0,SKALA.lat-north)*111320);
}
let raster=null;
export async function loadMoldeDtm(){
 const fine=loadCityDtm();
 const image=new Image();image.src='/scenery/molde/dtm.png';await image.decode();
 const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 raster={data:ctx.getImageData(0,0,image.width,image.height).data,width:image.width,height:image.height};
 await fine;
}
export function sampleMoldeGrid(grid,lat,lon,fallback){
 if(!grid)return fallback;
 const b=MOLDE_DTM_BOUNDS,u=(lon-b.west)/(b.east-b.west),v=(b.north-lat)/(b.north-b.south);
 if(u<=0||u>=1||v<=0||v>=1)return fallback;
 const x=Math.max(0,Math.min(grid.width-1,u*grid.width-.5)),y=Math.max(0,Math.min(grid.height-1,v*grid.height-.5));
 const ix=Math.min(grid.width-2,Math.floor(x)),iy=Math.min(grid.height-2,Math.floor(y)),fx=x-ix,fy=y-iy;
 const read=(a,c)=>{const i=(c*grid.width+a)*4,n=grid.data[i]*256+grid.data[i+1];return n===65535?fallback:(n-1000)/10;};
 const h=(read(ix,iy)*(1-fx)+read(ix+1,iy)*fx)*(1-fy)+(read(ix,iy+1)*(1-fx)+read(ix+1,iy+1)*fx)*fy;
 const edge=Math.min(u,1-u,v,1-v),t=Math.min(1,edge/.025),blend=t*t*(3-2*t);
 return fallback+(h-fallback)*blend;
}
export const sampleMoldeDtm=(lat,lon,fallback)=>sampleCityDtm(lat,lon,sampleMoldeGrid(raster,lat,lon,fallback));
// Both fjord shots share this flight corridor; the wider shot views its shores.
export function moldeTileDistance(west,east,south,north){
 let best=Infinity;
 for(let t=0;t<=110;t+=2){
  const lat=62.72-210*Math.sin(t*.15)/111320;
  const lon=7.16+(t-18)*32/(111320*Math.cos(62.30*Math.PI/180));
  best=Math.min(best,Math.hypot(Math.max(west-lon,0,lon-east)*111320*Math.cos(lat*Math.PI/180),Math.max(south-lat,0,lat-north)*111320));
 }
 return best;
}
