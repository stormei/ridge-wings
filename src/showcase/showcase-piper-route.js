// Broad Romsdalen river corridor, away from the Trollveggen cliff face.
// Shared by the camera director and imagery prioritisation.
export function piperScenicGeo(seconds){
 const t=Math.max(0,Math.min(100,seconds)),heading=-1.23,distance=t*34;
 const bend=55*(1-Math.cos((t-50)*.025));
 return {lat:62.4295+Math.cos(heading)*distance/111320,
  lon:7.9704+(Math.sin(heading)*distance+bend)/(111320*Math.cos(62.4295*Math.PI/180))};
}
