import {FlightGeometry,FlightStream} from '../../src/aircraft/flight-geometry.js';

// Independent reference packing. Compare source-ordered attributes against
// the renderer's offset writer, including integer normalization and winding.
export function pack(parts,depth=false){
 const fields={};
 for(const key of depth?['position']:Object.keys(parts[0].geometry.attributes)){
  const rows=parts.map(p=>p.geometry.attributes[key]);
  const {array,itemSize,normalized}=rows[0];
  const data=new array.constructor(rows.reduce((n,a)=>n+a.array.length,0));
  let i=0;
  for(const row of rows)for(const value of row.array)data[i++]=value;
  fields[key]=new FlightStream(data,itemSize,normalized);
 }
 const indices=[];
 let base=0;
 for(const {geometry} of parts){
  for(const i of geometry.index.array)indices.push(base+i);
  base+=geometry.attributes.position.count;
 }
 const Index=base>65535?Uint32Array:Uint16Array;
 return new FlightGeometry(fields,new FlightStream(Index.from(indices),1));
}
export function attachAtSource(parent,source,proxy){
 proxy.position.copyFrom(source.position);
 proxy.quaternion.copyFrom(source.quaternion);
 proxy.scale.copyFrom(source.scale);
 parent.attach(proxy);
 proxy.updateMatrixWorld();
}
