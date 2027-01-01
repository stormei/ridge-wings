import test from 'node:test';
import assert from 'node:assert/strict';
import {adaptiveGrid,adaptiveHeight} from '../src/scenery/terrain/terrain-adaptive.js';
import {terrainBlockSize as block} from '../src/scenery/terrain/terrain-block-bounds.js';

function surface(n,height){
 const p=new Float32Array((n+1)**2*3);
 for(let z=0,k=0;z<=n;z++)for(let x=0;x<=n;x++){
  p[k++]=x;
  p[k++]=height(x,z);
  p[k++]=z;
 }
 return p;
}

function validate(p,n){
 const {index,flags,offsets,triangles,maxError}=adaptiveGrid(p,n);
 const stride=n+1,columns=Math.ceil(n/block)+1;
 assert.equal(index.length,triangles*3);
 assert.ok(triangles<=2*n*n&&maxError<=.06);
 assert.equal(offsets.length,n*columns);
 let key=-1,area=0;
 const edges=new Set(),origin=[];
 for(let k=0;k<index.length;k+=3){
  const a=index[k],b=index[k+1],c=index[k+2];
  const x=[a%stride,b%stride,c%stride],z=[a,b,c].map(i=>Math.floor(i/stride));
  const left=Math.min(...x),top=Math.min(...z),cell=top*n+left;
  assert.ok(cell>=key);
  key=cell;
  assert.equal(Math.floor(left/block),Math.floor((Math.max(...x)-1)/block));
  assert.equal(Math.floor(top/block),Math.floor((Math.max(...z)-1)/block));
  origin.push(cell);
  const twice=(z[1]-z[0])*(x[2]-x[0])-(x[1]-x[0])*(z[2]-z[0]);
  assert.ok(twice>0);
  area+=twice;
  for(const [i,j] of [[a,b],[b,c],[c,a]])if(!edges.delete(j+','+i)){
   assert.ok(!edges.has(i+','+j));
   edges.add(i+','+j);
  }
  // Centroids exercise every emitted triangle and its local tangent plane.
  const u=(x[0]+x[1]+x[2])/3,v=(z[0]+z[1]+z[2])/3,slope={};
  const y=adaptiveHeight(flags,n,u,v,p,slope);
  assert.ok(Number.isFinite(y));
  for(const i of [a,b,c]){
   const h=y+(p[3*i]-u)*slope.x+(p[3*i+2]-v)*slope.z;
   assert.ok(Math.abs(h-p[3*i+1])<1e-7);
  }
 }
 assert.equal(area,2*n*n);
 // Every interior edge paired its exact reverse. No T-junctions, even
 // where coarse and fine patches meet on a culling block boundary.
 assert.equal(edges.size,4*n);
 for(let i=0;i<n;i++){
  const k=i*stride;
  assert.ok(edges.has(k+','+(k+stride)));
  assert.ok(edges.has((k+n+stride)+','+(k+n)));
  assert.ok(edges.has((i+1)+','+i));
  assert.ok(edges.has((n*stride+i)+','+(n*stride+i+1)));
 }
 let j=0;
 for(let y=0;y<n;y++)for(let b=0;b<columns;b++){
  const cell=y*n+Math.min(n,b*block);
  while(origin[j]<cell)j++;
  assert.equal(offsets[y*columns+b],3*j);
 }
 // Measure the residual at lattice vertices and the newly introduced
 // diagonal intersections. The full grid always uses the SW–NE split.
 for(let z=0;z<=n;z+=.5)for(let x=0;x<=n;x+=.5){
  const a=Math.floor(x)+Math.floor(z)*stride;
  const b=a+(x%1?1:0),c=a+(z%1?stride:0);
  const h=(p[3*b+1]+p[3*c+1])*.5;
  const y=adaptiveHeight(flags,n,x,z,p);
  assert.ok(Number.isFinite(y)&&Math.abs(y-h)<=.060001);
 }
}

test('mixed floodplain and escarpment preserve block order and closed topology',()=>{
 const n=96,p=surface(n,(x,z)=>{
  const d=x-32-5*Math.sin(z*.21);
  return .05*Math.cos(.67*z)+.024*Math.cos(.72*x)+Math.max(-2,Math.min(d*.96,2));
 });
 const {merged2,merged4,full}=adaptiveGrid(p,n);
 assert.ok(merged2>0&&merged4>0&&full>0);
 validate(p,n);
});

test('subdivision protects diagonal crossings on steep alternating banks',()=>{
 let seed=1234;
 const n=70,p=surface(n,()=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return (seed/4294967296-.5)*.64;
 });
 validate(p,n);
});

test('flat 448-segment tile keeps the full edge and simplifies the interior',()=>{
 const n=448,p=surface(n,(x,z)=>.0625*x+.125*z),original=p.slice();
 const grid=adaptiveGrid(p,n);
 assert.ok(grid.triangles<40000);
 assert.deepEqual(p,original);
 assert.equal(grid.flags.byteLength,50176);
 const moved=structuredClone(grid,{transfer:[grid.index.buffer,grid.flags.buffer,grid.offsets.buffer]});
 assert.deepEqual(moved,adaptiveGrid(p,n));
 const slope={};
 assert.equal(adaptiveHeight(moved.flags,n,n,n,p,slope),84);
 assert.deepEqual(slope,{x:.0625,z:.125});
 assert.throws(()=>adaptiveGrid(p,n-1),/even terrain grid/);
});
