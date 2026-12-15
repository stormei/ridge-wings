// Explicitly synthetic inspection terrain, used only in local model viewers.
// Gameplay supplies its actual terrainAtWorld sampler through the same API.
export function inspectionTerrain(x,z){
 const valley=Math.exp(-((x*.00034+Math.sin(z*.00032)*.65)**2));
 return 650+1100*(1-valley)+220*Math.sin(x*.0009+z*.00034)+110*Math.cos(z*.0012-x*.00035)+95*Math.sin(x*.0022+Math.sin(z*.0009))*Math.cos(z*.0016);
}
export const inspectionNavigation={
 fix:3,airborne:true,east:3,north:4,
 airports:[{name:'DEMO FIELD',id:'DEMO',x:0,z:0,elevationM:inspectionTerrain(0,0)}],
 mapTerrain:inspectionTerrain,
 mapGeography:{elevationM:0,land:[],roads:[],places:[{name:'DEMO VALLEY',east:1700,north:1700},{name:'DEMO RIDGE',east:-2300,north:3800}]},
 taskPoints:[{name:'DEMO FIELD',x:0,z:0},{name:'RIDGE TP',x:3000,z:-5000}],airportCode:'DEMO'
};
