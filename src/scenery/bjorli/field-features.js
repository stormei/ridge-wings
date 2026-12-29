// Feature selection for ENLB assets only. Unlike global lighting, an object's
// style belongs to the site being drawn, independent of the departure URL.
import {m74For,m75For} from './m74-profile.js';
import {m76For} from './m76.js';
import {m77For,fieldSearch} from './m77.js';
import {m78For} from './m78.js';
export function m79For(search){
 return m78For(search)&&new URLSearchParams(search).get('field79')==='1';
}
export function fieldFeatures(search){
 const params=new URLSearchParams(search);
 if(params.has('location')||typeof window!=='undefined')params.set('location','bjorli');
 const q=fieldSearch(params);
 return {m74:m74For(q),m75:m75For(q),m76:m76For(q),m77:m77For(q),m78:m78For(q),m79:m79For(q)};
}
export const field=fieldFeatures(globalThis.location?.search);
export const {m74,m75,m76,m77,m78,m79}=field;
