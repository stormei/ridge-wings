// Visual-only budgets and hysteresis. These are presentation choices, not
// calibrated structural or aerodynamic specifications.
export function chooseArcusLod(distance,current=0,cockpit=false){
 if(cockpit)return 0;
 const d=Number.isFinite(distance)?Math.max(0,distance):0;
 if(current===2)return d<54?0:d<162?1:2;
 if(current===1)return d<54?0:d>=198?2:1;
 return d>=198?2:d>=66?1:0;
}
export const arcusFlexUpdateHz=(lod,cpuMs=0)=>lod===0?(cpuMs>3?15:30):lod===1?15:8;
