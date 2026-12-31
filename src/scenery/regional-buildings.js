import {norwegianMaterial,norwegianGeometry} from './norwegian-architecture.js';
import {GroundMap,groundStyle} from './airfield/ground.js';
import {buildUrbanGeometry} from './urban-building-geometry.js';
import {urbanRoofColour,urbanSlateRoof} from './molde/molde-urban.js';
import {attachBuilding} from './buildings.js';

// Reuse the urban generator's floor and bay coordinates. A shared linear
// mask provides window recesses and timber siding without extra meshes.
function facadeMask(){
 const size=128,bytes=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=Math.abs(x-63.5),v=Math.abs(y-63.5);
  const value=u<23&&v<29?(u>20||v>26||u<1?222:44):x%6===0?170:212;
  bytes.set([value,value,value,255],(y*size+x)*4);
 }
 const map=new GroundMap(bytes,size,size,{repeatU:true,repeatV:true});
 map.name='Regional wall bays';
 return map;
}

export function regionalWalls(m24){
 return m24?norwegianMaterial():groundStyle({vertexColors:true,color:0xbab4ad,roughness:.9,map:facadeMask(),userData:{roofSurface:true}});
}

export function stageHouses(tile,group,site,height,walls){
  const m24=walls.userData.norwegian;
  // Stage dense villages in small batches, then draw one mesh per tile.
  const {batch,ranges}=tile;
  const end=Math.min(tile.buildings.length,ranges.length+24);
  while(ranges.length<end){
   const b=tile.buildings[ranges.length],h=height(b.x,b.z)??0,start=batch.count;
   if(m24)norwegianGeometry(b,site,h,batch);
   else{
    buildUrbanGeometry(b,site,h,urbanRoofColour(b),urbanSlateRoof(b),null,batch);
    const {facade,uv,xyz}=batch;
    for(let i=start;i<batch.count;i++){
     const wall=facade[i*4+2]===1||facade[i*4+2]===3;
     uv[i*2]=wall?facade[i*4]:.1;
     uv[i*2+1]=wall?facade[i*4+1]:.1;
     if(Math.abs(xyz[i*3+1]-(h-.3))<.001)xyz[i*3+1]=h-2.5;
    }
   }
   ranges.push({x:b.x,z:b.z,h,start,end:batch.count});
  }
  if(end!==tile.buildings.length)return false;
  if(batch.count){
   tile.houses=attachBuilding(group,'REGIONAL_BUILDINGS',batch.finish(!!m24),walls);
  }
  tile.batch=null;
  return true;
}
