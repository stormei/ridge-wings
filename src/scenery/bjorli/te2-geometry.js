import {fieldCells} from './te2-displacement.js';
import {readRasterTile} from '../vegetation/raster-tile.js';

export const geometryDigest='916156897a3e6b55402f725e573b76db50dec2eda15124c8209442d86913d62e';
export const geometryPath='/terrain/te2/enlb-geometry-v1.bin';
export const geometrySegments=448;
export const landscapeDigest='668be6464c41d372c85978d786fc3c144832c945219d8e817298c0461bbde041';
export const landscapePath='/terrain/te2/enlb-geometry-m84.bin';

export async function loadGeometry(fetchTile,signal,landscape=false){
 const bytes=await readRasterTile(landscape?landscapePath:geometryPath,2*fieldCells,signal,fetchTile);
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==(landscape?landscapeDigest:geometryDigest))
  throw Error('Unexpected ENLB displacement revision');
 const values=new Int16Array(bytes.buffer);
 if(new Uint8Array(new Uint16Array([1]).buffer)[0]!==1){
  const view=new DataView(bytes.buffer);
  for(let i=0;i<values.length;i++)values[i]=view.getInt16(i*2,true);
 }
 return values;
}

// Start alongside the airport elevation downloads. Settle before the first
// grid so a late response cannot move the ground during an approach.
export function prepareGeometry(load=loadGeometry,landscape=new URLSearchParams(globalThis.location?.search).get('terrainM84')==='1'){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),5000);
 const slot={field:null,variant:'m2',state:'loading',dispose(){
  controller.abort();
  slot.field=null;
  slot.state='disposed';
 }};
 // Both revisions have identical topology. Select before the first
 // publication, never switch a live grid or retain two displacement fields.
 async function select(){
  if(landscape){
   try{
    const field=await load(fetch,AbortSignal.any([controller.signal,AbortSignal.timeout(3000)]),true);
    slot.variant='m84';
    return field;
   }catch(error){
    if(controller.signal.aborted)throw error;
    console.warn('ENLB M8.4 unavailable. Loading original M2 relief.',error);
   }
  }
  return load(fetch,controller.signal);
 }
 slot.ready=select().then(field=>{
  if(slot.state==='disposed')return;
  slot.field=field;
  slot.state='ready';
 }).catch(error=>{
  if(slot.state==='disposed')return;
  slot.state='fallback';
  console.warn('ENLB displacement unavailable',error);
 }).finally(()=>clearTimeout(timer));
 return slot;
}
