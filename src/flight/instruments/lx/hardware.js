import {bindCockpitInteraction} from '../cockpit-interaction.js';
import {NAVIGATION_CONTROLS} from './navigation.js';

// Semantic locations: top-left, top-right, bottom-left, bottom-right.
// The aircraft files supply mesh aliases, not another instrument implementation.
export function createLXHardwareBindings({knobs,buttons,screens,knobDirections=[1,1,1,1]}){
 return [
  ...knobs.map((nodes,i)=>({id:'navKnob'+(i+1),label:NAVIGATION_CONTROLS[i].label,nodes,rotate:NAVIGATION_CONTROLS[i].action,direction:knobDirections[i]})),
  ...buttons.map((nodes,i)=>({id:'navButton'+(i+1),label:NAVIGATION_CONTROLS[i+4].label,nodes,click:'navButton:'+(i+1)})),
  {id:'navScreen',label:'Navigation display',nodes:screens,screen:true}
 ];
}
export function lxControlResolver(bindings){
 const nodes=new Map(bindings.flatMap(c=>c.nodes.map(name=>[name.toUpperCase(),c])));
 return object=>{for(let o=object;o;o=o.parent){const c=nodes.get(o.name.toUpperCase());if(c)return c;}return null;};
}
export function bindLXInteraction(canvas,{model,camera,bindings,instrument,onScreen=()=>{},onFeedback=()=>{},active,ignore,onActuate=()=>{}}){
 const resolve=lxControlResolver(bindings);
 return bindCockpitInteraction(canvas,{model,camera,resolve,active,ignore,consumeDoubleClick:instrument.mouseDials,execute(control,gesture,direction){
  if(control.screen){onScreen();return;}
  if(control.mouseStep&&control.rotate&&gesture==='click')gesture='rotate';
  const command=gesture==='hold'?'powerHold':control[gesture==='rotate'?'rotate':'click'];
  // Encoder push is separate from rotation; no invented menu action.
  const accepted=command?instrument.action(command,direction*(gesture==='rotate'?control.direction:1)):instrument.powered!==false;
  if(accepted){onActuate(control,gesture,direction);onFeedback(control.label);}
 }});
}
