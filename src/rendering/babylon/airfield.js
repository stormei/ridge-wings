import {syncInstanceStream} from './instance-stream.js';
import {Geometry} from '@babylonjs/core/Meshes/geometry.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {GroundPart} from '../../scenery/airfield/ground.js';

// One immutable topology per template, including all repeats of a verge
// section. Terrain corrections only replace the position and normal streams.
export function createAirfieldLayer(renderer){
 const {scene}=renderer,entries=new Map(),shared=new WeakMap();
 const parentWorld=Matrix.Identity(),sphere={center:new Vector3(),radius:0};
 function upload(part,entry){
  const {mesh}=entry,g=part.geometry;
  let state=shared.get(g);
  if(!state||state.geometry.isDisposed()){
   const geometry=new Geometry(Geometry.RandomId(),scene);
   for(const [key,attr] of Object.entries(g.attributes)){
    if(key==='color'&&attr.itemSize===3){
     const rgba=new Float32Array(attr.count*4);
     for(let i=0,j=0;i<attr.count;i++){
      rgba[j++]=attr.getX(i);rgba[j++]=attr.getY(i);rgba[j++]=attr.getZ(i);rgba[j++]=1;
     }
     geometry.setVerticesData(key,rgba,false,4);
    }else geometry.setVerticesData(key,attr.array,key==='position'||key==='normal'||!!g.dynamicFields?.includes(key),attr.itemSize);
   }
   const count=g.attributes.position.count;
   if(g.attributes.channelWidth&&!g.attributes.horizonA){
    if(!g.attributes.reachEnd)geometry.setVerticesData('reachEnd',new Float32Array(count).fill(1000),false,1);
    for(const key of ['horizonA','horizonB'])geometry.setVerticesData(key,new Float32Array(4*count),false,4);
   }
   geometry.setIndices(g.index.array,count);
   state={geometry,version:g.attributes.position.version,normalVersion:g.attributes.normal.version};
   for(const key of g.dynamicFields??[]){
    state[key]=g.attributes[key];
    state[key+'Version']=g.attributes[key].version;
   }
   shared.set(g,state);
  }
  if(mesh.geometry!==state.geometry){
   mesh.geometry?.releaseForMesh(mesh,true);
   state.geometry.applyToMesh(mesh);
  }
  if(g.activeIndices!==undefined)mesh.subMeshes[0].indexCount=g.activeIndices;
  if(state.version!==g.attributes.position.version){
   state.geometry.updateVerticesData('position',g.attributes.position.array,true);
   if(state.normalVersion!==g.attributes.normal.version){
    state.geometry.updateVerticesData('normal',g.attributes.normal.array);
    state.normalVersion=g.attributes.normal.version;
   }
   state.version=g.attributes.position.version;
  }
  if(g.dynamicFields)for(const key of g.dynamicFields){
   const a=g.attributes[key];
   if(state[key]!==a||state[key+'Version']!==a.version){
    if(state[key]===a)state.geometry.updateVerticesData(key,a.array);
    else state.geometry.setVerticesData(key,a.array,true,a.itemSize);
    state[key]=a;
    state[key+'Version']=a.version;
   }
  }
  if(part.instances){
   const {array,version}=part.instances;
   syncInstanceStream(mesh,entry,'matrix',array,version,part.count);
   const {colors,dynamicColors}=part.instances;
   if(colors)syncInstanceStream(mesh,entry,'instanceColor',colors,dynamicColors?version:0,part.count);
   entry.version=version;
   mesh.thinInstanceCount=part.count;
  }
 }
 function bind(part){
  let entry=entries.get(part);
  if(!entry){
   const mesh=new Mesh(part.name||'Airfield surface',scene);
   mesh.isPickable=false;
   if(part.renderOrder!==undefined)mesh.alphaIndex=part.renderOrder;
   mesh.isVisible=false;
   mesh.alwaysSelectAsActiveMesh=true;
   mesh.doNotSyncBoundingInfo=true;
   mesh.sideOrientation=Material.CounterClockWiseSideOrientation;
   mesh.layerMask=scene.defaultRenderableLayerMask;
   mesh.receiveShadows=!!part.receiveShadow;
   mesh.useVertexColors=!!part.material.vertexColors;
   mesh.hasVertexAlpha=mesh.useVertexColors&&part.material.transparent===true&&part.geometry.attributes.color?.itemSize===4;
   entry={mesh};
   entries.set(part,entry);
   part.onRelease=()=>{mesh.dispose();entries.delete(part);part.onRelease=null;};
  }
  upload(part,entry);
  part.material.loadMaps?.(renderer.materials.sceneryLoader);
  entry.mesh.material=renderer.materials.get(part.material,part);
  entry.mesh.freezeWorldMatrix(part.world);
  return entry.mesh;
 }
 function visible(part){
  if(part.instances||renderer.preflight?.has(part))return true;
  const {center,radius}=part.geometry.boundingSphere;
  Vector3.TransformCoordinatesFromFloatsToRef(center.x,center.y,center.z,part.world,sphere.center);
  const m=part.world.m;
  sphere.radius=radius*Math.max(Math.hypot(m[0],m[1],m[2]),Math.hypot(m[4],m[5],m[6]),Math.hypot(m[8],m[9],m[10]));
  return renderer.frustum.intersectsSphere(sphere);
 }
 function visit(part,parent,scenery){
  if(!part.visible){
   if(renderer.preflight&&part.userData?.pipelineOnly){
    part.updateWorld(parent);
    bind(part);
   }
   return;
  }
  part.updateWorld(parent);
  if(part.geometry?.index.count&&visible(part)){
   const mesh=bind(part);
   mesh.isVisible=true;
   if(scenery&&!renderer.preflight?.has(part))renderer.sceneryVisibility?.add(mesh,part);
   renderer.mePass?.add(mesh,part);
  }
  for(const child of part.children)visit(child,part.world,scenery);
  if(part.buildingParts)for(const child of part.buildingParts)visit(child,part.world,true);
 }
 function submit(owner,camera,parts=owner.airfieldParts){
  if(!(camera.layers.mask&1))return;
  Matrix.FromArrayToRef(owner.matrixWorld.elements,0,parentWorld);
  const scenery=parts===owner.transportParts||parts===owner.buildingParts;
  for(const part of parts)visit(part,parentWorld,scenery);
 }
 function prepare(part){
  if(entries.get(part)?.mesh.isVisible)return;
  const chain=[];
  let node=part;
  while(node instanceof GroundPart){chain.push(node);node=node.parent;}
  if(!node)return;
  node.updateWorldMatrix(true,false);
  Matrix.FromArrayToRef(node.matrixWorld.elements,0,parentWorld);
  let parent=parentWorld;
  for(const item of chain.reverse()){item.updateWorld(parent);parent=item.world;}
  return bind(part);
 }
 return {entries,submit,prepare,shareGeometry(mesh,part){upload(part,{mesh});},
  begin(){for(const {mesh} of entries.values())mesh.isVisible=false;},
  dispose(){for(const part of entries.keys())part.onRelease();}
 };
}
