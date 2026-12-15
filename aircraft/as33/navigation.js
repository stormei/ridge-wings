// Compatibility adapter. New integrations should use instruments/lx/navigation.js.
import {LXNavigation} from '../../src/flight/instruments/lx/navigation.js';
export function createNavigationMap(){
 const navigation=new LXNavigation({profile:'lx9070'});
 return {reset:()=>navigation.reset(),draw(ctx,{points=[],terrainAt,headingDeg,x,z,...frame}){
  navigation.update({...frame,headingDeg,x,z,taskPoints:points,mapTerrain:terrainAt});navigation.draw(ctx,528,816);
 }};
}
