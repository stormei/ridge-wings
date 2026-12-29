import {attachGround,GroundPart} from '../airfield/ground.js';
import {siteFrame,localRings} from '../terrain/scenery-regions.js';
import {createWaterBoundaryIndex} from './water-boundary-index.js';
import {createRegionalHydro} from './regional-hydro.js';
import {primaryBanks,fitShelf} from '../terrain/lake-shelf.js';
import {channelAt} from '../bjorli/m16-channel.js';

// The NVE sheets and local shoreline atlas use ENLB metres, even when
// the flight, camera, sea plane and sun are based at another airfield.
export function flightWaterRegion(origin,site){
 const frame=siteFrame(origin,site);
 const east=x=>(x-frame.x)/frame.sx,south=z=>z-frame.z;
 const contains=createWaterBoundaryIndex(site.waterPolygons);
 const banks=primaryBanks(site);
 const waterSite={...site,elevationM:origin.elevationM,waterFrame:frame};
 function level(x,z){
  return contains(east(x),south(z))?site.waterElevationM:null;
 }
 function mirrorLevel(x,z,stream){
  const a=east(x),b=south(z);
  // The authored surface has 4 cm clearance. NVE triangles have 6 cm.
  if(contains(a,b))return site.waterElevationM-origin.elevationM+.04;
  const h=stream.level(a,b);
  return h==null?null:h-origin.elevationM+.06;
 }
 function riverAt(x,z){
  const p=channelAt(east(x),south(z));
  return p&&p.bank>0?p.level-origin.elevationM+.06:null;
 }
 function shelf(masks,x,z,ground,wet){
  const a=east(x),b=south(z);
  const edges=masks?.get(Math.floor(a/20000)+'_'+Math.floor(b/20000))?.edges;
  return fitShelf(edges,a,b,ground,wet,true)??fitShelf(banks,a,b,ground,contains(a,b));
 }
 function coastView(coast){
  if(!coast)return null;
  return {loaded:coast.loaded,get revision(){return coast.revision;},
   isSea:(x,z)=>coast.isSea(frame.x+x*frame.sx,frame.z+z),
   set mouths(items){coast.mouths=items.map(p=>({...p,x:frame.x+p.x*frame.sx,z:frame.z+p.z,dx:p.dx*frame.sx}));}
  };
 }
 function mount(options,create=createRegionalHydro){
  const root=attachGround(options.scene,new GroundPart());
  root.name='Regional water · ENLB';
  root.position.set(frame.x,frame.y,frame.z);
  root.scale.x=frame.sx;
  const stream=create({...options,scene:root,origin:site.elevationM,
   rings:localRings(frame,options.rings),coast:coastView(options.coast),
   sampleHeight:(x,z)=>options.sampleHeight(frame.x+x*frame.sx,frame.z+z)-frame.y,
   primary:(x,z)=>contains(x,z)||options.primary?.(x,z)});
  // Set the first demand before the manifest resolves, so a distant
  // launch does not briefly download the nine central Bjorli tiles.
  stream.predict({x:east(0),z:south(0),vx:0,vz:0});
  const eye={};
  return {stats:stream.stats,tiles:stream.tiles,masks:stream.masks,
   get waiting(){return stream.waiting;},get version(){return stream.version;},
   level:(x,z)=>level(x,z)??stream.level(east(x),south(z)),
   mirrorLevel:(x,z)=>mirrorLevel(x,z,stream),
   localWet:(x,z)=>stream.localWet(east(x),south(z)),
   footprint:b=>stream.footprint(b&&frame.bounds(b)),
   predict({x,z,vx=0,vz=0}){stream.predict({x:east(x),z:south(z),vx:vx/frame.sx,vz});},
   update(p,t){stream.update(frame.local(p,eye),t);},
   dispose(){stream.dispose();root.removeFromParent();}
  };
 }
 return {frame,waterSite,level,riverAt,shelf,mount};
}
