import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,Float32BufferAttribute,Mesh,OrthographicCamera,PerspectiveCamera,Vector2,Vector3,Matrix4,Frustum,Box3} from 'three';
import {enableTerrainVisibility} from '../src/scenery/terrain/terrain-visibility.js';

function patch(n){
 const vertices=[],index=[];
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
  vertices.push(x-n/2,0,y-n/2);
  if(x===n||y===n)continue;
  const a=y*(n+1)+x,b=a+1,c=a+n+1,d=c+1;
  if(a%7)index.push(a,c,b);
  if(b%5)index.push(b,c,d);
 }
 const g=new BufferGeometry();
 g.setIndex(index);g.setAttribute('position',new Float32BufferAttribute(vertices,3));
 return new Mesh(g);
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
test('camera slots keep boundary triangles, original draw order and the full CPU grid',()=>{
 const mesh=patch(129),g=mesh.geometry;
 const top=new OrthographicCamera(-200,200,200,-200,1,600);
 top.position.y=180;top.up.set(0,0,-1);top.lookAt(0,0,0);
 const side=new PerspectiveCamera(60,1,1,600);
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
 const f=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(side.projectionMatrix,side.matrixWorldInverse));
 const box=new Box3(),v=new Vector3(),position=g.attributes.position;
 let j=0;
 for(let i=0;i<all.length;i+=3){
  if(partial[j]===all[i]&&partial[j+1]===all[i+1]){j+=3;continue;}
  box.makeEmpty();
  for(let k=0;k<3;k++)box.expandByPoint(v.fromBufferAttribute(position,all[i+k]));
  assert.equal(f.intersectsBox(box),false);
 }
 assert.equal(j,partial.length);
 mesh.material.userData.clipMin=new Vector2(-50,-50);
 mesh.material.userData.clipMax=new Vector2(50,50);
 assert.ok(render(mesh,top).length<all.length);
 mesh.material.userData.clipMin.set(100,100);
 assert.deepEqual(render(mesh,top),all);
});
test('a newly morphed ridge can enter a previously invisible block',()=>{
 const mesh=patch(128),cam=new OrthographicCamera(-200,200,10,-10,1,500);
 cam.position.set(0,45,130);
 enableTerrainVisibility(mesh,128,cam);
 assert.equal(render(mesh,cam).length,0);
 const p=mesh.geometry.attributes.position;
 p.setY(0,44);p.needsUpdate=true;
 assert.ok(render(mesh,cam).length>0);
});
