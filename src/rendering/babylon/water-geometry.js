import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {waterTriangles} from '../../scenery/water/water-triangles.js';

export function waterGrid(width,height,segments=1){
 const stride=segments+1;
 const positions=new Float32Array(stride*stride*3);
 const Index=stride*stride>65535?Uint32Array:Uint16Array;
 const indices=new Index(segments*segments*6);
 let k=0;
 for(let row=0;row<=segments;row++)for(let col=0;col<=segments;col++){
  const i=row*stride+col;
  positions[3*i]=col*(width/segments)-width/2;
  positions[3*i+1]=height/2-row*(height/segments);
  if(row===segments||col===segments)continue;
  // Fixed diagonal for the displaced 128 x 128 marine grid.
  indices[k++]=i;indices[k++]=i+stride;indices[k++]=i+1;
  indices[k++]=i+stride;indices[k++]=i+stride+1;indices[k++]=i+1;
 }
 return {positions,indices};
}

export function lakeGeometry(polygons){
 const positions=[],indices=[];
 for(const {outer,holes=[]} of polygons){
  const {points,indices:faces}=waterTriangles([outer,...holes],true);
  const offset=positions.length/3;
  for(let i=0;i<points.length;i+=2)positions.push(points[i],points[i+1],0);
  for(const index of faces)indices.push(offset+index);
 }
 const Index=positions.length/3>65535?Uint32Array:Uint16Array;
 return {positions:new Float32Array(positions),indices:new Index(indices)};
}

// Native opaque meshes enter the landscape pass through scene.meshes.
// The mirror's explicit draw list deliberately excludes the water itself.
export function waterMesh(scene,name,{positions,indices},material,normalAxis=null){
 const mesh=new Mesh(name,scene);
 mesh.material=material;
 mesh.sideOrientation=Material.CounterClockWiseSideOrientation;
 mesh.isPickable=false;
 if(!indices.length){mesh.setEnabled(false);mesh.isVisible=false;return mesh;}
 const data=new VertexData();
 data.positions=positions;
 data.indices=indices;
 if(normalAxis!==null){
  data.normals=new Float32Array(positions.length);
  for(let i=normalAxis;i<positions.length;i+=3)data.normals[i]=1;
 }
 data.applyToMesh(mesh);
 const water=scene.flightWater??=new Set();
 water.add(mesh);
 mesh.onDisposeObservable.addOnce(()=>water.delete(mesh));
 return mesh;
}

// The aircraft scenery target builds an explicit list before scene.render.
// Cull in absolute coordinates before the cockpit switches camera layers.
export function syncWaterVisibility(scene,planes,worldLayer){
 if(!scene.flightWater)return;
 for(const mesh of scene.flightWater){
  if(!mesh.isVisible)continue;
  let visible=worldLayer;
  if(visible&&!mesh.alwaysSelectAsActiveMesh){
   mesh.computeWorldMatrix();
   visible=mesh.getBoundingInfo().boundingSphere.isInFrustum(planes);
  }
  mesh.layerMask=visible?scene.defaultRenderableLayerMask:0;
 }
}

// Hydro workers already emit absolute MSL heights with 6 cm clearance.
// Apply the regional horizontal transform once and subtract the departure
// elevation directly. The hydro stream releases the last reference.
export function lakeBatch(scene,material,site,tile){
 const mesh=waterMesh(scene,tile.key,tile,material);
 const frame=site.waterFrame;
 mesh.position.set(frame?.x??0,-site.elevationM,frame?.z??0);
 mesh.scaling.x=frame?.sx??1;
 return mesh;
}
