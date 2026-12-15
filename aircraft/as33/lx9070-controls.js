import {bindEncoderPick} from '../../src/flight/instruments/lx/9070/encoder-pick.mjs';
import {PropertyBinding,Quaternion,Vector3} from 'three';
import {createLXHardwareBindings,bindLXInteraction} from '../../src/flight/instruments/lx/hardware.js';
const aliases=(base,count)=>Array.from({length:count},(_,i)=>{const name=base+(i?'.'+String(i).padStart(3,'0'):'');return [name,PropertyBinding.sanitizeNodeName(name)];});
export const AS33_LX9070_BINDINGS=createLXHardwareBindings({
 knobs:aliases('LX9070 corner encoder',4),buttons:aliases('LX9070 softkey',8),screens:['LX9070_colour_display','LX9070 colour display','LX9070_bonded_cover_glass','LX9070 bonded cover glass']
});
export function bindAS33LXInteraction(canvas,{model,navigation},{camera,active,onScreen,onFeedback,onActuate}={}){
 const motion=createAS33LXMotion(model,()=>onFeedback?.('LX9070 control'));
 // The exported aliases enumerate each row from pilot right to left.
 const bindings=navigation.mouseDials?AS33_LX9070_BINDINGS.map((item,i)=>{
  if(item.screen)return item;
  if(i<4)return {...item,mouseStep:true,rotate:['mode','volume','page','zoom'][i],label:['Mode','Volume','Page','Zoom'][i]};
  const key=[4,3,2,1,8,7,6,5][i-4];
  return {...item,mouseStep:true,canHold:key===4,label:'Key '+key+(key===4?' / Power':''),click:'key'+key};
 }):AS33_LX9070_BINDINGS;
 const releasePick=navigation.mouseDials?bindEncoderPick(model,bindings):null;
 const dispose=bindLXInteraction(canvas,{model,camera,bindings,instrument:navigation,active,onScreen,onFeedback,onActuate:(control,gesture,direction)=>{motion.actuate(control,gesture,direction);onActuate?.(control,gesture,direction);},ignore:o=>{
  // Procedural wool uses shader-deformed geometry; its CPU triangles are not
  // cockpit hit surfaces and must not cover the instrument in the raycaster.
  for(let parent=o;parent;parent=parent.parent)if(parent.name==='WOOL_THREAD_3D')return true;
  const name=o.name.replaceAll('_',' ');
  if(name==='LX9070 bonded cover glass')return false;
  return Boolean(o.userData.as33Glass||o.userData.instrumentGlass||/cover glass/i.test(name)||/cast acrylic/i.test(o.material?.name??''));
 }});
 return()=>{dispose();releasePick?.();motion.dispose();};
}

// The exported meshes have baked coordinates, so turn around each mesh's own
// centre rather than the aircraft origin. Keep the authored rest transforms.
export function createAS33LXMotion(model,onChange=()=>{}){
 const entries=new Map(),axis=new Vector3(0,-.1265,.9919).normalize();
 for(const control of AS33_LX9070_BINDINGS.filter(c=>!c.screen)){
  const object=control.nodes.map(name=>model.getObjectByName(name)).find(Boolean);
  if(!object?.geometry)continue;object.geometry.computeBoundingBox();
  entries.set(control.id,{object,position:object.position.clone(),quaternion:object.quaternion.clone(),centre:object.geometry.boundingBox.getCenter(new Vector3()),angle:0,pressed:false,timer:null});
 }
 function pose(e){
  const rotation=new Quaternion().setFromAxisAngle(axis,e.angle);
  e.object.quaternion.copy(e.quaternion).multiply(rotation);
  e.object.position.copy(e.position).add(e.centre.clone().sub(e.centre.clone().applyQuaternion(rotation)).applyQuaternion(e.quaternion));
  if(e.pressed)e.object.position.add(axis.clone().applyQuaternion(e.quaternion).multiplyScalar(.0007));
  e.object.updateMatrixWorld();onChange();
 }
 return {actuate(control,gesture,direction){const e=entries.get(control.id);if(!e)return;
  if(gesture==='rotate'){e.angle+=direction*Math.PI/12;pose(e);}
  else{clearTimeout(e.timer);e.pressed=true;pose(e);e.timer=setTimeout(()=>{e.pressed=false;pose(e);},120);}
 },dispose(){for(const e of entries.values()){clearTimeout(e.timer);e.object.position.copy(e.position);e.object.quaternion.copy(e.quaternion);}}};
}
