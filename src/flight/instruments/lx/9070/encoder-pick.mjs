import {Matrix} from '@babylonjs/core/Maths/math.vector.js';

// Wheel gestures always test the exported neutral detent. Parent motion
// still moves its pick surface, even while the knob animation is running.
const neutral=new WeakMap();
export function encoderPose(knob){return neutral.get(knob);}
export function bindEncoderPick(model,bindings){
 const bound=[];
 for(const control of bindings.filter(item=>item.rotate)){
  const knob=control.nodes.map(name=>model.getObjectByName(name)).find(Boolean);
  if(!knob?.isMesh)continue;
  knob.updateMatrix();
  neutral.set(knob,Matrix.FromArray(knob.matrix.elements));
  bound.push(knob);
 }
 return ()=>{for(const knob of bound)neutral.delete(knob);};
}
