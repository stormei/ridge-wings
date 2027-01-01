import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {GroundPart,groundStyle} from './airfield/ground.js';
import {attachBuilding} from './buildings.js';
import {transportRoot} from './transport.js';
import {roadNetwork} from './norwegian-roads.js';
import {bridgeEnds} from './bjorli/secondary-landmarks.js';
import {createDrapedRoadGeometry} from './scenery-surfaces.js';
import {roadCrossSection} from './bjorli/bjorli-roads.js';
import {groundScans} from './terrain/ground-scans.js';

// Roads and houses share the site frame and tile lifetime.
export function createRegionalRoads(scene,modernRoads,landmarks,height){
 const group=transportRoot('ENLB_REGIONAL_SETTLEMENT',scene);
 const concrete=groundStyle({vertexColors:true,side:Mesh.DOUBLESIDE,roughness:.82});
 const asphalt=modernRoads?groundStyle({roughness:.94,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}):groundStyle({color:0x97938a,map:roadCrossSection(),roughness:.97,transparent:true,
  depthWrite:false,opacity:.69,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3});
 if(modernRoads){
  asphalt.userData.norwegianRoads=true;
  // Borrow the local gravel already used by ground and roadside objects.
  // The scenery loader owns its lifetime across departure and arrival.
  asphalt.loadMaps=loader=>{
   asphalt.map=groundScans(loader).gravel.value;
   asphalt.loadMaps=null;
  };
 }else asphalt.userData.roadFeather=true;
 function add(tile,geometry,material,name){
  const mesh=new GroundPart(geometry,material);
  mesh.name=name;mesh.receiveShadow=true;
  group.add(mesh);tile.meshes.push(mesh);
  return mesh;
 }
 function align(tile,version){
  const {street}=tile;
  if(tile.network){
   if(tile.roadRevision!==version)tile.network.align(height);
   tile.roadRevision=version;
  }
  else if(street){
   const g=street.geometry,p=g.attributes.position;
   let changed=false;
   for(let i=0;i<p.count;i++){
    const h=height(p.getX(i),p.getZ(i));
    if(h===null)continue;
    const y=Math.fround(h+.18);
    if(y!==p.getY(i)){p.setY(i,y);changed=true;}
   }
   if(changed){p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();}
  }
 }
 function build(tile,version){
  if(modernRoads&&tile.roads.length&&!tile.street){
   const network=tile.network=roadNetwork(tile.roads,landmarks?bridgeEnds:null);
   network.align(height);tile.roadRevision=version;
   tile.street=add(tile,network.surface,asphalt,'REGIONAL_ROADS');
   if(network.structures)add(tile,network.structures,concrete,'REGIONAL_BRIDGES');
  }else if(tile.roads.length&&!tile.street){
   // U selects the Bjorli profile, V goes across the carriageway.
   const g=createDrapedRoadGeometry(tile.roads,(x,z)=>height(x,z)??0,6,
    (width,dirt)=>dirt ? .83 : width>=7 ? .16 : .5);
   tile.street=add(tile,g,asphalt,'REGIONAL_ROADS');
  }
 }
 // A tile owns its geometry. The network owns both shared materials.
 function release(mesh){
  mesh.removeFromParent();
  mesh.onRelease?.();
  mesh.geometry.dispose();
 }
 function drop(tile){
  for(const mesh of tile.meshes)release(mesh);
  tile.meshes.length=0;
 }
 return {group,build,align,drop,
  addYard(tile,geometry){
   const edge=attachBuilding(group,'ENLB_YARD_EDGES',geometry,concrete);
   tile.meshes.push(edge);
   return edge;
  },
  dispose(){
  for(const mesh of [...group.children])release(mesh);
  group.removeFromParent();
  if(!modernRoads)asphalt.map?.dispose();
  asphalt.dispose();concrete.dispose();
 }};
}
