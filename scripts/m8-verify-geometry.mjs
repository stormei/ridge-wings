// Controlled CPU replay through Babylon and the flight terrain packer.
// No device time, GPU conversions or first-use shader compilation included.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Matrix,Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {groundStyle} from '../src/scenery/airfield/ground.js';
import {InspectionFrame,InspectionCamera} from '../src/rendering/babylon/inspection.js';
import {createTerrainMorpher} from '../src/scenery/terrain/terrain-morph.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {createGeometryLibrary} from '../src/rendering/babylon/geometry.js';
import {enableTerrainVisibility} from '../src/scenery/terrain/terrain-visibility.js';

async function replay(createGeometryLibrary,enableTerrainVisibility,n){
 const engine=new NullEngine(),scene=new Scene(engine),mesh=new Mesh('main',scene),probe=new Mesh('cube',scene);
 Object.defineProperty(engine,'isWebGPU',{value:true});
 scene.useRightHandedSystem=true;
 const {sync}=createGeometryLibrary(scene);
 const positions=[];
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)positions.push(x-n/2,0,z-n/2);
 const indices=[];
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  const a=z*(n+1)+x,b=a+1,c=a+n+1,d=c+1;
  indices.push(a,c,b,b,c,d);
 }
 const g=terrainSurface(positions,[],[],[],indices);
 g.morphAttributes={};delete g.attributes.color;delete g.attributes.biome;delete g.attributes.uv;
 const ground=Object.assign(new InspectionFrame(),{geometry:g,material:groundStyle()});
 const morph=createTerrainMorpher({workerFactory:()=>null});
 const lod={name:'test',mesh:ground,segments:n,baseHeights:new Float32Array((n+1)**2),
  bounds:{minX:-n/2,maxX:n/2,minZ:-n/2,maxZ:n/2}};
 await morph.prepare(lod,[lod]);
 const camera=new InspectionCamera(55,1,1,900);
 Matrix.OrthoOffCenterRHToRef(-55,55,-55,55,1,900,camera.projection);
 camera.projection.invertToRef(camera.inverseProjection);
 camera.up.set(0,0,-1);
 const stats=ground.userData.terrainVertices={bytesSkipped:0,partialWrites:0,fullWrites:0,unchanged:0};
 enableTerrainVisibility(ground,n,camera);
 const hash=createHash('sha256'),source=g.index.array;
 let narrowed=0,scans=0;
 let draws=0,empty=0,refreshes=0;
 function draw(view,object){
  ground.onBeforeRender(null,null,view,g,ground.material);
  const {start,count}=g.drawRange,expected=g.index.array.slice(start,start+count);
  const shown=sync(object,ground);
  if(!count){empty++;assert.equal(shown,false);}
  else{
   if(!draws){
    const bg=object.geometry;
    const extend=bg._updateExtend;
    bg._updateExtend=function(...args){refreshes++;return extend.apply(this,args);};
   }
   draws++;
   const b=object.getBoundingInfo().boundingBox;
   if(['x','y','z'].some(k=>b.minimum[k]>g.boundingBox.min[k]||b.maximum[k]<g.boundingBox.max[k]))narrowed++;
   if(!object._checked){
    object._checked=true;
    const sub=object.subMeshes[0],fn=sub.refreshBoundingInfo;
    sub.refreshBoundingInfo=function(...args){scans++;return fn.apply(this,args);};
   }
   assert.ok(shown);
   assert.equal(object.subMeshes.length,1);
   const [{indexCount,indexStart}]=object.subMeshes;
   assert.equal(indexStart,start);assert.equal(indexCount,count);
   const got=object.getIndices().subarray(indexStart,indexStart+indexCount);
   assert.deepEqual(got,expected);
   const vertices=object.getVerticesData('position');
   assert.deepEqual(vertices,g.attributes.position.array);
   const normals=object.getVerticesData('normal');
   assert.deepEqual(normals,g.attributes.normal.array);
   hash.update(got).update(vertices).update(normals);
  }
  ground.onAfterRender();
  assert.equal(g.index.array,source);
 }
 for(let step=0;step<30;step++){
  const x=step%10<5?0:n*.45;
  camera.position.set(x,280,0);camera.lookAt(x,0,0);camera.updateMatrixWorld();
  if([3,4,5,6,11,12,19].includes(step)){
   if(step===19)lod.baseHeights.fill(.5);
   lod.baseHeights[(step*101)%lod.baseHeights.length]=step*2;
   await morph.prepare(lod,[lod]);
  }
  const size=step>=3&&step<=5?n:18;
  ground.material.userData.clipMin=new Vector2(-size,-size);
  ground.material.userData.clipMax=new Vector2(size,size);
  if(step%2===0)draw({isCubeCamera:true},probe);
  draw(camera,mesh);
 }
 assert.equal(mesh.geometry,probe.geometry);
 assert.ok(draws>0&&empty>0);
 morph.dispose();
 engine.dispose();
 return {n,draws,empty,refreshes,scans,narrowed,partial:stats.partialWrites,full:stats.fullWrites,digest:hash.digest('hex')};
}
// Full-stream historical digests rechecked against all eight archived
// renderers (6643ec5 through f1b2437) before retiring their dependencies.
const reference=[
 {n:128,digest:'abcae93d5372894e9c22abfac4c375f77b7268758582fa88ea0a0c0f807a6a8f'},
 {n:256,digest:'e44413d14229a14fa426db6eb476fab307840ad9b1d1cb92251271573b462158'}
];
for(const {n,digest} of reference){
 const row=await replay(createGeometryLibrary,enableTerrainVisibility,n);
 console.table([row]);
 assert.deepEqual(row,{n,draws:41,empty:4,partial:5,full:1,digest,refreshes:0,scans:0,narrowed:0});
}
