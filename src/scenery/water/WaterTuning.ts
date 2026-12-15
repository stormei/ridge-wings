import {VIDEO_WATER_TUNING} from './summer/profile.js';
export const WATER_CONTROLS = {
 fine: {label:'Fine ripple strength',min:0,max:2,step:.05,value:1},
 coarse: {label:'Larger wave strength',min:0,max:2,step:.05,value:1},
 waveSize: {label:'Wavelength / wave size',min:.35,max:3,step:.05,value:1},
 waveSpeed: {label:'Wave animation speed',min:0,max:2,step:.05,value:1},
 directionSpread: {label:'Extra direction spread (Advanced / Photo)',min:0,max:1,step:.05,value:0},
 scaleVariation: {label:'Wavelength variation (Advanced / Photo)',min:0,max:1,step:.05,value:0},
 irregularity: {label:'Crest irregularity',min:0,max:1,step:.05,value:0},
 waveSeed: {label:'Wave seed (Advanced / Photo)',min:0,max:999,step:1,value:0},
 depth: {label:'Optical water depth (m)',min:1,max:150,step:1,value:80},
 patchScale: {label:'Wind patch size',min:.25,max:3,step:.05,value:1},
 patchStrength: {label:'Wind patch contrast',min:0,max:1.8,step:.05,value:1},
 patchMotion: {label:'Extra wind-patch drift',min:0,max:8,step:.1,value:0},
 patchEvolution: {label:'Wind-patch evolution',min:0,max:2,step:.05,value:0},
 roughness: {label:'Surface roughness',min:.5,max:1.6,step:.02,value:1},
 reflection: {label:'Reflection contribution',min:0,max:1.5,step:.02,value:1},
 body: {label:'Water body brightness',min:.3,max:2,step:.05,value:1},
 absorption: {label:'Light absorption',min:.3,max:3,step:.05,value:1},
 foam: {label:'Whitecap amount',min:0,max:2,step:.05,value:1},
 sunStrength: {label:'Sun reflection brightness',min:0,max:2,step:.05,value:1},
 sparkle: {label:'Sun sparkle amount',min:0,max:2,step:.05,value:1},
 sparkleWidth: {label:'Sun sparkle width',min:.5,max:2,step:.05,value:1},
 shoreWidth: {label:'Shore blend reach (m, approximate)',min:5,max:200,step:5,value:45},
 shoreStrength: {label:'Shallow imagery visibility',min:0,max:1,step:.005,value:.985},
 shoreSoftness: {label:'Shore blend softness',min:.5,max:2,step:.05,value:1},
} as const;
export type WaterTuning=Record<keyof typeof WATER_CONTROLS,number>;
export function normalizeWaterTuning(input:unknown):WaterTuning{
 const src=(input&&typeof input==='object'?input:{}) as Record<string,unknown>;
 return Object.fromEntries(Object.entries(WATER_CONTROLS).map(([k,c])=>[k,typeof src[k]==='number'&&Number.isFinite(src[k])?Math.max(c.min,Math.min(c.max,src[k] as number)):c.value])) as WaterTuning;
}
export const WATER_DEFAULT_KEY='ridgewings-water-default-v1';
// Bundled snapshot of the user's verified "My fjord water" settings.
// Unlike browser presets, this travels with the application to every origin.
export const FJORD_TUNED_PROFILE={name:'Fjord — tuned profile',mode:'reference',tuning:normalizeWaterTuning({
 fine:.8,coarse:1.75,waveSize:1.55,waveSpeed:.7,depth:80,
 patchScale:.75,patchStrength:.9,patchMotion:0,patchEvolution:0,
 roughness:1.6,reflection:.78,body:.5,absorption:.9,foam:2,
 sunStrength:1,sparkle:1,sparkleWidth:1,shoreWidth:80,shoreStrength:.29,shoreSoftness:1.1,
})};
export function loadWaterDefault(){
 try{const data=JSON.parse(localStorage.getItem(WATER_DEFAULT_KEY)||'null');
 if(data?.version===1&&['realistic','advanced','reference','summer'].includes(data.mode))return {name:typeof data.name==='string'?data.name:'My fjord water',mode:data.mode as string,tuning:normalizeWaterTuning(data.tuning)};
 }catch{}return null;
}
export function loadWaterPresets():Array<{name:string,mode:string,tuning:WaterTuning}>{
 try{const data=JSON.parse(localStorage.getItem('ridgewings-water-presets-v1')||'[]');
 if(Array.isArray(data))return data.filter(p=>p?.version===1&&typeof p.name==='string'&&['standard','realistic','advanced','reference','summer'].includes(p.mode)).map(p=>({name:p.name,mode:p.mode,tuning:normalizeWaterTuning(p.tuning)}));
 }catch{}return [];
}
export function populateWaterPresets(select:HTMLSelectElement){
 const previous=select.value;
 const saved=loadWaterDefault(),defaultOption=select.querySelector<HTMLOptionElement>('option[value="saved"]');
 if(defaultOption){defaultOption.disabled=false;defaultOption.textContent=saved?`${saved.name} (default)`:'Fjord — tuned profile (default)';}
 select.querySelectorAll('option[data-water-preset]').forEach(o=>o.remove());
 for(const p of loadWaterPresets()){const option=new Option(p.name,'preset:'+encodeURIComponent(p.name));option.dataset.waterPreset='1';select.add(option);}
 select.value=previous;if(!select.value)select.value='saved';
}
export function resolveWaterSelection(selection:string,saved=loadWaterDefault(),presets=loadWaterPresets()){
 if(selection==='summer')return {mode:'summer',tuning:normalizeWaterTuning(VIDEO_WATER_TUNING)};
 if(selection==='fjord-tuned')return {mode:FJORD_TUNED_PROFILE.mode,tuning:{...FJORD_TUNED_PROFILE.tuning}};
 if(selection==='saved'&&saved)return {mode:saved.mode,tuning:saved.tuning};
 if(selection==='saved')return {mode:FJORD_TUNED_PROFILE.mode,tuning:{...FJORD_TUNED_PROFILE.tuning}};
 const preset=presets.find(p=>'preset:'+encodeURIComponent(p.name)===selection);
 if(preset)return {mode:preset.mode,tuning:preset.tuning};
 return {mode:['standard','realistic','advanced','reference','summer'].includes(selection)?selection:'standard',tuning:normalizeWaterTuning(null)};
}
export async function syncSharedWaterPresets(change?:{presets:unknown[],default?:unknown,migrate?:boolean}){
 const response=await fetch(change?'/api/water-presets':'/water-presets.json',{
  ...(change?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)}:{}),cache:'no-store',signal:AbortSignal.timeout(5000),
 });
 if(!response.ok)throw Error('Shared preset store unavailable');
 const data=await response.json();if(data?.version!==1||!Array.isArray(data.presets))throw Error('Invalid shared presets');
 // Preserve local-only profiles, but the project copy wins for matching names.
 const merged=loadWaterPresets().map(p=>({...p,version:1}));
 for(const p of data.presets){const i=merged.findIndex(x=>x.name===p.name);if(i<0)merged.push(p);else merged[i]=p;}
 localStorage.setItem('ridgewings-water-presets-v1',JSON.stringify(merged));
 if(data.default)localStorage.setItem(WATER_DEFAULT_KEY,JSON.stringify({...data.default,version:1}));
 else if(change&&'default' in change)localStorage.removeItem(WATER_DEFAULT_KEY);
 return data;
}
