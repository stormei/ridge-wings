// Reproducible render fixtures, deliberately isolated from saved weather and
// flight physics. Only enabled for frozen Arcus and AS 33 Me inspections.
export const arcusAcceptanceCases=Object.freeze({
 midday:Object.freeze({hour:14,cover:.38,base:1600,depth:1450,highCover:.18}),
 lowSun:Object.freeze({hour:20,cover:.38,base:1600,depth:1450,highCover:.18}),
 overcast:Object.freeze({hour:14,cover:.98,base:2400,depth:1000,highCover:.55})
});
export function applyArcusAcceptanceCase(environment,name,instant){
 if(!Object.hasOwn(arcusAcceptanceCases,name))return null;
 const preset=arcusAcceptanceCases[name];
 environment.setCloudComparisonMode('conditions');
 environment.setTimeOfDay(preset.hour,true,instant);
 environment.setCloudCover(preset.cover);
 environment.setCloudLayer(preset.base,preset.depth);
 environment.setHighCloudLayer(preset.highCover,6500);
 return {...preset,name,date:'2026-06-19',renderOnly:true};
}
