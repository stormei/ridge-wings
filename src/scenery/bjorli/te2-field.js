import {PixelField} from '../../rendering/babylon/pixel-field.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {readRasterTile} from '../vegetation/raster-tile.js';

// Pin decoded bytes independently of the deflate implementation. A stale
// pack from a different region must never shift the lighting of this site.
export const surveyDigest='c317ffcbd5f5daa55e29fef0c2b9ab5f5b05e00f2ad7070970abf92b3fc2ecfe';
export const surveyPath='/terrain/te2/enlb-v1.bin';
export async function decodeSurvey(fetchTile,signal){
 const bytes=await readRasterTile(surveyPath,4000000,signal,fetchTile);
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if(Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')!==surveyDigest)
  throw Error('Unexpected ENLB survey revision');
 return bytes;
}

const field=(bytes,size)=>new PixelField(bytes,size,size,Constants.TEXTUREFORMAT_RGBA);
export function createSurveyField(load=decodeSurvey){
 const controller=new AbortController();
 const slot={value:field(new Uint8Array([128,128,128,0]),1),state:'loading'};
 slot.dispose=()=>{
  if(slot.state==='disposed')return;
  slot.state='disposed';
  controller.abort();
  slot.value.dispose();
  slot.value=null;
 };
 slot.ready=load(fetch,controller.signal).then(bytes=>{
  if(controller.signal.aborted)return;
  const previous=slot.value;
  slot.value=field(bytes,1000);
  slot.state='ready';
  previous.dispose();
 }).catch(error=>{
  if(controller.signal.aborted)return;
  slot.state='fallback';
  console.warn('ENLB survey unavailable',error);
 });
 return slot;
}
