import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionFrame} from '../../rendering/babylon/inspection.js';
import {BJORLI_RUNWAY} from '../../scenery/bjorli/bjorli-airfield-layout.js';
import {createShowcaseTerrain,SHOWCASE_SITE} from '../../showcase/showcase-terrain.js';
import {ACTION_AIRFIELD} from '../../showcase/showcase-action.js';
import {createVegetation} from '../../scenery/vegetation/vegetation.js';
import {createGroundColour} from '../../scenery/vegetation/ground-colour.js';
import {bjorliLandClassAt} from '../../scenery/bjorli/bjorli-land-cover.js';

// The menu operates in ENLB metres. Transform the terrain only, leaving
// the vegetation and camera together in the same local coordinate system.
export function createAirfieldPreviewScenery({scene,renderer,camera,sunDirection}){
 const root=new InspectionFrame();root.name='In-game Bjorli terrain';scene.add(root);
 const eastScale=111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
 const east=(ACTION_AIRFIELD.lon-SHOWCASE_SITE.lon)*eastScale;
 const south=(SHOWCASE_SITE.lat-ACTION_AIRFIELD.lat)*111320;
 const scale=111320*Math.cos(ACTION_AIRFIELD.lat*Math.PI/180)/eastScale;
 const terrain=createShowcaseTerrain(root,renderer,()=>{}, {site:ACTION_AIRFIELD,radius:2,detailLimit:4});
 let ground=null;
 root.scale.x=scale;
 root.position.set(-east*scale,-ACTION_AIRFIELD.elevation,-south);
 const view=new Vector3();
 const groundColour=createGroundColour(4,{feather:.004});
 const vegetation=createVegetation({
  scene,renderer,camera,sunDirection,groundColour,settings:{quality:'low'},
  location:{...ACTION_AIRFIELD,icao:'ENLB',elevationM:ACTION_AIRFIELD.elevation,treelineM:1080,
   headingDeg:BJORLI_RUNWAY.headingDeg,runwayM:BJORLI_RUNWAY.lengthM,widthM:BJORLI_RUNWAY.widthM},
  sampleHeight(x,z){
   const height=terrain.vegetationHeightAt(east+x/scale,south+z);
   return height===null?null:height-ground;
  },
  sampleLandClass:bjorliLandClassAt,
  terrainRevision:()=>terrain.vegetationRevision(view.x,view.z),
  isReady:()=>ground!==null
 });
 root.userData.update=time=>{
  if(ground===null){
   ground=terrain.vegetationHeightAt(east,south);
   if(ground!==null)root.position.y=-ground;
  }
  view.set(camera.position.x/scale+east,camera.position.y-root.position.y,camera.position.z+south);
  terrain.update(time,view);
  terrain.updateVegetationColour(groundColour,view.x,view.z,east,south,scale);
  if(ground!==null)vegetation.update(camera.position);
 };
 root.userData.dispose=()=>{vegetation.dispose();terrain.dispose();scene.remove(root);};
 return root;
}
