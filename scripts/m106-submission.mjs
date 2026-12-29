// Controlled draw-list workload. Counts logical buffers and byte ranges,
// not driver allocations or frame time. Run the same file against M105.
import '@babylonjs/core/Materials/standardMaterial.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {createDepthList} from '../src/rendering/babylon/as33-depth.js';
import * as sample from '../tests/fixtures/render-source.mjs';

const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
const objects=new Map(),root=sample.branch(),surface=sample.surface();
const aircraft={root,origin:root.position,optimized:true};
for(let i=0;i<96;i++){
 const mesh=new Mesh('fixture',scene),part=sample.part(sample.box(),surface);
 part.position.set(i*.01,0,-.2);
 root.attach(part);
 mesh.material=scene.defaultMaterial;
 objects.set(mesh,part);
}
root.updateMatrixWorld();
const parts=[...objects.keys()];
const lists=[null,null,scene.defaultMaterial].map(m=>createDepthList(scene,objects,m,aircraft));
const batches=lists.map(list=>list.collect(parts)[0]);
const buffers=new Set(batches.map(mesh=>mesh.getVertexBuffer('position').getBuffer()));
const shadows=new Set(batches.slice(0,2).map(mesh=>mesh.material));
let uploads=0,bytes=0;
const probe={isWebGPU:true,updateDynamicIndexBuffer(buffer,data){uploads++;bytes+=data.byteLength;}};
const getEngine=scene.getEngine;
try{
 scene.getEngine=()=>probe;
 for(let i=0;i<120;i++){
  for(const [j,list] of lists.entries()){
   const end=i%2?96:64+j*8;
   const [draw]=list.collect(parts.slice(0,end));
   if(draw.subMeshes[0].indexCount!==end*36)throw Error('Incorrect draw range');
  }
 }
}finally{scene.getEngine=getEngine;}
console.log({positionBuffers:buffers.size,shadowMaterials:shadows.size,
 indexBuffers:new Set(batches.map(mesh=>mesh.geometry.getIndexBuffer())).size,uploads,bytes});
for(const list of lists)list.dispose();
engine.dispose();
