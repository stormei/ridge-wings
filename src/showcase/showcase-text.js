export const SHOWCASE_SUBTITLE='Eivind Stormyr · AI-assisted development portfolio';
export const SHOWCASE_STORY=[
 ['Climb together.','Arcus & AS33 · shared rising air · live flight dynamics.'],
 ['Find lift. Stay airborne.','Explore the slopes and follow rising air.'],
 ['Behind the flight','JSBSim flight dynamics. Volumetric clouds.\nRendered in real time, in your browser.'],
 ['Room to explore.','Real-world terrain beneath changing skies.'],
 ['Electric flight. Pure soaring.','AS33 Me · deploy, start and fly under electric power.'],
 ['Among the clouds.','Room to turn. A sky to explore.']
];
export const SHOWCASE_CARDS={
 4:['Climb together.'],
 1:['Find lift. Stay airborne.','Behind the flight'],
 2:['Room to explore.','Music'],
 7:['Among the clouds.'],
 11:['Electric flight. Pure soaring.'],
 3:['RidgeWings']
};
export function showcaseLocation(chapter){
 return chapter===7?'Bjorli · Lesja':chapter===2?'Molde · Moldefjord':chapter===0?'Bjorli · Romsdalen':'Romsdalen';
}
export function showcaseCardOpacity(local,duration,count){
 const slot=duration/Math.max(1,count),within=local%slot;
 // Quiet lead-in and a substantial gap between cards, not back-to-back text.
 const start=slot*.15,end=slot*.75,fade=Math.min(1.4,slot*.12);
 return Math.max(0,Math.min(1,(within-start)/fade,(end-within)/fade));
}
