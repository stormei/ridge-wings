function visibleInTree(object){
 if(!object)return false;
 for(let node=object;node;node=node.parent)if(node.visible===false)return false;
 return true;
}
export function hasVisibleForeground(object,glassObjects=[]){
 if(visibleInTree(object))return true;
 for(const glass of glassObjects)if(visibleInTree(glass))return true;
 return false;
}

// World and aircraft already have separate depth passes. The centimetre near
// plane is needed only for the cockpit. Use the exterior projection for water,
// shoreline and clouds, then restore the cockpit projection before drawing it.
export function renderSceneryPass(camera,compositeForeground,render){
 const near=camera.near;
 if(!compositeForeground||near>=1)return render();
 camera.near=1;
 camera.updateProjectionMatrix();
 try{return render();}
 finally{camera.near=near;camera.updateProjectionMatrix();}
}
