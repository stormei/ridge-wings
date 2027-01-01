// CC0 Poly Haven Forest Ground 01, Leafy Grass and Gravel Floor 02. Share the renderer’s
// existing compressed textures even when a flight enters a detailed site.
import {enlbDetail} from '../bjorli/bjorli-scans.js';
const byLoader=new WeakMap();

export function groundScans(loader){
 let scans=byLoader.get(loader);
 if(scans)return scans;
 let pending=3;
 function scan(url){
  const value=loader.load(url,()=>{pending--;});
  value.tile=true;
  value.anisotropy=8;
  value.colorSpace='srgb';
  return {value};
 }
 scans={
  grass:scan('/scenery/voss-ground-sample/grass-color.jpg'),
  color:scan('/textures/terrain/bjorli/ground-color.jpg'),
  gravel:scan('/textures/terrain/bjorli/gravel-color.jpg'),
  get ready(){return pending===0;}
 };
 byLoader.set(loader,scans);
 return scans;
}

// Independent of the standard albedo set. A missing optional scan must
// never delay the base terrain or route a colour map into a height field.
const standard=new WeakMap(),atlas=new WeakMap();
export function groundDetail(loader,enlb=false){
 const details=enlb?atlas:standard;
 if(details.has(loader))return details.get(loader);
 const detail={ready:false};
 // Arrival variants have no survey and always sample the original square map.
 if(enlb)Object.defineProperty(detail,'standard',{get:()=>groundDetail(loader)});
 const url=enlb?enlbDetail:'/textures/terrain/relief-detail.jpg';
 detail.value=loader.load(url,()=>{detail.ready=true;},enlb?()=>{detail.failed=true;}:undefined);
 detail.value.tile=true;
 detail.value.anisotropy=4;
 details.set(loader,detail);
 return detail;
}
