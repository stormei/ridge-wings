import {createTerrainPages,terrainPagesEnabled} from './terrain-pages.js';
import {Geometry} from '@babylonjs/core/Meshes/geometry.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {syncIndices,syncRanges} from './geometry.js';
import {reuseTerrainBounds,updateTerrainVertices} from './terrain-vertices.js';
import {updateSurface} from './materials.js';

export const terrainColor=hex=>Color3.FromInts(hex>>16,(hex>>8)&255,hex&255).toLinearSpace(true);

// One Babylon PBR surface per tile style. The permanent DEM shares a
// style across its tiles. Streamed styles own their atlas and slope pixels.
export function terrainStyle({color=0xffffff,emissive=0,unlit=false,...settings}){
 return {
  name:'Terrain',userData:{},color:terrainColor(color),emissive:terrainColor(emissive),
  fog:true,opacity:1,colorWrite:true,depthTest:true,depthWrite:true,side:0,
  vertexColors:true,isMeshBasicMaterial:unlit,isMeshStandardMaterial:!unlit,...settings,
  bind(renderer,tile){
   this.entry??=renderer.materials.importSurface(this,tile);
   if(this.frame!==renderer.frame){
    updateSurface(this.entry,this,tile);
    this.frame=renderer.frame;
   }
   return this.entry.material;
  },
  dispose(){
   this.entry?.material.dispose();
   this.entry=null;
   this.map?.dispose();
   this.userData.elevationNormals?.texture.dispose();
  }
 };
}

// One authoritative CPU surface for picking, stitching and ground samples.
// Both Babylon meshes share a single GPU geometry, with independent submeshes
// selecting their own range in the packed main / lake / probe index buffer.
export function terrainTile(geometry,material,height=0){
 return {geometry,material,world:Matrix.Translation(0,height,0),visible:true,
  userData:{},renderOrder:0,worldSphere:{center:new Vector3(),radius:0}};
}
function upload(state,tile,mesh){
 const source=tile.geometry;
 if(!source.index.count||!source.drawRange.count)return false;
 const {geometry,versions}=state;
 if(!mesh.geometry)geometry.applyToMesh(mesh);
 for(const kind in source.attributes){
  const attr=source.attributes[kind],before=versions[kind];
  if(before===attr.version)continue;
  if(before===undefined){
   if(!state.pages?.attach(state,tile,kind,attr))geometry.setVerticesData(kind,attr.array,true,attr.itemSize);
  }else if(state.pages?.release(state,kind)){
   // A revised attribute leaves the shared pool before its first write.
   geometry.setVerticesData(kind,attr.array,true,attr.itemSize);
  }else{
   const stats=tile.userData.terrainVertices;
   const bounds=kind==='position'&&!reuseTerrainBounds(geometry,source);
   if(!stats||before+1!==attr.version||!updateTerrainVertices(geometry,kind,attr.array,stats,bounds)){
    geometry.updateVerticesData(kind,attr.array,bounds);
   }
  }
  versions[kind]=attr.version;
 }
 syncIndices(state,tile);
 return syncRanges(mesh,tile);
}
function createMesh(tile,scene){
 const mesh=new Mesh('Terrain',scene);
 mesh.isVisible=false;
 mesh.alwaysSelectAsActiveMesh=true;
 mesh.isPickable=false;
 mesh.sideOrientation=Material.CounterClockWiseSideOrientation;
 mesh.useVertexColors=mesh.hasVertexAlpha=true;
 mesh.receiveShadows=true;
 mesh.alphaIndex=tile.renderOrder;
 mesh.freezeWorldMatrix(tile.world);
 return mesh;
}
function draw(renderer,camera,tile,state){
 const {scene,mePass,lakeMirror:lake}=renderer;
 const {geometry,material,userData}=tile;
 if(!geometry.index.count)return;
 if(userData.baseTerrain&&!userData.compactTerrain&&state.pages?.covered(tile))return;
 const sphere=geometry.boundingSphere;
 tile.worldSphere.center.set(sphere.center.x,sphere.center.y+tile.world.m[13],sphere.center.z);
 tile.worldSphere.radius=sphere.radius;
 const visible=renderer.frustum.intersectsSphere(tile.worldSphere);
 const inLake=lake?.active&&lake.includes(tile);
 const compact=userData.compactTerrain;
 const probe=compact&&mePass?.state.refresh&&material.userData.clipMin;
 if(!visible&&!inLake&&!probe)return;
 const surface=material.bind(renderer,tile);
 state.geometry??=new Geometry(Geometry.RandomId(),scene);
 if(probe||compact&&inLake){
  const rear=state.rear??=createMesh(tile,scene);
  rear.layerMask=0x10000000;
  const bands=tile.onBeforeRender(renderer,null,probe?mePass.state.cubeView:lake.view,geometry,material);
  try{
   if(upload(state,tile,rear)){
    rear.material=surface;
    rear.isVisible=true;
    if(probe)mePass.addProbeTerrain(rear,bands,rear.getWorldMatrix());
    else lake.draws.push(rear);
   }
  }finally{tile.onAfterRender();}
  // A mirror-only ring already has its own submesh and index range.
  if(inLake&&!visible)return;
 }
 const mesh=state.mesh??=createMesh(tile,scene);
 const bands=compact&&tile.onBeforeRender(renderer,null,camera,geometry,material);
 try{
  if(!upload(state,tile,mesh))return;
 }finally{if(compact)tile.onAfterRender();}
 mesh.material=surface;
 mesh.layerMask=visible?scene.defaultRenderableLayerMask:0x10000000;
 mesh.isVisible=true;
 // The main draw uses either its packed ring bands or a full static
 // base tile. The mirror and cube retain independent submesh ranges.
 if(visible&&(compact?bands?.count:userData.baseTerrain))state.pages?.select(mesh,tile,bands);
 mePass?.add(mesh,tile);
 if(inLake&&!compact)lake.draws.push(mesh);
}

export function createTerrainLayer(renderer){
 const tiles=new Map(),pages=terrainPagesEnabled()?createTerrainPages(renderer):null;
 let disposed=false;
 function remove(tile){
  const state=tiles.get(tile);
  if(!state)return;
  tiles.delete(tile);
  state.rear?.dispose();
  state.mesh?.dispose();
  if(state.geometry&&!state.geometry.isDisposed())state.geometry.dispose();
  pages?.release(state,'uv');
  pages?.release(state,'color');
 }
 const layer={
  add(tile){
   if(disposed){tile.material.dispose();return;}
   if(!tiles.has(tile))tiles.set(tile,{versions:{},pages});
  },
  remove,
  submit(camera){
   for(const [tile,state] of tiles){
    if(state.mesh)state.mesh.isVisible=false;
    if(state.rear)state.rear.isVisible=false;
    if(tile.visible&&(camera.layers.mask&1))draw(renderer,camera,tile,state);
   }
   pages?.publish();
  },
  *preflight(){
   for(const entry of tiles)if(entry[1].mesh&&entry[0].userData.terrainRingOffsets)yield entry;
  },
  // Editor rays must see all triangles, even those outside a compacted draw.
  pick({origin,direction}){
   const ray=new Ray(new Vector3(origin.x,origin.y,origin.z),new Vector3(direction.x,direction.y,direction.z));
   const points=[new Vector3(),new Vector3(),new Vector3()];
   let distance=Infinity;
   for(const tile of tiles.keys()){
    if(!tile.visible)continue;
    const {boundingSphere,attributes,index}=tile.geometry;
    const y=tile.world.m[13];
    const {x,y:cy,z}=boundingSphere.center;
    const center=new Vector3(x,cy,z);
    center.y+=y;
    if(!ray.intersectsSphere({center,radius:boundingSphere.radius}))continue;
    const topology=tile.geometry.userData.adaptive?.index;
    const triangles=topology??index.array;
    const count=topology?.length??index.count;
    for(let i=0;i<count;i+=3){
     for(let j=0;j<3;j++){
      Vector3.FromArrayToRef(attributes.position.array,3*triangles[i+j],points[j]);
      points[j].y+=y;
     }
     const hit=ray.intersectsTriangle(...points);
     if(hit&&hit.distance>=0)distance=Math.min(distance,hit.distance);
    }
   }
   if(Number.isFinite(distance))return ray.origin.add(ray.direction.scale(distance));
  },
  dispose(){
   disposed=true;
   const styles=new Set();
   for(const tile of tiles.keys()){styles.add(tile.material);remove(tile);}
   for(const style of styles)style.dispose();
   pages?.publish();
   renderer.terrainLayer=null;
  }
 };
 renderer.terrainLayer=layer;
 return layer;
}
