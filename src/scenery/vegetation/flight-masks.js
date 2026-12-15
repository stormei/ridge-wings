import {createVegetationExclusionIndex} from './habitat.js';
import {loadOsmExclusion} from './osm-exclusion.js';
import {createAndalsnesExclusion} from './andalsnes-exclusion.js';

// Retain the simulator's local vector features, including structures which
// are smaller than one WorldCover pixel. These checks never feed the FDM.
export async function loadFlightMasks(site,riverExtract,vagaData,moldeLandIndex,signal) {
  const tests=[];
  const segments=[];
  for(const {points,width} of riverExtract?.rivers??[]){
    for(let i=1;i<points.length;i++)segments.push([...points[i-1],...points[i],width*.5+2]);
  }
  if(segments.length)tests.push(createVegetationExclusionIndex({segments}));
  if(vagaData)tests.push(createVegetationExclusionIndex(vagaData));
  if(site.icao==='LSZX'){
    const response=await fetch('/scenery/schanis/buildings.json',{signal});
    if(response.ok){
      const {buildings}=await response.json();
      tests.push(createVegetationExclusionIndex({polygons:buildings.map(row=>row[3])}));
    }
  }
  const [osm,molde,town]=await Promise.all([loadOsmExclusion(site,{signal}),moldeLandIndex,
    site.icao==='ENML'?createAndalsnesExclusion(site,{signal}):null]);
  if(town)tests.push(town);
  if(molde?.isExcluded)tests.push(molde.isExcluded);
  tests.push(osm);
  return {
    isExcluded(x,z,code){
      for(const test of tests)if(test(x,z,code))return true;
      return false;
    },
    bytes:osm.byteLength??0,speciesAt:molde?.speciesAt,treesNear:molde?.treesNear
  };
}
