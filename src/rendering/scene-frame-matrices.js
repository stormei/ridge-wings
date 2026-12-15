// All transforms are final before the scenery, reflection, aircraft and glass
// passes begin. Share one world-matrix update across those synchronous passes.
export function withFrameMatrices(scene,draw){
 const auto=scene.matrixWorldAutoUpdate;
 if(auto)scene.updateMatrixWorld();
 scene.matrixWorldAutoUpdate=false;
 try{return draw();}finally{scene.matrixWorldAutoUpdate=auto;}
}
