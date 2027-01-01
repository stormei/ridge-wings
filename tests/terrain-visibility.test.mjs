import {Vector2,Vector3,Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Frustum} from '@babylonjs/core/Maths/math.frustum.js';
import {groundStyle} from '../src/scenery/airfield/ground.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {InspectionFrame} from '../src/rendering/babylon/inspection.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {terrainFaceRanges} from '../src/rendering/babylon/as33-pass.js';
import {enableTerrainVisibility} from '../src/scenery/terrain/terrain-visibility.js';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {terrainBlockSize} from '../src/scenery/terrain/terrain-block-bounds.js';
import {createTerrainMorpher} from '../src/scenery/terrain/terrain-morph.js';

function orthographic(left,right,top,bottom,near,far){
 const camera=new PilotCamera(55,1,near,far);
 Matrix.OrthoOffCenterRHToRef(left,right,bottom,top,near,far,camera.projection);
 camera.projection.invertToRef(camera.inverseProjection);
 return camera;
}
function intersectsBox(planes,triangle){
 const min=triangle.reduce((a,b)=>Vector3.Minimize(a,b)),max=triangle.reduce((a,b)=>Vector3.Maximize(a,b));
 return planes.every(plane=>{
  const {x,y,z}=plane.normal;
  return plane.dotCoordinate(new Vector3(x>0?max.x:min.x,y>0?max.y:min.y,z>0?max.z:min.z))>=0;
 });
}
function patch(n){
 const vertices=[],index=[];
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
  vertices.push(x-n/2,0,y-n/2);
  if(x===n||y===n)continue;
  const a=y*(n+1)+x,b=a+1,c=a+n+1,d=c+1;
  if(a%7)index.push(a,c,b);
  if(b%5)index.push(b,c,d);
 }
 const geometry=terrainSurface(vertices,[],[],[],index);
 return Object.assign(new InspectionFrame(),{geometry,material:groundStyle()});
}
function render(mesh,camera){
 camera.updateMatrixWorld();
 const g=mesh.geometry,source=g.index.array;
 mesh.onBeforeRender(null,null,camera,g,mesh.material);
 const {start,count}=g.drawRange;
 const drawn=g.index.array.slice(start,start+count);
 mesh.onAfterRender();
 assert.equal(g.index.array,source);
 assert.deepEqual(g.drawRange,{start:0,count:Infinity});
 return drawn;
}
test('packed runs match a direct per-triangle filter on full and shoreline grids',()=>{
 for(const [n,full] of [[129,true],[320,true],[129,false]]){
  const tile=patch(n),g=tile.geometry;
  if(full)g.index=terrainSurface([],[],[],[],gridIndices(n)).index;
  // Even a nominally regular grid must use real offsets after clipping.
  g.userData.regularTerrainGrid=true;
  const source=g.index.array;
  const top=orthographic(-500,500,500,-500,1,600);
  top.position.y=180;top.up.set(0,0,-1);top.lookAt(0,0,0);
  enableTerrainVisibility(tile,n,top,true);
  function check(view){
   view.updateMatrixWorld?.();
   const {visible,width,bands}=tile.onBeforeRender(null,null,view,g,tile.material);
   const {start,count}=g.drawRange;
   const expected=new source.constructor(source.length);
   const lengths=new Uint32Array(width);
   let cursor=0;
   for(let k=0;k<source.length;k+=3){
    // The first vertex is the upper-left or upper-right cell corner.
    const left=source[k]-(source[k+1]===source[k]+n+1?0:1);
    const x=Math.floor((left%(n+1))/terrainBlockSize);
    const y=Math.floor(left/(n+1)/terrainBlockSize);
    if(!visible[y*width+x])continue;
    lengths[y]+=3;
    expected[cursor++]=source[k];expected[cursor++]=source[k+1];expected[cursor++]=source[k+2];
   }
   assert.deepEqual(g.index.array.subarray(start,start+count),expected.subarray(0,cursor));
   for(let j=0;j<width;j++)assert.equal(bands[j+1]-bands[j],lengths[j]);
   tile.onAfterRender();
  }
  check(top);
  tile.material.userData.clipMin=new Vector2(-56,-52);
  tile.material.userData.clipMax=new Vector2(51,54);
  check(top);check({isCubeCamera:true});
  top.position.set(128,50,110);top.lookAt(-120,0,0);
  check(top);
 }
});

test('camera slots keep boundary triangles, original draw order and the full CPU grid',()=>{
 const mesh=patch(129),g=mesh.geometry;
 const top=orthographic(-200,200,200,-200,1,600);
 top.position.y=180;top.up.set(0,0,-1);top.lookAt(0,0,0);
 const side=new PilotCamera(60,1,1,600);
 side.position.set(0,15,0);side.lookAt(0,0,-40);
 enableTerrainVisibility(mesh,129,top);
 const all=render(mesh,top);
 assert.deepEqual(all,g.index.array);
 const partial=render(mesh,side);
 assert.ok(partial.length>0&&partial.length<all.length*.8);
 const version=g.index.version;
 assert.deepEqual(render(mesh,top),all);
 assert.deepEqual(render(mesh,side),partial);
 assert.equal(g.index.version,version);
 // No partially visible triangle can be absent, even with shoreline holes.
 const f=Frustum.GetPlanes(side.view.multiply(side.projection));
 const box=[],v=new Vector3(),position=g.attributes.position;
 let j=0;
 for(let i=0;i<all.length;i+=3){
  if(partial[j]===all[i]&&partial[j+1]===all[i+1]){j+=3;continue;}
  box.length=0;
  for(let k=0;k<3;k++)box.push(Vector3.FromArray(position.array,all[i+k]*3));
  assert.equal(intersectsBox(f,box),false);
 }
 assert.equal(j,partial.length);
 mesh.material.userData.clipMin=new Vector2(-50,-50);
 mesh.material.userData.clipMax=new Vector2(50,50);
 assert.ok(render(mesh,top).length<all.length);
 mesh.material.userData.clipMin.set(100,100);
 assert.deepEqual(render(mesh,top),all);
});
test('worker bounds match the shoreline scan and expire when the grid changes',async t=>{
 const n=129,mesh=patch(n),reference=patch(n),g=mesh.geometry;
 const camera=orthographic(-200,200,10,-10,1,500);
 camera.position.set(0,45,130);
 // Exercise both sides of the worker transfer, including array detachment.
 const worker={
  postMessage(message,transfer){self.onmessage({data:structuredClone(message,{transfer})});},
  terminate(){}
 };
 const prior=globalThis.self;
 globalThis.self={postMessage(message,transfer){worker.onmessage({data:structuredClone(message,{transfer})});}};
 t.after(()=>{if(prior===undefined)delete globalThis.self;else globalThis.self=prior;});
 await import('../src/scenery/terrain/terrain-morph-worker.js');
 const update=createTerrainMorpher({workerFactory:()=>worker});
 t.after(()=>update.dispose());
 const baseHeights=new Float32Array((n+1)**2);
 // Shared corner and final partial block must be included.
 for(const k of [32*(n+1)+32,baseHeights.length-1]){
  baseHeights[k]=44;
  reference.geometry.attributes.position.setY(k,44);
 }
 const lod={mesh,name:'test',segments:n,baseHeights,bounds:{minX:-64.5,maxX:64.5,minZ:-64.5,maxZ:64.5}};
 enableTerrainVisibility(mesh,n,camera);
 enableTerrainVisibility(reference,n,camera);
 assert.equal(render(mesh,camera).length,0);
 await update.prepare(lod,[lod]);
 assert.equal(update.stats.mainThreadJobs,0);
 const p=g.attributes.position,expected=render(reference,camera);
 assert.ok(expected.length>0&&expected.length<g.index.count);
 p.getX=()=>assert.fail('ready worker bounds should avoid another vertex scan');
 assert.deepEqual(render(mesh,camera),expected);
 delete p.getX;
 p.setY(96,44);p.needsUpdate=true;
 const moved=render(mesh,camera);
 assert.ok(moved.length>expected.length);
 reference.geometry.attributes.position.setY(96,44);
 reference.geometry.attributes.position.needsUpdate=true;
 assert.deepEqual(moved,render(reference,camera));
 const replacement=patch(n).geometry.attributes.position;
 replacement.needsUpdate=true;
 assert.equal(replacement.version,g.userData.terrainBlocks.version);
 g.attributes.position=replacement;
 assert.equal(render(mesh,camera).length,0);
});

test('a newly morphed ridge can enter a previously invisible block',()=>{
 const mesh=patch(128),cam=orthographic(-200,200,10,-10,1,500);
 cam.position.set(0,45,130);
 enableTerrainVisibility(mesh,128,cam);
 assert.equal(render(mesh,cam).length,0);
 const p=mesh.geometry.attributes.position;
 p.setY(0,44);p.needsUpdate=true;
 assert.ok(render(mesh,cam).length>0);
});

test('outdoor reflection bands preserve every potential hit on each face without extra index uploads',()=>{
 const mesh=patch(129),g=mesh.geometry,source=g.index.array;
 const eye=new Vector3(2,12,-4),cube={isCubeCamera:true};
 const axes=[[1,0,0],[-1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
 enableTerrainVisibility(mesh,129,new PilotCamera());
 const material=mesh.material;
 material.userData.clipMin=new Vector2(-52,-51);
 material.userData.clipMax=new Vector2(51,49);
 const point=new Vector3(),bounds=[];
 function inspect(){
  mesh.updateMatrixWorld();
  const packed=mesh.onBeforeRender(null,null,cube,g,material);
  const ranges=terrainFaceRanges(packed,eye,mesh.matrixWorld);
  let submitted=0;
  for(const [face,axis] of axes.entries()){
   const cam=new PilotCamera(90,1,.01,500);
   cam.position.copyFrom(eye);
   if(axis[1])cam.up.set(0,0,1);
   cam.lookAt(point.set(...axis).addInPlace(eye));cam.updateMatrixWorld();
   const f=Frustum.GetPlanes(cam.view.multiply(cam.projection));
   const {start,end}=ranges[face];
   const grid=g.index.array,lo=g.drawRange.start,hi=lo+g.drawRange.count;
   if(end>start){
    assert.ok(start>=lo&&end<=hi&&start%3===0&&end%3===0);
    submitted+=end-start;
   }
   for(let i=lo;i<hi;i+=3){
    if(i>=start&&i<end)continue;
    bounds.length=0;
    for(let k=0;k<3;k++)bounds.push(Vector3.TransformCoordinates(Vector3.FromArray(g.attributes.position.array,grid[i+k]*3),mesh.world));
    assert.ok(!intersectsBox(f,bounds),'potential hit omitted on face '+face);
   }
  }
  assert.ok(submitted<6*g.drawRange.count);
  mesh.onAfterRender();
  assert.equal(g.index.array,source);
  return ranges;
 }
 const ranges=inspect(),version=g.index.version;
 assert.equal(ranges[3].end,0);
 eye.set(0,140,0);
 assert.notDeepEqual(inspect(),ranges);
 assert.equal(g.index.version,version);
 Quaternion.RotationYawPitchRollToRef(.18,0,0,mesh.quaternion);
 g.attributes.position.setY(5,220);
 g.attributes.position.needsUpdate=true;
 assert.ok(inspect()[3].end>0);
});

test('moving terrain bands upload enough indices to match full repacking across both camera slots',()=>{
 const n=161,mesh=patch(n),g=mesh.geometry;
 const main=new PilotCamera(55,1,1,600),other=main.clone();
 enableTerrainVisibility(mesh,n,main);
 const gpu=new g.index.array.constructor(g.index.count*2);
 let partial=false;
 for(let i=0;i<24;i++){
  const camera=i%3?main:other;
  camera.position.set(i*3-35,26,19);
  camera.lookAt(15,0,-55+i*3);
  const fresh=patch(n);
  enableTerrainVisibility(fresh,n,camera);
  const expected=render(fresh,camera);
  camera.updateMatrixWorld();
  mesh.onBeforeRender(null,null,camera,g,mesh.material);
  const {start,count}=g.drawRange;
  for(const range of g.index.updateRanges){
   gpu.set(g.index.array.subarray(range.start,range.start+range.count),range.start);
   if(range.start>start&&range.count<count)partial=true;
  }
  g.index.clearUpdateRanges();
  mesh.onAfterRender();
  assert.deepEqual(gpu.subarray(start,start+count),expected);
 }
 assert.ok(partial);
});

test('cube chunks reuse the all-direction slot only while its grid and clipping stay valid',()=>{
 const mesh=patch(129),g=mesh.geometry,main=new PilotCamera(),other=main.clone();
 const cube={isCubeCamera:true},original=g.index.array;
 enableTerrainVisibility(mesh,129,main);
 const draw=()=>{
  const slot=mesh.onBeforeRender(null,null,cube,g,mesh.material);
  const {start,count}=g.drawRange;
  const indices=g.index.array.slice(start,start+count);
  mesh.onAfterRender();
  assert.equal(g.index.array,original);
  return {slot,indices};
 };
 const a=draw();
 render(mesh,main);
 assert.equal(draw().slot,a.slot);
 mesh.material.userData.clipMin=new Vector2(-40,-40);
 mesh.material.userData.clipMax=new Vector2(40,40);
 const b=draw();
 assert.notEqual(b.slot,a.slot);
 assert.ok(b.indices.length<a.indices.length);
 mesh.material.userData.clipMax.x=5;
 const c=draw();
 assert.notEqual(c.slot,b.slot);
 assert.ok(c.indices.length>b.indices.length);
 render(mesh,other);
 const d=draw();
 assert.notEqual(d.slot,c.slot);
 assert.deepEqual(d.indices,c.indices);
 g.attributes.position.setY(0,800);
 g.attributes.position.needsUpdate=true;
 assert.notEqual(draw().slot,d.slot);
});

test('separate water and sky reflections reuse terrain indices until their own selection changes',()=>{
 const n=129,mesh=patch(n),g=mesh.geometry;
 const main=new PilotCamera(60,1,1,600),mirror=main.clone(),cube={isCubeCamera:true};
 main.position.set(0,15,0);main.lookAt(0,0,-40);
 mirror.position.set(0,-15,0);mirror.lookAt(40,0,0);
 enableTerrainVisibility(mesh,n,main,true);
 const gpu=new g.index.array.constructor(g.index.count*3);
 function submit(camera){
  camera.updateMatrixWorld?.();
  mesh.onBeforeRender(null,null,camera,g,mesh.material);
  const {start,count}=g.drawRange;
  for(const {start:offset,count:size} of g.index.updateRanges){
   assert.ok(offset>=start&&offset+size<=start+g.index.count/3);
   gpu.set(g.index.array.subarray(offset,offset+size),offset);
  }
  g.index.clearUpdateRanges();
  mesh.onAfterRender();
  return gpu.slice(start,start+count);
 }
 const front=submit(main),sky=submit(cube),water=submit(mirror);
 assert.deepEqual(sky,g.index.array);
 assert.notDeepEqual(front,water);
 const version=g.index.version;
 assert.deepEqual(submit(cube),sky);
 assert.deepEqual(submit(main),front);
 assert.deepEqual(submit(mirror),water);
 assert.equal(g.index.version,version);
 mirror.lookAt(-40,0,0);
 assert.notDeepEqual(submit(mirror),water);
 assert.deepEqual(submit(cube),sky);
 assert.equal(g.index.version,version+1);
 mesh.material.userData.clipMin=new Vector2(-50,-50);
 mesh.material.userData.clipMax=new Vector2(50,50);
 assert.ok(submit(cube).length<sky.length);
 assert.ok(submit(main).length<front.length);
});

test('M120 camera, clip holes and rotated reflection ranges agree across WASM activation',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {visibilityKernel}=await import('../src/scenery/terrain/visibility-wasm.js');
 function inspect(){
  const mesh=patch(321),g=mesh.geometry;
  const camera=new PilotCamera(58,1.2,1,850);
  enableTerrainVisibility(mesh,321,camera,true);
  const results=[];
  for(let i=0;i<8;i++){
   camera.position.set(i*25-80,50,40);
   camera.lookAt(0,0,-80);
   if(i===3)Object.assign(mesh.material.userData,{clipMin:new Vector2(-90,-90),clipMax:new Vector2(80,90)});
   results.push(render(mesh,camera));
   const packed=mesh.onBeforeRender(null,null,{isCubeCamera:true},g,mesh.material);
   results.push(terrainFaceRanges(packed,camera.position,Matrix.RotationY(.37*i),i%2?63:41));
   mesh.onAfterRender();
  }
  return results;
 }
 const reference=inspect();
 await visibilityKernel.load(await readFile(new URL('../src/wasm/visibility.wasm',import.meta.url)));
 assert.deepEqual(inspect(),reference);
 assert.ok(visibilityKernel.stats.calls>=16);
 assert.equal(visibilityKernel.stats.failed,false);
});

test('a retained M2 surface republishes main, mirror and probe indices together',async()=>{
 const {adaptiveGrid}=await import('../src/scenery/terrain/terrain-adaptive.js');
 const n=128,tile=patch(n),g=tile.geometry,dense=gridIndices(n);
 g.index=terrainSurface([],[],[],[],dense).index;
 g.userData.regularTerrainGrid=true;
 const top=orthographic(-500,500,500,-500,1,600);
 top.position.y=180;top.up.set(0,0,-1);top.lookAt(0,0,0);
 const mirror=orthographic(-500,500,500,-500,1,600);
 mirror.position.y=180;mirror.up.set(0,0,-1);mirror.lookAt(0,0,0);
 const probe={isCubeCamera:true,updateMatrixWorld(){}};
 enableTerrainVisibility(tile,n,top,true);
 const p=g.attributes.position.array;
 const flat=adaptiveGrid(p,n);
 for(let j=0;j<p.length;j+=3)p[j+1]=Math.sin(p[j]*.64+p[j+2]*.26);
 const folds=adaptiveGrid(p,n);
 assert.notEqual(folds.triangles,flat.triangles);
 // Keep camera and attribute versions fixed. A stale cube cache would
 // return the previous topology even with correct block visibility.
 for(const topology of [flat,folds,null,flat]){
  g.userData.adaptive=topology;
  for(const view of [top,mirror,probe,probe]){
   const drawn=render(tile,view);
   assert.deepEqual(drawn,new dense.constructor(topology?.index??dense));
   assert.equal(g.index.array,dense);
   assert.equal(g.index.count,dense.length);
  }
 }
});
