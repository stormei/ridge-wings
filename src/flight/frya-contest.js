import {createNorwayTerrain} from '../scenery/terrain/norway-terrain.js';
import {fryaWind} from '../atmosphere/frya-day.js';
import {createLocalFrame} from '../simulation/local-frame.js';

// The Frya contest track falls inside the existing Starmoen NHM grid.
// Convert metres via geographic coordinates because the two east scales differ.
export function fryaContestTerrain(origin){
 const source=createNorwayTerrain('starmoen');
 const cos=a=>Math.cos(a*Math.PI/180);
 const dx=(origin.lon-11.672)*111320*cos(60.879),dz=(60.879-origin.lat)*111320;
 const scale=cos(60.879)/cos(origin.lat);
 return {...source,get ready(){return source.ready;},get tileCount(){return source.tileCount;},
  ensure:(x,z)=>source.ensure(dx+x*scale,dz+z),
  sample:(x,z,fallback)=>source.sample(dx+x*scale,dz+z,fallback)};
}

// Adjust only the near-ground station component of the M28 preset.
// Preserve the terrain, shelter, convection and gust residuals of the shared solver.
const reference=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
export function contestWind(origin){
 const frame=createLocalFrame(origin);
 return (p,air,speed,from)=>{
  if(air.agl>=700)return air;
  const {lat,lon}=frame.toGeographic(p.x,p.z);
  const {x,z}=reference.toLocal(lat,lon);
  const original=fryaWind(p.x,p.z,air.agl,speed,from);
  const local=fryaWind(x,z,air.agl,speed,from);
  return {...air,east:air.east+local.x-original.x,north:air.north-local.z+original.z};
 };
}
