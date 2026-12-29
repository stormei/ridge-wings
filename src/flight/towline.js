import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';

// One point per XPBD node, in the same east/up/south frame as the tug.
export function createTowline({scene,materials},rope){
 const material=new PBRMaterial('Towline',scene);
 material.imageProcessingConfiguration=materials.processing;
 material.unlit=true;
 material.fillMode=Material.LineStripDrawMode;
 material.albedoColor=Color3.FromHexString('#e1c179').toLinearSpace(true);
 const mesh=new Mesh('Eurofox towline',scene);
 mesh.material=material;
 mesh.layerMask=scene.defaultRenderableLayerMask;
 mesh.isPickable=false;
 mesh.setEnabled(false);
 const count=rope.config.segments+1,positions=new Float32Array(count*3);
 mesh.setVerticesData('position',positions,true,3);
 mesh.setIndices(Uint16Array.from({length:count},(_,i)=>i));
 return {
  hide(){mesh.setEnabled(false);},
  draw(){
   for(let i=0;i<count;i++)rope.nodes[i].p.toArray(positions,3*i);
   mesh.updateVerticesData('position',positions,true);
   mesh.setEnabled(true);
  },
  dispose(){mesh.dispose();material.dispose();}
 };
}
