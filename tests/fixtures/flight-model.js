import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {FlightGeometry,FlightStream,flightGeometryFromVertexData} from '../../src/aircraft/flight-geometry.js';
import {FlightPart} from '../../src/aircraft/flight-part.js';
import {FlightMaterial} from '../../src/aircraft/gltf-materials.js';

export function flightModel(t){
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 scene.useRightHandedSystem=true;
 t.after(()=>engine.dispose());
 return new FlightPart(scene,'Aircraft');
}
export function box(width=1,height=1,depth=1){
 return flightGeometryFromVertexData(CreateBoxVertexData({width,height,depth}));
}
export function part(parent,geometry=box(),name='',material=new FlightMaterial()){
 const p=new FlightPart(parent.node.getScene(),name,geometry,material);
 parent.attach(p);
 return p;
}
export function expanded(g){
 const fields={};
 for(const [name,a] of Object.entries(g.attributes)){
  const packed=new a.array.constructor(g.index.count*a.itemSize);
  g.index.array.forEach((i,k)=>packed.set(a.array.subarray(i*a.itemSize,(i+1)*a.itemSize),k*a.itemSize));
  fields[name]=new FlightStream(packed,a.itemSize,a.normalized);
 }
 return new FlightGeometry(fields);
}
