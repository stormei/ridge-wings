// The scene clock owns every fade, including when playback pauses or loops.
export function sceneCaption(local,seconds,count,detailStarts){
 const start=.55,detailsStart=4.65,end=seconds-.65;
 const slot=Math.min(4.5,(end-detailsStart)/count);
 const heading=local<detailsStart;
 const index=detailStarts?detailStarts.findLastIndex(start=>local>=start):heading?-1:Math.floor((local-detailsStart)/slot);
 const age=heading?local-start:local-(detailStarts?.[index]??(detailsStart+index*slot));
 const length=heading?3.8:slot-.18;
 const ramp=Math.max(0,Math.min(1,age/.45,(length-age)/.45));
 return {index,opacity:index<count?ramp*ramp*(3-2*ramp):0};
}
