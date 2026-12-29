// Test inputs captured at e33ba1fc with clouds 0.7.6 and atmosphere 0.19.1.
// The GLSL excerpts retain the original anchors, order and neighbouring lines
// from the visible, shadow and resolve passes. They are not executable shaders.
// See public/assets/takram-notices.txt for the MIT and BSD notices.
import reference from './cloud-reference.json' with {type:'json'};
export const bottomRadius=6360000;
export const cloudSource=reference.view;
export const shadowSource=reference.shadow;
export const resolveSource=reference.resolve;

class Layer {
 constructor(values){Object.assign(this,structuredClone(values));}
 copy(values){Object.assign(this,structuredClone(values));}
 set(values){Object.assign(this,values);}
}
export function referenceLayers(){return reference.layers.map(layer=>new Layer(layer));}
export function referenceWeather(){
 const repeat=()=>({setScalar(value){this.x=this.y=this.z=value;}});
 return {cloudLayers:referenceLayers(),localWeatherRepeat:repeat(),shapeRepeat:repeat(),shapeDetailRepeat:repeat()};
}
