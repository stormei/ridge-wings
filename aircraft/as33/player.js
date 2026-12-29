import {loadFlightGLTF} from '../../src/aircraft/flight-gltf.js';
import {prepareAS33} from './flight.js';
import {loadPilot} from '../as33-me/master-pilot.js';
import {loadVisibility} from '../as33-me/master-visibility.js';

export async function loadAS33Player({scene,url,isMe=false,bytes,imageDecoder,pilotBytes,signal,...options}){
 const assets=[];
 const load=async (path,data)=>{
  const asset=await loadFlightGLTF(scene,path,{bytes:data,imageDecoder,anisotropy:options.maxAnisotropy,signal});
  assets.push(asset);
  return asset;
 };
 const [gliderResult,pilotResult,visibilityResult]=await Promise.allSettled([
  load(url,bytes),
  isMe?loadPilot({loadAsync:path=>load(path,pilotBytes)}):null,
  isMe?options.visibility??loadVisibility({cabinReturn:options.panelLighting}):null,
 ]);
 const release=()=>{for(const asset of assets)asset.dispose();assets.length=0;};
 try{
  if(gliderResult.status==='rejected')throw gliderResult.reason;
  if(pilotResult.status==='rejected')console.warn('AS 33 Me pilot unavailable',pilotResult.reason);
  if(visibilityResult.status==='rejected')throw visibilityResult.reason;
  signal?.throwIfAborted();
  const glider=gliderResult.value;
  if(isMe&&!glider.scene.getObjectByName('R2_Flight_deck'))throw Error('Expected the AS 33 Me flight deck');
  const visual=prepareAS33(glider,{...options,pilot:pilotResult.value,visibility:visibilityResult.value});
  const dispose=visual.dispose;
  visual.dispose=()=>{if(assets.length)try{dispose();}finally{release();}};
  return {visual,glider};
 }catch(error){
  visibilityResult.value?.map.dispose();release();throw error;
 }
}
