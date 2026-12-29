import {retainsJoinery,localPaint} from './local-homes.js';
import {createRauma} from './m16-surface.js';
import {createBjorliRiver,riverGroup} from './bjorli-river.js';
import {isBjorliApronArea,isBjorliRunwayRoute} from './bjorli-airfield-surfaces.js';
import {createBjorliAirfield} from './bjorli-airfield.js';
import {BJORLI_VEGETATION_EXCLUSIONS as BJORLI_DATA} from './bjorli-vegetation-exclusions.js';
import {createMappedScenery} from './mapped-scenery.js';
export {createMappedScenery};
export {createLandCoverIndex,bjorliLandClassAt} from './bjorli-land-cover.js';

export function createBjorliScenery(options){
 // Existing road overlays must stop at the authored pavement, including when
 // the coarse terrain arrives before the final graded surface.
 const roads=options.modernRoads?[]:BJORLI_DATA.roads.flatMap(route=>{
  if(isBjorliRunwayRoute(route))return [];
  const [x0,z0,x1,z1,width,unpaved]=route,dx=x1-x0,dz=z1-z0,length2=dx*dx+dz*dz;
  const t=length2?Math.max(0,Math.min(1,((245-x0)*dx+(235-z0)*dz)/length2)):0;
  if(Math.hypot(x0+t*dx-245,z0+t*dz-235)>150)return [route];
  const count=Math.max(1,Math.ceil(Math.sqrt(length2)/4)),parts=[];
  for(let i=0;i<count;i++){const a=i/count,b=(i+1)/count;if(isBjorliApronArea(x0+(a+b)*.5*dx,z0+(a+b)*.5*dz))continue;parts.push([x0+a*dx,z0+a*dz,x0+b*dx,z0+b*dz,width,unpaved]);}
  return parts;
 });
 const structures=options.localHomes?BJORLI_DATA.structures.filter(retainsJoinery):BJORLI_DATA.structures;
 const mapped=createMappedScenery({...options,paint:options.localHomes?localPaint(true):null,data:{...BJORLI_DATA,structures,roads},name:'BJORLI'});
 const water=riverGroup(options.scene);
 const river=(options.mappedRiver?createRauma:createBjorliRiver)({...options,root:water});
 const detail=createBjorliAirfield({...options,onReplace:mapped.replaceStructure});
 return {root:mapped.root,airfield:detail.root,prepareApron:detail.prepareApron,prepareAirfield:detail.update,ready:detail.ready,status:detail.status,setVisible(value){mapped.root.visible=water.visible=value;detail.setVisible(value);},update(viewer,time){mapped.update(viewer,time);river?.update(viewer,time);detail.update(viewer,time);},dispose(){river?.dispose();water.removeFromParent();detail.dispose();mapped.dispose();}};
}
