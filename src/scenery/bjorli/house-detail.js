import {buildingProfile} from '../building-finish.js';

// createGableRoof has its ridge on local Z. Return the very same transform
// for the instanced roof, bargeboards, ridge cap and chimney.
export function roofFrame(spec,finish){
 const [,,w,d,angle,h]=spec;
 const fitted=finish?.profile;
 const fallback=buildingProfile(w,d,h);
 // Wide livestock halls without an elevation fit have a shallow sheet
 // metal pitch. Do not infer a new ridge for a surveyed structure.
 if(!fitted&&finish?.wallType===3&&w*d>550){
  fallback.eave=Math.max(3.4,h-1.6);
  fallback.rise=Math.min(3.4,Math.min(w,d)*.16);
 }
 const {eave,rise,turn}=fitted??fallback;
 return {eave,rise,turn,angle:angle-turn+Math.PI/2,
  length:(turn?w:d)+.4,span:(turn?d:w)+.4};
}

// Door positions are also used for real projecting hoods and steps.
// An agricultural hall has high daylight windows and a sliding door.
export function openings(spec,eave,finish,emit){
 const [,,w,d]=spec;
 const barn=finish?.wallType===3,shed=finish?.wallType===4;
 const cabin=finish?.wallType===2;
 const floors=barn||shed||cabin?1:Math.max(1,Math.min(3,Math.round(eave/2.85)));
 const level=eave/floors;
 if(level<1.7)return;
 const entrance=(w>=d?0:1)+(barn?1:0);
 for(let side=0;side<4;side++){
  const span=side%2?d:w;
  const bays=Math.max(1,Math.min(9,Math.floor(span/(barn?4.8:shed?4:2.8))));
  const pitch=span/bays;
  for(let floor=0;floor<floors;floor++)for(let i=0;i<bays;i++){
   const door=side===entrance&&!floor&&i===Math.floor(bays/2);
   const u=pitch*(i+.5-bays*.5);
   if(door&&(barn||shed)){
    emit(side,u,.09,Math.min(pitch*.84,barn?4.25:2.8),Math.min(eave-.24,barn?3.7:2.4),4);
   }else if(!door&&(shed||barn)){
    if(barn&&span>=8)emit(side,u,Math.max(.54,eave-.99),Math.min(pitch*.48,1.8),.56,0);
   }else{
    const bottom=door?.18:level*(floor+.28);
    emit(side,u,bottom,Math.min(pitch*.54,door?1.18:1.55),
     door?Math.min(2.18,level-.28):Math.min(1.52,level*.54),door?1:0);
   }
  }
 }
}

export function solidJoinery(spec,ground,finish,box){
 const [x,z,w,d,angle]=spec;
 const trim=finish?.wallType===2?0xb9ab8c:0xe2d9bd;
 const {eave}=roofFrame(spec,finish);
 openings(spec,eave,finish,(side,u,y,width,height,tile)=>{
  const a=angle+side*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
  const edge=(side%2?w:d)*.5;
  function place(du,dy,v,l,h,b,colour,roll=0){
   box(x+(u+du)*c-(edge+v)*s,ground+y+dy,z+(u+du)*s+(edge+v)*c,a,l,h,b,colour,roll);
  }
  if(tile===0){
   place(0,-.025,.09,width+.15,.09,.23,trim);
   place(0,height+.045,.07,width+.18,.12,.18,0x554739);
   return;
  }
  if(tile===4){
   place(0,height+.06,.08,width+.31,.11,.16,0x292b2a);
   place(0,height*.5,.07,.075,height,.095,0x4d3829);
   return;
  }
  const awning=Math.min(width+.78,(side%2?d:w)-.16);
  place(0,-.21,.49,awning,.42,1.06,0x766e60);
  place(0,-.21,1.17,awning-.22,.21,.36,0x918776);
  if(eave<y+height+.18)return;
  place(0,height+.06,.54,awning,.13,1.24,0x353736,.19);
  for(const sign of [-1,1])place(sign*(awning*.5-.13),height*.5,.93,.115,height,.115,trim);
 });
}
