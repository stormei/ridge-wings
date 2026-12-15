// Aircraft-fixed canopy illumination. Keep indirect fill small enough that
// the shadowed directional lobe describes the instrument housings and knobs.
export function as33MePanelLighting(cockpit,base){
 return cockpit?{...base,fill:.032,bounce:.052,ambient:.082,diffuse:.038,sky:2.82,canopyBounce:.174}:base;
}

export function configureAS33MePanelShadow(light){
 light.shadow.mapSize.set(2048,2048);
 Object.assign(light.shadow.camera,{left:-.58,right:.58,top:.58,bottom:-.58,near:6.6,far:9.4});
 light.shadow.camera.updateProjectionMatrix();
 light.shadow.bias=-.000008;
 light.shadow.normalBias=.00010;
 light.shadow.radius=3.9;
 light.shadow.intensity=.91;
}
