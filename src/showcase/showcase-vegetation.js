import {createVegetation} from '../scenery/vegetation/vegetation.js';
import {createGroundColour} from '../scenery/vegetation/ground-colour.js';
import {isMappedVegetationExclusion} from '../scenery/vegetation/habitat.js';
import {createAndalsnesExclusion} from '../scenery/vegetation/andalsnes-exclusion.js';
import {bjorliLandClassAt} from '../scenery/bjorli/bjorli-scenery.js';
import {isBjorliApronArea} from '../scenery/bjorli/bjorli-airfield-surfaces.js';
import {LESJASKOGSVATNET_WATER} from '../scenery/bjorli/bjorli-water-data.js';
import {createWaterBoundaryIndex} from '../scenery/water/water-boundary-index.js';
import {ACTION_AIRFIELD} from './showcase-action.js';
import {applyShowcaseTreeShade} from './showcase-cloud-shadows.js';
import {SHOWCASE_SITE} from './showcase-terrain.js';

const moldeAirport={lat:62.745594,lon:7.267617,headingDeg:70.98,runwayM:2220};
const eastMetres=111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
function airfieldFrame(field){
 const origin=(field.lon-SHOWCASE_SITE.lon)*eastMetres;
 const scale=111320*Math.cos(field.lat*Math.PI/180)/eastMetres;
 const south=(SHOWCASE_SITE.lat-field.lat)*111320;
 return {east:x=>(x-origin)*scale,south:z=>z-south};
}
const enlb=airfieldFrame(ACTION_AIRFIELD),enml=airfieldFrame(moldeAirport);
const sin=Math.sin(ACTION_AIRFIELD.heading),cos=Math.cos(ACTION_AIRFIELD.heading);
const inLake=createWaterBoundaryIndex(LESJASKOGSVATNET_WATER);

// Blend the same inferred maritime and inland limits used in free flight
// along the eastward route between the two airfields, independent of cuts.
export function showcaseTreeline(x){
 const inland=Math.min(1,Math.max(0,(enml.east(x)-12000)/30000));
 return 735+(1080-735)*inland*inland*(3-2*inland);
}

// The action strip uses 120 degrees, while the mapped strip uses its actual
// endpoints. Keep both clear regardless of the film chapter being played.
export function showcaseBjorliExclusion(x,z,code){
 const e=enlb.east(x),s=enlb.south(z);
 if(inLake(e,s))return true;
 if(Math.abs(e)>6600||Math.abs(s)>5600)return false;
 return (Math.abs(e*cos+s*sin)<36&&Math.abs(e*sin-s*cos)<490)||
  isBjorliApronArea(e,s)||isMappedVegetationExclusion(e,s,code);
}

export function createShowcaseVegetation({scene,renderer,camera,sunDirection,landing}){
 const abort=new AbortController();
 const time={value:0},strength={value:0};
 const groundColour=createGroundColour(4,{feather:.004});
 let terrain=null,molde=null,andalsnes=null,fjord=false,nextReport=0;
 const layer=createVegetation({
  scene,renderer,camera,sunDirection,groundColour,location:{...SHOWCASE_SITE,icao:'SHOWCASE',treelineM:showcaseTreeline},
  settings:{quality:'medium',adaptive:true},
  applyCloudShade:shader=>applyShowcaseTreeShade(shader,time,strength),
  sampleHeight:(x,z)=>terrain?.vegetationHeightAt(x,z)??null,
  isReady:()=>!!terrain?.hasTerrain,
  terrainRevision:()=>terrain?.vegetationRevision(camera.position.x,camera.position.z),
  isWater:(x,z,h)=>h<=1||terrain?.isSea(x,z),
  sampleLandClass:(x,z)=>fjord?molde?.landClassAt(enml.east(x),enml.south(z))??0:
   bjorliLandClassAt(enlb.east(x),enlb.south(z)),
  isExcluded(x,z,code){
   if(fjord)return molde?.isExcluded(enml.east(x),enml.south(z),code)??true;
   if(z<-13000&&andalsnes?.(x,z))return true;
   return showcaseBjorliExclusion(x,z,code);
  }
 });
 const warn=error=>{if(!abort.signal.aborted)console.warn('Showcase land masks unavailable',error);};
 createAndalsnesExclusion(SHOWCASE_SITE,{signal:abort.signal}).then(test=>{
  if(abort.signal.aborted)return;
  andalsnes=test;
  if(!fjord&&camera.position.z<-13000)layer.invalidate();
 }).catch(warn);
 return {
  // The fjord scene is preloaded behind other shots. Skip its large OSM
  // extract altogether in the short film which never visits this site.
  prepareMolde(){
   import('../scenery/molde/molde-vegetation.js').then(({createMoldeVegetationMap})=>{
    if(abort.signal.aborted)return;
    molde=createMoldeVegetationMap(moldeAirport);
    if(fjord)layer.invalidate();
   }).catch(warn);
  },
  update(surface,seconds,inMolde){
   if(terrain!==surface){
    terrain=surface;
    layer.setEnabled(!!terrain);
    if(terrain)layer.invalidate();
    else delete renderer.domElement.dataset.showcaseVegetation;
    nextReport=0;
   }
   if(!terrain)return;
   fjord=inMolde;
   time.value=seconds;
   strength.value=(landing||fjord) ? .32 : 0;
   terrain.updateVegetationColour(groundColour,camera.position.x,camera.position.z);
   layer.update(camera.position);
   const now=performance.now();
   if(now>=nextReport){
    nextReport=now+500;
    const {generated,submitted,visible,lod,tiles,pending}=layer.stats;
    renderer.domElement.dataset.showcaseVegetation=JSON.stringify({fjord,generated,submitted,visible,lod,tiles,pending});
   }
  },
  dispose(){abort.abort();layer.dispose();}
 };
}
