// Test the same exported encoder surface at its neutral detent throughout a wheel gesture.
// Keep parent motion and the occlusion distances of other objects in the raycast.
export function bindEncoderPick(model,bindings){
 const restore=[];
 for(const control of bindings.filter(item=>item.rotate)){
  const knob=control.nodes.map(name=>model.getObjectByName(name)).find(Boolean);
  if(!knob?.isMesh)continue;
  knob.updateMatrix();
  const neutral=knob.matrix.clone(),raycast=knob.raycast;
  const proxy=knob.clone(false);
  knob.raycast=function(ray,hits){
   proxy.matrixWorld.multiplyMatrices(this.parent.matrixWorld,neutral);
   const start=hits.length;
   raycast.call(proxy,ray,hits);
   for(let i=start;i<hits.length;i++)hits[i].object=this;
  };
  restore.push(()=>{knob.raycast=raycast});
 }
 return ()=>restore.forEach(fn=>fn());
}
