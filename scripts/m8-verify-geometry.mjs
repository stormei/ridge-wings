// Controlled CPU replay through Three, Babylon and the flight terrain packer.
// No device time, GPU conversions or first-use shader compilation included.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as T from 'three';

// Feed every archived renderer identical data published by the current morph kernel.
const {createTerrainMorpher}=await import(pathToFileURL(resolve('src/scenery/terrain/terrain-morph.js')));

async function replay(createGeometryLibrary,enableTerrainVisibility,n){
 const engine=new NullEngine(),scene=new Scene(engine),mesh=new Mesh('main',scene),probe=new Mesh('cube',scene);
 Object.defineProperty(engine,'isWebGPU',{value:true});
 scene.useRightHandedSystem=true;
 const {sync}=createGeometryLibrary(scene);
 const ground=new T.Mesh(new T.PlaneGeometry(n,n,n,n).rotateX(-Math.PI/2));
 const g=ground.geometry,indices=[];
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  const a=z*(n+1)+x,b=a+1,c=a+n+1,d=c+1;
  indices.push(a,c,b,b,c,d);
 }
 g.setIndex(indices);
 const morph=createTerrainMorpher({workerFactory:()=>null});
 const lod={name:'test',mesh:ground,segments:n,baseHeights:new Float32Array((n+1)**2),
  bounds:{minX:-n/2,maxX:n/2,minZ:-n/2,maxZ:n/2}};
 await morph.prepare(lod,[lod]);
 const camera=new T.OrthographicCamera(-55,55,55,-55,1,900);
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
  ground.material.userData.clipMin=new T.Vector2(-size,-size);
  ground.material.userData.clipMax=new T.Vector2(size,size);
  if(step%2===0)draw({isCubeCamera:true},probe);
  draw(camera,mesh);
 }
 assert.equal(mesh.geometry,probe.geometry);
 assert.ok(draws>0&&empty>0);
 morph.dispose();
 engine.dispose();
 return {n,draws,empty,refreshes,scans,narrowed,partial:stats.partialWrites,full:stats.fullWrites,digest:hash.digest('hex')};
}
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m8-geometry-');
try{
 const rows=[];
 for(const rev of ['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0','47449b1','83494d8','f1b2437','working']){
  const root=rev==='working'?'.':dir+'/'+rev;
  function load(path){
   const file=resolve(root,path);
   if(rev!=='working'){
    mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true});
    writeFileSync(file,execFileSync('git',['show',rev+':'+path]));
   }
   return pathToFileURL(file);
  }
  load('src/rendering/babylon/terrain-vertices.js');
  const {createGeometryLibrary}=await import(load('src/rendering/babylon/geometry.js'));
  const {enableTerrainVisibility}=await import(load('src/scenery/terrain/terrain-visibility.js'));
  for(const n of [128,256]){
   const row={rev,...await replay(createGeometryLibrary,enableTerrainVisibility,n)};
   const control=rows.find(r=>r.n===n);
   if(control)for(const key of ['draws','empty','partial','full','digest'])assert.equal(row[key],control[key],rev+' '+key);
   if(rev==='working')for(const key of ['refreshes','scans','narrowed']){
    assert.ok(control[key]>0);
    assert.equal(row[key],0,key);
   }
   rows.push(row);
  }
 }
 console.table(rows.map(r=>({...r,digest:r.digest.slice(0,12)})));
}finally{rmSync(dir,{recursive:true,force:true});}
