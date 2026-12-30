import {Buffer,VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// Each compute group writes a disjoint page. firstInstance selects that page
// in a single shared vertex stream without changing the attribute layout.
export function forestOutputSupported(engine,enabled){
 return !!(enabled&&engine._device?.features?.has('indirect-first-instance'));
}
export const forestOutputFlags=shared=>3|(shared?Constants.BUFFER_CREATIONFLAG_VERTEX:0);

export function createForestBinding(mesh,buffer){
 const geometry=mesh.geometry,engine=mesh.getScene().getEngine();
 const stride=buffer.stride;
 let resource,stream;
 function bind(storage){
  const next=storage?.getBuffer();
  if(stream&&resource===next)return;
  resource=next;
  // StorageBuffer owns shared memory. Private direct draws own all four
  // references and release them when they return to the compacted path.
  stream=new Buffer(engine,next??buffer.array,!next,stride,false,true);
  const world=mesh.getScene().flightBudget?.world;
  if(!next&&world)world.stats.forestUploadBytes+=buffer.array.byteLength;
  for(let i=0;i<4;i++){
   geometry.setVerticesBuffer(new VertexBuffer(engine,stream,'world'+i,{
    instanced:true,stride,offset:i*4,size:i===3?stride-12:4,takeBufferOwnership:!next
   }));
  }
 }
 return {bind,get privateStream(){return resource?null:stream;}};
}
