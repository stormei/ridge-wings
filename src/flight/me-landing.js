// Wind components in kt relative to runway 30. Positive crosswind FROM
// the right. Keep the runway fixed even for intentional tailwind practice.
const rad=Math.PI/180,kt=.514444;
export const winds={
 calm:['Calm',0,0],head:['Head 8 kt',8,0],tail:['Tail 5 kt',-5,0],
 ...Object.fromEntries([5,10,15].flatMap(k=>[1,-1].map(side=>[
  (side>0?'right':'left')+k,[(side>0?'Right ':'Left ')+k+' kt',0,k*side]
 ])))
};
export const approaches={
 normal:['Standard',59,56,7,.066],slow:['Slow',53,51,7,.066],
 fast:['Fast',67,63,7,.066],hard:['Late flare',59,56,1.6,.025],
 bounce:['Abrupt flare',67,63,1.6,.025]
};
export function practicePlan(runway,{wind='calm',surface='dry',profile='normal',manual=false}={}){
 const [,head,cross]=winds[wind],h=runway.headingDeg*rad;
 const [,tas,target,flare,pull]=approaches[profile];
 const east=-kt*(head*Math.sin(h)+cross*Math.cos(h));
 const north=-kt*(head*Math.cos(h)-cross*Math.sin(h));
 return {wind,surface,profile,manual,head,cross,tas,target,flare,pull,east,north,
  lane:surface==='grass'?14:0,crab:Math.asin(cross/tas),
  from:(runway.headingDeg+Math.atan2(cross,head)/rad+360)%360};
}
export function landingSummary(g){
 return {touchdown:g.touchdown,bounces:g.bounces,rollM:g.roll,stopped:g.stopped,
  excursion:g.excursion,peakOffsetM:g.peakOffset,peakCompressionMm:g.compression,peakTurnDeg:g.peakTurn,loop:g.loop,scrapes:g.scrapes};
}
