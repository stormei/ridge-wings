import {m75For} from './m74-profile.js';

export function m76For(search){
 return m75For(search)&&new URLSearchParams(search).get('field76')!=='0';
}
export const m76=m76For(globalThis.location?.search);

// A stable radius for the adaptive tree setting. Both the CPU packer and
// the vertex dissolve receive the same multiplier through setSettings.
export function fieldTreeScale(near,automatic){
 if(!automatic)return near?1.24:1;
 return near?1.12:.86;
}

// Limit supersampling at startup. Adaptive scenery can scale down independently.
export function sceneryCeiling(width,height,dpr){
 const limit=Math.sqrt(1500000/(width*height));
 return Math.min(dpr,1.5,Math.max(1,limit));
}

// Match the 1440 x 900 benchmark's minimum landscape workload on wider
// displays. Do not go below 65% per axis, even on an external monitor.
export function sceneryFloor(width,height){
 return Math.max(.65,Math.min(.76,.76*Math.sqrt(1440*900/(width*height))));
}
