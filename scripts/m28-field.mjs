import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {createBjorliTerrain} from '../src/simulation/bjorli-terrain.js';
import {sampleDtm10Grid} from '../src/scenery/bjorli/bjorli-dtm10.js';
import {bjorliAirSurface} from '../src/atmosphere/bjorli-air-surface.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {fryaDay} from '../src/atmosphere/frya-day.js';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const {width,height,out,channels}=decodeRgbPng(readFileSync('public/terrain/bjorli-dtm10.png'));
const pixels=new Uint8Array(width*height*4);
for(let i=0;i<width*height;i++){
 pixels[4*i]=out[i*channels];pixels[4*i+1]=out[i*channels+1];
}
export const terrain=createBjorliTerrain({lat:62.235,lon:8.245278,elevationM:583,headingDeg:120,runwayM:850},new Map(),
 {dtm10:(x,z)=>sampleDtm10Grid(pixels,width,height,x,z)});
export const regionalTerrain=bjorliAirSurface(terrain,inflateSync(readFileSync('public/terrain/bjorli-air.bin')));

export function field(extra={}){
 const w=createSoaringWeather({terrain});
 w.configure({atmosphere:'frya',windFrom:fryaDay['wind-direction-setting'],windMps:fryaDay['wind-speed-setting']*.514444,
  // solarDirection at ENLB, 2026-05-24 12 UTC
  sun:{x:-.14669690073351152,y:.7445483236979334,z:.6512509600712921},cover:.38,cloudBase:971.25,terrainFlow:true,regionalTerrain,turbulence:.25,...extra});
 return w;
}
