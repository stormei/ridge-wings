import * as THREE from 'three';
import {roadNetwork} from './norwegian-roads.js';
import {bridgeEnds} from './bjorli/secondary-landmarks.js';
import {createDrapedRoadGeometry} from './scenery-surfaces.js';
import {roadCrossSection} from './bjorli/bjorli-roads.js';

// The legacy road meshes supply the site transform for the native houses.
export function createRegionalRoads(scene,modernRoads,landmarks,height){
 const group=new THREE.Group();
 group.name='ENLB_REGIONAL_SETTLEMENT';
 scene.add(group);
 const concrete=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82});
 const asphalt=modernRoads?new THREE.MeshStandardMaterial({roughness:.94,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}):new THREE.MeshStandardMaterial({color:0x97938a,map:roadCrossSection(),roughness:.97,transparent:true,
  depthWrite:false,opacity:.69,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3});
 if(modernRoads)asphalt.userData.norwegianRoads=true;
 else asphalt.customProgramCacheKey=()=> 'regional-road-feather-v1';
 function add(tile,geometry,material,name){
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;mesh.receiveShadow=true;

  geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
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
   g.deleteAttribute('color');
   tile.street=add(tile,g,asphalt,'REGIONAL_ROADS');
  }
 }
 return {group,build,align,dispose(){
  group.removeFromParent();
  for(const material of [asphalt,concrete]){material.map?.dispose();material.dispose();}
 }};
}
