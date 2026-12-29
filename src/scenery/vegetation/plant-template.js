import {extractMinAndMax} from '@babylonjs/core/Maths/math.functions.js';

// A template contains only CPU streams. The renderer shares immutable
// Babylon vertex buffers between pages of the same species and variant.
class Channel {
 version=0;
 constructor(array,itemSize){
  this.array=array;this.itemSize=itemSize;this.count=array.length/itemSize;
 }
 getX(i){return this.array[i*this.itemSize];}
 getY(i){return this.array[i*this.itemSize+1];}
 getZ(i){return this.array[i*this.itemSize+2];}
 set needsUpdate(value){if(value)this.version++;}
}
export function plantTemplate(position,uv,index,normal,part){
 const vertices=new Float32Array(position);
 const attributes={position:new Channel(vertices,3),uv:new Channel(new Float32Array(uv),2)};
 if(normal)attributes.normal=new Channel(new Float32Array(normal),3);
 if(part)attributes.part=new Channel(new Float32Array(part),1);
 const {minimum,maximum}=extractMinAndMax(vertices,0,vertices.length/3);
 const Index=vertices.length/3>65535?Uint32Array:Uint16Array;
 return {attributes,index:new Channel(new Index(index),1),boundingBox:{min:minimum,max:maximum},
  dispose(){this.attributes=null;this.index=null;}
 };
}
