import {readFileSync} from 'node:fs';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {sampleDtm10Grid} from '../src/scenery/bjorli/bjorli-dtm10.js';
import {sampleDtm1Grid} from '../src/scenery/bjorli/bjorli-dtm1.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';

function readDtm(name){
 const {out,channels,width,height}=decodeRgbPng(readFileSync(new URL(`../public/terrain/bjorli-${name}.png`,import.meta.url)));
 const data=new Uint8Array(width*height*4);
 for(let i=0;i<width*height;i++){
  data[i*4]=out[i*channels];data[i*4+1]=out[i*channels+1];
 }
 return {data,width,height};
}
export const bjorliElevation=583;
export const weatherStartTime=900;
export function createBjorliTestField(){
 const dtm=readDtm('dtm10'),detail=readDtm('dtm1');
 const height=(x,z)=>{
  const east=Math.max(-8000,Math.min(8000,x)),south=Math.max(-8000,Math.min(8000,z));
  const base=sampleDtm10Grid(dtm.data,dtm.width,dtm.height,east,south);
  return sampleDtm1Grid(detail.data,east,south,base)-bjorliElevation;
 };
 const field=createSoaringWeather({height});
 field.configure({atmosphere:'fair',terrainFlow:true,windMps:4,windFrom:270,turbulence:.42,cover:.3,hourOfDay:14,sun:{x:.4,y:.8,z:.3}});
 field.setTime(weatherStartTime);
 return field;
}
