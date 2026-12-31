import {groundScans} from './terrain/ground-scans.js';
import {vergeTemplates} from '../flight/bjorli-verge.js';
import {paintApron} from './bjorli/bjorli-airfield-surfaces.js';
import {groundEquipment} from './bjorli/bjorli-airfield-details.js';
import {bankLayout} from './bjorli/m79-banks.js';
import {m79} from './bjorli/field-features.js';
import {arrivalWear} from './bjorli/bjorli-apron-wear.js';
import {useMappedRiver} from './terrain/site-terrain.js';
import {channelAt} from './bjorli/m16-channel.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera,InspectionFrame} from '../rendering/babylon/inspection.js';
import {createRunway} from '../flight/site-runway.js';
import {sampleLodSurfaceHeight} from './terrain/terrain-clipmap.js';
import {createSceneryRegions,siteFrame,localRings} from './terrain/scenery-regions.js';
import {createPriorityLandmarks} from './bjorli/priority-landmarks.js';
import {createRegionalSettlement} from './regional-settlement.js';
import {createBjorliScenery,createMappedScenery,createLandCoverIndex,bjorliLandClassAt} from './bjorli/bjorli-scenery.js';
import {clubhouseTrees} from './bjorli/m74-trees.js';
import {createMoldeBridge} from './molde/molde-bridge.js';
import {createMoldeLandmarks} from './molde/molde-landmarks.js';
import {createMoldeTraffic} from './molde/molde-traffic.js';
import {createShowcaseVessels} from '../showcase/showcase-vessels.js';
import {createSchanisBuildings} from './schanis-buildings.js';
import {VAGA_SCENERY_DATA} from './vaga-scenery-data.js';
import {createVegetation} from './vegetation/vegetation.js';
import {loadFlightMasks} from './vegetation/flight-masks.js';
import {fieldWind,plantWind} from './bjorli/m77.js';

function mount(scene,frame,name){
 const root=new InspectionFrame();
 root.name=name;
 root.position.set(frame.x,frame.y,frame.z);
 root.scale.x=frame.sx;
 scene.add(root);
 return root;
}

export function createArrivalScenery({scene,renderer,origin,sites,rings,camera,revision,sunDirection,
 waterAt,riverTiles,sampleHeight,sampleWind,trees,traffic,setLocalForest,groundSpeed}){
 const canvas=renderer.domElement,params=new URLSearchParams(location.search);
 const status={};
 function report(id,phase){
  if(phase==='away')delete status[id];else status[id]=phase;
  canvas.dataset.sceneryRegions=JSON.stringify(status);
 }
 // These datasets contain their own geographic tile and distance indices.
 // A landmark halfway between airports must not depend on airport radius.
 let corridor,wear;
 const enhanced=params.get('m73')!=='0';
 const frame=siteFrame(origin,sites.bjorli);
 const point=new Vector3();
 function updateCorridor(position,now,world){
  if(origin.icao==='ENLB')return;
  frame.local(position,point);
  const distance=Math.hypot(point.x,point.z);
  if(distance>20000)wear=null;
  else if(distance>=14000){
   const prepare=()=>(wear??=arrivalWear(paintApron(),
    params.get('grassdetail')!=='0'?vergeTemplates(enhanced):null,m79?bankLayout():null,groundEquipment())).step();
   if(world)world.run('apron',prepare,distance<16000);
   else prepare();
  }
  if(distance>140000){
   corridor?.dispose();corridor=null;return;
  }
  if(!corridor){
   const local=localRings(frame,rings),root=mount(scene,frame,'Regional scenery · ENLB');
   const landmarks=params.get('landmarks')==='0'?null:createPriorityLandmarks(root,local,
    stats=>{canvas.dataset.landmarks=JSON.stringify(stats);},sunDirection);
   const settlement=params.get('scenery23')==='0'?null:createRegionalSettlement({scene:root,site:sites.bjorli,
    gravel:groundScans(renderer.materials.sceneryLoader).gravel.value,
    landmarks:!!landmarks,includeLocal:true,rings:local,revision,
    onStats:stats=>{canvas.dataset.regionalSettlement=JSON.stringify(stats);}});
   corridor={landmarks,settlement,dispose(){
    landmarks?.dispose();settlement?.dispose();scene.remove(root);
   }};
  }
  corridor.landmarks?.update(point,now);
  corridor.settlement?.update(point,world,frame.sx);
 }

 async function load({frame,id,site,rings:local},signal){
  const root=mount(scene,frame,'Arrival · '+site.icao);
  root.visible=false;
  const enlb=id==='bjorli',molde=id==='molde';
  const mappedRiver=enlb&&useMappedRiver(params);
  const localCamera=new InspectionCamera(camera.fov,camera.aspect,camera.near,camera.far);
  const resources=[];
  function own(resource){resources.push(resource);return resource;}
  let forest,usingForest=false;
  function dispose(){
   if(usingForest)setLocalForest(false);
   for(const item of resources.reverse())item.dispose();
   scene.remove(root);
   if(enlb)delete canvas.dataset.arrivalAirfield;
  }
  function height(x,z){
   for(const r of local)if(r.mesh?.visible){
    const y=sampleLodSurfaceHeight(r,x,z);
    if(Number.isFinite(y))return y;
   }
   return null;
  }
  const ground=(x,z)=>height(x,z)??sampleHeight(frame.x+frame.sx*x,frame.z+z)-frame.y;
  try{
   const staged=enlb?wear?.pixels:null;
   const strip=own(createRunway(root,renderer,site,id,enlb&&enhanced,false,staged));
   // Ownership of the verge geometry passes to the strip, including disposal.
   if(staged)staged.verge=null;
   const options={scene:root,sampleHeight:ground,isReady:()=>height(0,0)!==null,
    getTerrainRevision:revision,terrainRings:local};
   const homes=corridor?.settlement;
   const vectors=enlb?own(createBjorliScenery({...options,camera:localCamera,sunDirection,mappedRiver,riverTiles,
    shoreline:mappedRiver?{lakeLevel:site.waterElevationM,gravel:groundScans(renderer.materials.sceneryLoader).gravel.value}:null,
    sampleWind,apronWear:staged,windClock:()=>performance.now()*.001,origin:site.elevationM,
    modernRoads:homes?.modernRoads,localHomes:homes?.localHomes,sceneryLoader:renderer.materials.sceneryLoader})):
    id==='vaga'?own(createMappedScenery({...options,data:VAGA_SCENERY_DATA,name:'VAGA'})):
    id==='schanis'?own(createSchanisBuildings(options)):null;
   const bridge=molde&&own(createMoldeBridge(root,site,height));
   const city=molde&&own(createMoldeLandmarks(root,site,height));
   const cars=molde&&own(createMoldeTraffic(root,site,height));
   const boats=molde&&own(createShowcaseVessels(root,{renderer,site,airportTraffic:true,extraBoats:18,coastalShip:true,coastalShipCount:4}));
   const preparation=enlb&&renderer.prepareArrival?.(root);
   if(preparation){
    own(preparation);
    preparation.enqueue(strip.runwayGroup);
    preparation.enqueue(vectors.root);
    vectors.ready.then(()=>preparation.enqueue(vectors.airfield));
   }
   let masks,mode,previous,previousTraffic,apronReady=false,prepared=false;
   function startForest(){
    let landClass=enlb?bjorliLandClassAt:id==='vaga'?createLandCoverIndex(VAGA_SCENERY_DATA):()=>0;
    const land=molde?import('./molde/molde-vegetation.js').then(m=>{
     const map=m.createMoldeVegetationMap(site);
     landClass=map.landClassAt;
     return map;
    }):null;
    loadFlightMasks(site,null,id==='vaga'?VAGA_SCENERY_DATA:null,land,signal)
     .then(value=>{if(!signal.aborted)masks=value;})
     .catch(error=>{if(!signal.aborted)console.warn('Arrival vegetation masks unavailable',error);});
    const settings={quality:trees()==='on'?'high':trees(),adaptive:trees()==='on'};
    forest=own(createVegetation({...options,flightFlora:true,renderer,camera:localCamera,location:site,siteFrame:frame,
     settings,sunDirection,terrainRevision:revision,scenery26:enlb,rockPlants:enlb,
     isReady:()=>!!masks&&options.isReady(),sampleHeight:height,
     sampleLandClass:(x,z)=>landClass(x,z),
     isExcluded:(x,z,code)=>masks.isExcluded(x,z,code)||enlb&&
      (corridor?.landmarks?.isExcluded(x,z)||homes?.isExcluded(x,z)),
     treesNear:(x,z,r)=>enlb?clubhouseTrees:masks.treesNear?.(x,z,r),
     speciesAt:molde?(x,z,roll)=>masks.speciesAt?.(x,z,roll)??2:null,
     isWater:(x,z,h)=>h+site.elevationM<=0||waterAt(frame.x+x*frame.sx,frame.z+z)||mappedRiver&&channelAt(x,z)?.bank>0
    }));
    mode=trees();
   }
   return {dispose,update(eye,now,dt,visible,detail){
    root.visible=visible;
    if(!visible){
     if(usingForest){setLocalForest(false);usingForest=false;}
     // Split apron construction and forest setup across the inbound leg.
     // Stay under the hidden root until coverage and visibility agree.
     if(enlb&&!signal.aborted){
      const distance=Math.hypot(eye.x,eye.z);
      if(!apronReady&&distance<13600&&options.isReady()){
       vectors.prepareApron();
       apronReady=true;
      }else if(!prepared&&distance<13200&&options.isReady()){
       vectors.prepareAirfield(eye,now*.001);
       preparation?.enqueue(vectors.airfield);
       prepared=true;
      }else if(!forest&&distance<12100&&trees()!=='off')startForest();
     }
     return;
    }
    frame.local(camera.position,localCamera.position);
    const q=camera.quaternion;
    localCamera.quaternion.set(q.x,q.y,q.z,q.w);
    localCamera.aspect=camera.aspect;localCamera.fov=camera.fov;
    localCamera.near=camera.near;localCamera.far=camera.far;
    Matrix.FromArrayToRef(camera.projectionMatrix.elements,0,localCamera.projection);
    localCamera.projection.invertToRef(localCamera.inverseProjection);
    localCamera.updateMatrixWorld();
    const t=now*.001;
    {
     if(!forest&&trees()!=='off')startForest();
     if(forest&&mode!==trees()){
      mode=trees();forest.setEnabled(mode!=='off');
      if(mode!=='off')forest.setSettings({quality:mode==='on'?'high':mode,adaptive:mode==='on'});
     }
     forest?.update(eye);
     const replace=!!forest&&!!masks&&mode!=='off'&&(usingForest||forest.stats.submitted>0);
     if(replace!==usingForest){setLocalForest(replace);usingForest=replace;}
    }
    vectors?.update(eye,t);
    if(enlb){
     vectors.airfield.visible&&=detail;
     const next=JSON.stringify(vectors.status);
     if(previous!==next){canvas.dataset.arrivalAirfield=next;previous=next;}
     if(strip.verge){
      const w=sampleWind(camera.position);
      plantWind(fieldWind,w.east,w.north,dt);
      strip.verge.update(camera.position,dt,w.east,w.north,renderer.frameBudget?.stats,groundSpeed());
     }
    }
    if(molde){
     if(previousTraffic!==traffic()){previousTraffic=traffic();cars.setEnabled(previousTraffic);}
     bridge.update(t);city.update(t,localCamera.position);cars.update(t,localCamera.position);
     boats.update(t,true,localCamera.position);
    }
   }};
  }catch(error){dispose();throw error;}
 }
 const regions=createSceneryRegions({origin,sites,rings,load,report});
 return {update(position,now,dt,world){updateCorridor(position,now,world);regions.update(position,now,dt,world);},
  dispose(){regions.dispose();corridor?.dispose();}};
}
