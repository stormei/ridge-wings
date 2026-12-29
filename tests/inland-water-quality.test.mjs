import {waterTriangles} from '../src/scenery/water/water-triangles.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {VAGAVATNET_WATER} from '../src/scenery/water/water-data.js';
import {LESJASKOGSVATNET_WATER} from '../src/scenery/bjorli/bjorli-water-data.js';
for(const [name,polygons,vertices,islands] of [['Vågå',[VAGAVATNET_WATER],870,4],['Bjorli',LESJASKOGSVATNET_WATER,6928,38]]){
 test(`${name}: full boundaries, islands and valid triangulation`,()=>{
  assert.equal(polygons.reduce((n,p)=>n+p.outer.length,0),vertices);
  assert.equal(polygons.reduce((n,p)=>n+p.holes.length,0),islands);
  for(const p of polygons){
   for(const r of [p.outer,...p.holes]){assert.ok(r.length>=3);for(const point of r)assert.ok(point.every(Number.isFinite));}
   const {points,indices}=waterTriangles([p.outer,...p.holes],true);
   assert.ok(indices.length>0&&indices.length%3===0);
   assert.ok(points.every(Number.isFinite));
   assert.ok(indices.every(i=>i>=0&&i<points.length/2));
  }
 });
}
